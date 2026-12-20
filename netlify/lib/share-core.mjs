// Saves and serves shared family trees. Kept free of Netlify specifics so it can be tested locally.
// Each tree has a public id (for the view link) and a secret edit key that only the owner's phone keeps.
// Only a hash of the edit key is stored.
// Every tree also gets a Family ID (like VAM-7K3Q-9XPD) that people can type: another family
// enters it to join their tree to this one. When a family joins, its old tree points to the
// joined one (movedTo), so its old link and Family ID keep working.

import { mergeTrees } from './merge.mjs';

const MAX_BYTES = 5_500_000; // Netlify functions accept about 6 MB per request
const ID_RE = /^[a-z0-9]{12}$/;

const json = (status, body, extra = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...extra } });

// Moving to the new website address: the old address (mk-family-tree) hands each phone's saved
// tree and settings over once, through a short-lived note that the new address reads and deletes.
const OLD_ORIGIN = 'https://mk-family-tree.netlify.app';
const CORS = { 'access-control-allow-origin': OLD_ORIGIN, 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', vary: 'origin' };
const HANDOFF_RE = /^[a-z0-9]{32}$/;
const HANDOFF_TTL = 3 * 24 * 3600 * 1000;

function rand(n) {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = crypto.getRandomValues(new Uint8Array(n));
  return Array.from(bytes, (b) => chars[b % 36]).join('');
}

// Family IDs: 8 letters and digits, leaving out 0, O, 1, I and L so they are easy to read aloud
const CODE_CHARS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const CODE_RE = /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{8}$/;
function newCode() {
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => CODE_CHARS[b % CODE_CHARS.length]).join('');
}
async function makeCode(store, id) {
  for (let i = 0; i < 8; i++) {
    const c = newCode();
    if (await store.get('code-' + c, { type: 'json' })) continue;
    await store.setJSON('code-' + c, { id });
    return c;
  }
  throw new Error('no free code');
}
/** read, change and save a tree, retrying when someone else saved at the same moment */
async function updateRec(store, id, fn) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const got = store.getWithMetadata ? await store.getWithMetadata(id, { type: 'json' }) : { data: await store.get(id, { type: 'json' }) };
    const rec = got && got.data;
    if (!rec) return null;
    const next = await fn(rec);
    if (!next || next === rec) return rec;
    const res = await store.setJSON(id, next, got.etag ? { onlyIfMatch: got.etag } : undefined);
    if (!res || res.modified !== false) return next;
  }
  throw new Error('busy');
}
/** follow movedTo from a joined family to the tree it joined */
async function follow(store, id) {
  for (let hop = 0; hop < 6; hop++) {
    const rec = await store.get(id, { type: 'json' });
    if (!rec) return null;
    if (!rec.movedTo) return { id, rec };
    id = rec.movedTo;
  }
  return null;
}

async function sha(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('');
}

function isFamily(d) {
  return !!d && d.version === 1 && typeof d.people === 'object' && d.people !== null && typeof d.parents === 'object' && Array.isArray(d.spouses);
}

async function readBody(req) {
  const text = await req.text();
  if (text.length > MAX_BYTES) return { error: json(413, { error: 'too_big' }) };
  try {
    const body = JSON.parse(text);
    if (!isFamily(body.data)) return { error: json(400, { error: 'bad_tree' }) };
    const removed = Array.isArray(body.removed) ? body.removed.filter((x) => typeof x === 'string').slice(0, 500) : [];
    return { data: body.data, owner: String(body.owner || '').slice(0, 80), removed };
  } catch {
    return { error: json(400, { error: 'bad_json' }) };
  }
}

export async function handle(req, store) {
  const url = new URL(req.url);
  const m = url.pathname.match(/^\/api\/tree(?:\/([^/]+))?(?:\/([^/]+))?\/?$/);
  if (!m) return json(404, { error: 'not_found' });

  // /api/tree/handoff        POST  (from the old address) keep this phone's data -> { token }
  // /api/tree/handoff/:token GET   (on the new address) read it once; it is deleted
  if (m[1] === 'handoff') {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (req.method === 'POST' && !m[2]) {
      const text = await req.text();
      if (text.length > MAX_BYTES) return json(413, { error: 'too_big' }, CORS);
      let body;
      try {
        body = JSON.parse(text);
      } catch {
        return json(400, { error: 'bad_json' }, CORS);
      }
      if (!body || typeof body !== 'object' || typeof body.local !== 'object' || typeof body.idb !== 'object') return json(400, { error: 'bad_data' }, CORS);
      const token = rand(32);
      await store.setJSON('handoff-' + token, { local: body.local, idb: body.idb, createdAt: Date.now() });
      return json(201, { token }, CORS);
    }
    if (req.method === 'GET' && HANDOFF_RE.test(m[2] || '')) {
      const rec = await store.get('handoff-' + m[2], { type: 'json' });
      if (!rec) return json(404, { error: 'not_found' });
      await store.delete('handoff-' + m[2]);
      if (Date.now() - rec.createdAt > HANDOFF_TTL) return json(404, { error: 'not_found' });
      return json(200, { local: rec.local, idb: rec.idb });
    }
    return json(405, { error: 'method' });
  }

  // /api/tree/code/:CODE  GET  find a family by its Family ID
  if (m[1] === 'code') {
    if (req.method !== 'GET') return json(405, { error: 'method' });
    const code = String(m[2] || '').toUpperCase();
    if (!CODE_RE.test(code)) return json(404, { error: 'not_found' });
    const link = await store.get('code-' + code, { type: 'json' });
    const found = link && (await follow(store, link.id));
    if (!found) return json(404, { error: 'not_found' });
    const { rec } = found;
    return json(200, { id: found.id, data: rec.data, owner: rec.owner, updatedAt: rec.updatedAt, code: rec.code || code });
  }

  const id = m[1];
  const action = m[2];
  if (id && !ID_RE.test(id)) return json(404, { error: 'not_found' });

  // /api/tree/:id/code  POST  give the tree a Family ID (anyone who can open the tree may ask)
  if (action === 'code' && id && req.method === 'POST') {
    let code = '';
    const rec = await updateRec(store, id, async (r) => {
      if (r.movedTo) return r;
      if (r.code) return ((code = r.code), r);
      code = await makeCode(store, id);
      return { ...r, code };
    });
    if (!rec) return json(404, { error: 'not_found' });
    if (rec.movedTo) return json(410, { error: 'moved', to: rec.movedTo });
    return json(200, { code: rec.code || code });
  }

  // /api/tree/:id/move  POST {to}  the owner joined another family: point this tree there
  if (action === 'move' && id && req.method === 'POST') {
    const key = req.headers.get('x-edit-key') || '';
    let to = '';
    try {
      to = String((await req.json()).to || '');
    } catch {
      return json(400, { error: 'bad_json' });
    }
    if (!ID_RE.test(to) || to === id) return json(400, { error: 'bad_target' });
    const target = await follow(store, to);
    if (!target || target.id === id) return json(400, { error: 'bad_target' });
    const rec = await store.get(id, { type: 'json' });
    if (!rec) return json(404, { error: 'not_found' });
    if (!key || (await sha(key)) !== rec.keyHash) return json(403, { error: 'wrong_key' });
    await updateRec(store, id, (r) => ({ ...r, movedTo: target.id, updatedAt: Date.now() }));
    return json(200, { ok: true, to: target.id });
  }
  if (action) return json(404, { error: 'not_found' });

  if (req.method === 'GET' && id) {
    const rec = await store.get(id, { type: 'json' });
    if (!rec) return json(404, { error: 'not_found' });
    if (rec.movedTo) {
      const found = await follow(store, rec.movedTo);
      if (!found) return json(404, { error: 'not_found' });
      return json(200, { movedTo: found.id, data: found.rec.data, owner: found.rec.owner, updatedAt: found.rec.updatedAt, code: found.rec.code });
    }
    return json(200, { data: rec.data, owner: rec.owner, updatedAt: rec.updatedAt, code: rec.code });
  }

  if (req.method === 'POST' && !id) {
    const body = await readBody(req);
    if (body.error) return body.error;
    const newId = rand(12);
    const key = rand(28);
    const now = Date.now();
    const code = await makeCode(store, newId);
    await store.setJSON(newId, { data: body.data, owner: body.owner, keyHash: await sha(key), code, createdAt: now, updatedAt: now });
    return json(201, { id: newId, key, code });
  }

  if (req.method === 'DELETE' && id) {
    const key = req.headers.get('x-edit-key') || '';
    const rec = await store.get(id, { type: 'json' });
    if (!rec) return json(404, { error: 'not_found' });
    if (!key || (await sha(key)) !== rec.keyHash) return json(403, { error: 'wrong_key' });
    await store.delete(id);
    if (rec.code) await store.delete('code-' + rec.code);
    return json(200, { ok: true });
  }

  // a change from the owner (edit key) or from a relative who opened the link (contributor id)
  if (req.method === 'PUT' && id) {
    const key = req.headers.get('x-edit-key') || '';
    const by = req.headers.get('x-contributor') || '';
    const self = req.headers.get('x-self') || '';
    const body = await readBody(req);
    if (body.error) return body.error;
    for (let attempt = 0; attempt < 5; attempt++) {
      const got = store.getWithMetadata ? await store.getWithMetadata(id, { type: 'json' }) : { data: await store.get(id, { type: 'json' }) };
      const rec = got && got.data;
      if (!rec) return json(404, { error: 'not_found' });
      if (rec.movedTo) return json(410, { error: 'moved', to: rec.movedTo });
      let owner = false;
      if (key) {
        if ((await sha(key)) !== rec.keyHash) return json(403, { error: 'wrong_key' });
        owner = true;
      } else if (!/^[a-z0-9]{16}$/.test(by)) return json(403, { error: 'no_contributor' });
      const data = mergeTrees(rec.data, body.data, { owner, by: owner ? undefined : by, self, removed: body.removed });
      const next = { ...rec, data, owner: owner ? body.owner || rec.owner : rec.owner, updatedAt: Date.now() };
      const res = await store.setJSON(id, next, got.etag ? { onlyIfMatch: got.etag } : undefined);
      if (!res || res.modified !== false) return json(200, { data, owner: next.owner, updatedAt: next.updatedAt });
      // someone else saved at the same moment: read again and merge on top of theirs
    }
    return json(409, { error: 'busy' });
  }

  return json(405, { error: 'method' });
}
