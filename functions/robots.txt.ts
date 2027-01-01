import { buildRobotsTxt, normalizeCanonicalOrigin } from '../src/lib/seo';

interface CloudflareEnv {
  CANONICAL_SITE_URL?: string;
}

interface PagesFunctionContext {
  request: Request;
  env: CloudflareEnv;
}

export async function onRequestGet({ request, env }: PagesFunctionContext): Promise<Response> {
  const origin = normalizeCanonicalOrigin(env.CANONICAL_SITE_URL || new URL(request.url).origin);
  return new Response(buildRobotsTxt(origin), {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
