// Cloudflare Pages Function proxy for /api/* -> Node.js backend service.
// Set BACKEND_API_URL (e.g. your Cloud Run / Container service origin) in
// Cloudflare Pages Environment Variables. All secret keys stay on the backend.

interface Env {
  BACKEND_API_URL?: string;
}

export const onRequest = async (context: { request: Request; env: Env }) => {
  const { request, env } = context;
  const backendBase = (env.BACKEND_API_URL || '').trim().replace(/\/$/, '');

  if (!backendBase) {
    return new Response(
      JSON.stringify({
        code: 'BACKEND_NOT_CONFIGURED',
        message: 'Set BACKEND_API_URL in Cloudflare Pages environment variables to connect your CARL GPT API backend.',
      }),
      {
        status: 503,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'private, no-store, max-age=0',
        },
      },
    );
  }

  const incomingUrl = new URL(request.url);
  const targetUrl = `${backendBase}${incomingUrl.pathname}${incomingUrl.search}`;

  const proxyHeaders = new Headers(request.headers);
  proxyHeaders.set('X-Forwarded-Host', incomingUrl.host);
  proxyHeaders.set('X-Forwarded-Proto', incomingUrl.protocol.replace(':', ''));

  const upstreamRes = await fetch(targetUrl, {
    method: request.method,
    headers: proxyHeaders,
    body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
    redirect: 'manual',
  });

  const responseHeaders = new Headers(upstreamRes.headers);
  responseHeaders.set('Cache-Control', 'private, no-store, max-age=0');

  return new Response(upstreamRes.body, {
    status: upstreamRes.status,
    statusText: upstreamRes.statusText,
    headers: responseHeaders,
  });
};
