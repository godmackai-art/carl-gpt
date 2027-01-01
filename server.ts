import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { PORT } from './server/config/env.ts';
import { apiRouter } from './server/routes/api.ts';
import { runDueScheduledTasks } from './server/routes/ecosystem.ts';
import { stripeWebhookHandler } from './server/webhooks/stripe.ts';

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Baseline security headers (no X-Frame-Options so AI Studio preview iframe works)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Stripe webhook MUST receive exact raw body before express.json()
  app.post(
    '/api/stripe/webhook',
    express.raw({ type: 'application/json', limit: '2mb' }),
    stripeWebhookHandler,
  );

  // Standard JSON parser for API endpoints (supports inline image attachments up to 12mb)
  app.use(express.json({ limit: '12mb' }));
  app.use('/api', apiRouter);

  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve(process.cwd(), 'dist/index.html'));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    res.status(500).json({ code: 'INTERNAL_ERROR', message });
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CARL GPT server listening on http://localhost:${PORT}`);
    setInterval(() => {
      void runDueScheduledTasks();
    }, 60_000);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CARL GPT server:', err);
  process.exit(1);
});
