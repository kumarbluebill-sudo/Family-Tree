// Vercel version of the website functions (shared trees, Family ID, moving, super admin).
// The same code runs on Netlify (netlify/functions/tree.mts); only the storage differs.
// vercel.json sends /api/tree/<anything> here as ?vpath=<anything>.
import { handle } from '../netlify/lib/share-core.mjs';
import { redisStore, storeReady, storageNames } from './_redis-store.mjs';

async function run(request) {
  if (!storeReady())
    return new Response(JSON.stringify({ error: 'storage_not_connected', seen: storageNames() }), { status: 503, headers: { 'content-type': 'application/json' } });
  const u = new URL(request.url);
  const sub = u.searchParams.get('vpath');
  u.searchParams.delete('vpath');
  u.pathname = '/api/tree' + (sub ? '/' + sub.replace(/^\/+/, '') : u.pathname.replace(/^\/api\/tree/, ''));
  const body = ['GET', 'HEAD', 'OPTIONS'].includes(request.method) ? undefined : await request.text();
  const req = new Request(u.toString(), { method: request.method, headers: request.headers, body });
  const ip = (request.headers.get('x-real-ip') || request.headers.get('x-forwarded-for') || '').split(',')[0].trim();
  return handle(req, redisStore, { ip, adminKey: process.env.VAMSHAVALI_ADMIN_KEY || '' });
}

export const GET = run;
export const POST = run;
export const PUT = run;
export const DELETE = run;
export const OPTIONS = run;
