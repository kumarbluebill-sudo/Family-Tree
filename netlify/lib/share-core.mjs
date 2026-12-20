// Saves and serves shared family trees. Kept free of Netlify specifics so it can be tested locally.
// Each tree has a public id (for the view link) and a secret edit key that only the owner's phone keeps.
// Only a hash of the edit key is stored.
// Every tree also gets a Family ID (like VAM-7K3Q-9XPD) that people can type: another family
// enters it to join their tree to this one. When a family joins, its old tree points to the
// joined one (movedTo), so its old link and Family ID keep working.

import { mergeTrees } from './merge.mjs';

const MAX_BYTES = 4_400_000; // Vercel functions accept about 4.5 MB per request (Netlify about 6 MB)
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

// ---- keeping saved trees clean: only known fields, real photos, sensible sizes ----
const MAX_PEOPLE = 3000;
const DATE_RE = /^\d{4}(-\d{2}(-\d{2})?)?$/;
const PHOTO_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const PERSON_ID_RE = /^[A-Za-z0-9_-]{1,32}$/;
const BY_RE = /^[a-z0-9]{16}$/;
function cleanPerson(id, p) {
  if (!p || typeof p !== 'object' || !PERSON_ID_RE.test(id)) return null;
  const out = { id, name: String(p.name ?? '').slice(0, 80), gender: p.gender === 'female' ? 'female' : 'male', createdAt: Number(p.createdAt) || Date.now() };
  if (typeof p.dob === 'string' && DATE_RE.test(p.dob)) out.dob = p.dob;
  if (typeof p.dod === 'string' && DATE_RE.test(p.dod)) out.dod = p.dod;
  if (p.late === true) out.late = true;
  if (p.placeholder === true) out.placeholder = true;
  if (typeof p.place === 'string' && p.place) out.place = p.place.slice(0, 80);
  if (typeof p.photo === 'string' && p.photo.length <= 400_000 && PHOTO_RE.test(p.photo)) out.photo = p.photo;
  if (typeof p.by === 'string' && BY_RE.test(p.by)) out.by = p.by;
  return out;
}
/** a tree with only known fields; null when it is too big */
export function cleanTree(d) {
  const people = {};
  const ids = Object.keys(d.people || {});
  if (ids.length > MAX_PEOPLE) return null;
  for (const id of ids) {
    const p = cleanPerson(id, d.people[id]);
    if (p) people[id] = p;
  }
  const parents = {};
  for (const [c, ps] of Object.entries(d.parents || {})) {
    if (!people[c] || !Array.isArray(ps)) continue;
    const list = [...new Set(ps.filter((x) => typeof x === 'string' && people[x] && x !== c))].slice(0, 2);
    if (list.length) parents[c] = list;
  }
  const seen = new Set();
  const spouses = [];
  for (const pair of Array.isArray(d.spouses) ? d.spouses : []) {
    if (!Array.isArray(pair) || pair.length !== 2) continue;
    const [a, b] = pair;
    if (!people[a] || !people[b] || a === b) continue;
    const k = [a, b].sort().join('|');
    if (seen.has(k)) continue;
    seen.add(k);
    spouses.push([a, b]);
  }
  const meId = typeof d.meId === 'string' && people[d.meId] ? d.meId : undefined;
  return { version: 1, ...(meId ? { meId } : {}), people, parents, spouses };
}

// ---- slowing down anyone who hammers the website (per phone address, per time window) ----
async function overLimit(store, kind, ip, max, windowMs, count = true) {
  const who = String(ip || 'unknown').replace(/[^0-9a-fA-F.:]/g, '').slice(0, 45) || 'unknown';
  const key = `rl/${kind}/${who}/${Math.floor(Date.now() / windowMs)}`;
  const cur = (await store.get(key, { type: 'json' })) || { n: 0 };
  if (cur.n >= max) return true;
  if (count) await store.setJSON(key, { n: cur.n + 1 });
  return false;
}
async function bump(store, kind, ip, windowMs) {
  const who = String(ip || 'unknown').replace(/[^0-9a-fA-F.:]/g, '').slice(0, 45) || 'unknown';
  const key = `rl/${kind}/${who}/${Math.floor(Date.now() / windowMs)}`;
  const cur = (await store.get(key, { type: 'json' })) || { n: 0 };
  await store.setJSON(key, { n: cur.n + 1 });
}
const MIN = 60_000;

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
    const data = cleanTree(body.data);
    if (!data) return { error: json(413, { error: 'too_many' }) };
    return { data, owner: String(body.owner || '').slice(0, 80), removed };
  } catch {
    return { error: json(400, { error: 'bad_json' }) };
  }
}

export async function handle(req, store, env = {}) {
  const url = new URL(req.url);
  const ip = env.ip || '';
  const m = url.pathname.match(/^\/api\/tree(?:\/([^/]+))?(?:\/([^/]+))?\/?$/);
  if (!m) return json(404, { error: 'not_found' });

  // /api/tree/admin/...  only for the owner of Vamshavali, with the secret key set in Netlify
  if (m[1] === 'admin') return admin(req, store, env, m[2], ip);

  // /api/tree/handoff        POST  (from the old address) keep this phone's data -> { token }
  // /api/tree/handoff/:token GET   (on the new address) read it once; it is deleted
  if (m[1] === 'handoff') {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (req.method === 'POST' && !m[2]) {
      if (await overLimit(store, 'handoff', ip, 10, 60 * MIN)) return json(429, { error: 'slow_down' }, CORS);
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
    if (await overLimit(store, 'codemiss', ip, 20, 10 * MIN, false)) return json(429, { error: 'slow_down' });
    const code = String(m[2] || '').toUpperCase();
    const link = CODE_RE.test(code) && (await store.get('code-' + code, { type: 'json' }));
    const found = link && (await follow(store, link.id));
    if (!found) {
      await bump(store, 'codemiss', ip, 10 * MIN); // wrong guesses count; right ones don't
      return json(404, { error: 'not_found' });
    }
    const { rec } = found;
    if (rec.blocked) return json(410, { error: 'blocked' });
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
    if (rec.blocked) return json(410, { error: 'blocked' });
    if (rec.movedTo) {
      const found = await follow(store, rec.movedTo);
      if (!found) return json(404, { error: 'not_found' });
      if (found.rec.blocked) return json(410, { error: 'blocked' });
      return json(200, { movedTo: found.id, data: found.rec.data, owner: found.rec.owner, updatedAt: found.rec.updatedAt, code: found.rec.code });
    }
    return json(200, { data: rec.data, owner: rec.owner, updatedAt: rec.updatedAt, code: rec.code });
  }

  if (req.method === 'POST' && !id) {
    if (await overLimit(store, 'create', ip, 20, 60 * MIN)) return json(429, { error: 'slow_down' });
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
    if (!key && (await overLimit(store, 'put', ip, 300, 60 * MIN))) return json(429, { error: 'slow_down' });
    const body = await readBody(req);
    if (body.error) return body.error;
    for (let attempt = 0; attempt < 5; attempt++) {
      const got = store.getWithMetadata ? await store.getWithMetadata(id, { type: 'json' }) : { data: await store.get(id, { type: 'json' }) };
      const rec = got && got.data;
      if (!rec) return json(404, { error: 'not_found' });
      if (rec.movedTo) return json(410, { error: 'moved', to: rec.movedTo });
      if (rec.blocked) return json(410, { error: 'blocked' });
      let owner = false;
      if (key) {
        if ((await sha(key)) !== rec.keyHash) return json(403, { error: 'wrong_key' });
        owner = true;
      } else if (!BY_RE.test(by)) return json(403, { error: 'no_contributor' });
      // "this is me": the first phone to say it about a person keeps it; nobody can say it about the owner
      const claims = { ...(rec.claims || {}) };
      let me = '';
      if (!owner && self && PERSON_ID_RE.test(self)) {
        const known = !!rec.data.people[self];
        if (claims[self] === by) me = self;
        else if (!claims[self] && self !== rec.data.meId && (known || body.data.people[self])) {
          claims[self] = by;
          me = self;
        }
      }
      const data = mergeTrees(rec.data, body.data, { owner, by: owner ? undefined : by, claims, removed: body.removed });
      if (Object.keys(data.people).length > MAX_PEOPLE) return json(413, { error: 'too_many' });
      for (const k of Object.keys(claims)) if (!data.people[k]) delete claims[k];
      const next = { ...rec, data, claims, owner: owner ? body.owner || rec.owner : rec.owner, updatedAt: Date.now() };
      const res = await store.setJSON(id, next, got.etag ? { onlyIfMatch: got.etag } : undefined);
      if (!res || res.modified !== false) return json(200, { data, owner: next.owner, updatedAt: next.updatedAt, self: me || undefined });
      // someone else saved at the same moment: read again and merge on top of theirs
    }
    return json(409, { error: 'busy' });
  }

  return json(405, { error: 'method' });
}

// ---------- super admin: only whoever knows VAMSHAVALI_ADMIN_KEY (set by the owner in Netlify) ----------
async function admin(req, store, env, action, ip) {
  const H = { 'x-robots-tag': 'noindex' };
  const secret = String(env.adminKey || '');
  if (secret.length < 16) return json(503, { error: 'admin_not_set' }, H);
  // at most 5 wrong keys per phone address in 15 minutes, and 30 wrong keys in total per hour
  if ((await overLimit(store, 'adminfail', ip, 5, 15 * MIN, false)) || (await overLimit(store, 'adminfail-all', 'all', 30, 60 * MIN, false)))
    return json(429, { error: 'locked' }, H);
  const given = req.headers.get('x-admin-key') || '';
  const [a, b] = await Promise.all([sha('vamshavali-admin:' + given), sha('vamshavali-admin:' + secret)]);
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  if (!given || diff !== 0) {
    await bump(store, 'adminfail', ip, 15 * MIN);
    await bump(store, 'adminfail-all', 'all', 60 * MIN);
    return json(403, { error: 'wrong_admin_key' }, H);
  }

  // GET /api/tree/admin/list  every family tree, newest change first
  if (req.method === 'GET' && action === 'list') {
    const keys = [];
    if (store.list) {
      let cursor;
      for (let page = 0; page < 50; page++) {
        const r = await store.list(cursor ? { cursor } : {});
        for (const bl of r.blobs || []) if (ID_RE.test(bl.key)) keys.push(bl.key);
        cursor = r.cursor;
        if (!cursor) break;
      }
    }
    const trees = [];
    for (const k of keys.slice(0, 2000)) {
      const rec = await store.get(k, { type: 'json' });
      if (!rec) continue;
      const people = Object.values(rec.data?.people || {});
      trees.push({
        id: k,
        owner: rec.owner || '',
        people: people.length,
        photos: people.filter((p) => p.photo).length,
        contributors: new Set(people.map((p) => p.by).filter(Boolean)).size,
        code: rec.code || '',
        blocked: !!rec.blocked,
        movedTo: rec.movedTo || '',
        createdAt: rec.createdAt || 0,
        updatedAt: rec.updatedAt || 0,
      });
    }
    trees.sort((x, y) => y.updatedAt - x.updatedAt);
    return json(200, { trees, total: trees.length }, H);
  }

  let body = {};
  if (req.method === 'POST') {
    try {
      body = await req.json();
    } catch {
      return json(400, { error: 'bad_json' }, H);
    }
  }
  const id = String(body.id || new URL(req.url).searchParams.get('id') || '');
  if (!ID_RE.test(id)) return json(400, { error: 'bad_id' }, H);

  // GET /api/tree/admin/tree?id=  one tree in full, blocked or not
  if (req.method === 'GET' && action === 'tree') {
    const rec = await store.get(id, { type: 'json' });
    if (!rec) return json(404, { error: 'not_found' }, H);
    return json(200, { id, data: rec.data, owner: rec.owner, code: rec.code || '', blocked: !!rec.blocked, movedTo: rec.movedTo || '', createdAt: rec.createdAt, updatedAt: rec.updatedAt }, H);
  }
  if (req.method !== 'POST') return json(405, { error: 'method' }, H);

  // POST /api/tree/admin/block {id, blocked}  hide a tree from everyone (or show it again)
  if (action === 'block') {
    const rec = await updateRec(store, id, (r) => ({ ...r, blocked: !!body.blocked, updatedAt: Date.now() }));
    if (!rec) return json(404, { error: 'not_found' }, H);
    return json(200, { ok: true, blocked: !!rec.blocked }, H);
  }
  // POST /api/tree/admin/delete {id}  remove a tree and its Family ID for good
  if (action === 'delete') {
    const rec = await store.get(id, { type: 'json' });
    if (!rec) return json(404, { error: 'not_found' }, H);
    await store.delete(id);
    if (rec.code) await store.delete('code-' + rec.code);
    return json(200, { ok: true }, H);
  }
  // POST /api/tree/admin/remove-person {id, person}  take one person (spam) out of a tree
  if (action === 'remove-person') {
    const pid = String(body.person || '');
    const rec = await updateRec(store, id, (r) => {
      if (!r.data?.people?.[pid]) return r;
      const people = { ...r.data.people };
      delete people[pid];
      const data = cleanTree({ ...r.data, people, meId: r.data.meId === pid ? undefined : r.data.meId }) || r.data;
      const claims = { ...(r.claims || {}) };
      delete claims[pid];
      return { ...r, data, claims, updatedAt: Date.now() };
    });
    if (!rec) return json(404, { error: 'not_found' }, H);
    return json(200, { ok: true, people: Object.keys(rec.data.people).length }, H);
  }
  return json(404, { error: 'not_found' }, H);
}
