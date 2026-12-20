// /api/tree        POST   save a new shared tree -> { id, key }
// /api/tree/:id    GET    read a shared tree (anyone with the link)
// /api/tree/:id    PUT    update it (needs the owner's edit key)
// /api/tree/:id    DELETE stop sharing (needs the owner's edit key)
import { getStore } from '@netlify/blobs';
import { handle } from '../lib/share-core.mjs';

export default async (req: Request) => handle(req, getStore({ name: 'family-trees', consistency: 'strong' }));

export const config = { path: ['/api/tree', '/api/tree/*'] };
