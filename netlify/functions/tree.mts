// /api/tree        POST   save a new shared tree -> { id, key }
// /api/tree/:id    GET    read a shared tree (anyone with the link)
// /api/tree/:id    PUT    update it (needs the owner's edit key)
// /api/tree/:id    DELETE stop sharing (needs the owner's edit key)
// /api/tree/code/:CODE, /api/tree/:id/code, /api/tree/:id/move, /api/tree/handoff  (Family ID and moving)
// /api/tree/admin/*  super admin, only with the VAMSHAVALI_ADMIN_KEY set in Netlify's environment variables
import { getStore } from '@netlify/blobs';
import { handle } from '../lib/share-core.mjs';

declare const Netlify: { env: { get(k: string): string | undefined } } | undefined;
const adminKey = () => (typeof Netlify !== 'undefined' && Netlify?.env?.get('VAMSHAVALI_ADMIN_KEY')) || process.env.VAMSHAVALI_ADMIN_KEY || '';

export default async (req: Request, context?: { ip?: string }) =>
  handle(req, getStore({ name: 'family-trees', consistency: 'strong' }), {
    ip: context?.ip || req.headers.get('x-nf-client-connection-ip') || '',
    adminKey: adminKey(),
  });

export const config = { path: ['/api/tree', '/api/tree/*'] };
