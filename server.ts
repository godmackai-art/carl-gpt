import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { APP_URL, PORT } from './server/config/env.ts';
import { apiRouter } from './server/routes/api.ts';
import { runDueScheduledTasks } from './server/routes/ecosystem.ts';
import { stripeWebhookHandler } from './server/webhooks/stripe.ts';

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  const publicSiteUrl = (process.env.PUBLIC_SITE_URL || APP_URL).trim().replace(/\/$/, '');

  // Baseline security headers (no X-Frame-Options so AI Studio preview iframe works)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), geolocation=(), microphone=(self), payment=(self)');
    if (process.env.NODE_ENV === 'production') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
    }
    next();
  });

  // Dynamic robots.txt and sitemap.xml with resolved canonical domain
  app.get('/robots.txt', (_req, res) => {
    const filePath = path.resolve(process.cwd(), 'public/robots.txt');
    const raw = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : 'User-agent: *\nAllow: /\n';
    res.type('text/plain').send(raw.replaceAll('%PUBLIC_SITE_URL%', publicSiteUrl));
  });

  app.get('/sitemap.xml', (_req, res) => {
    const filePath = path.resolve(process.cwd(), 'public/sitemap.xml');
    if (!fs.existsSync(filePath)) {
      res.status(404).end();
      return;
    }
    const raw = fs.readFileSync(filePath, 'utf8');
    res.type('application/xml').send(raw.replaceAll('%PUBLIC_SITE_URL%', publicSiteUrl));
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
