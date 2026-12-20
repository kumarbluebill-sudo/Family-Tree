// The same small store the website code uses on Netlify (get / setJSON / delete / list),
// kept in a free Upstash Redis database that Vercel connects to the project.
// Vercel's Upstash connection sets KV_REST_API_URL + KV_REST_API_TOKEN, or
// UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN, sometimes with a custom prefix
// (MYDB_KV_REST_API_URL ...), or only REDIS_URL / KV_URL (rediss://default:<token>@<host>:6379).
// We take whichever pair is there.

function findConnection(env) {
  const keys = Object.keys(env);
  for (const end of ['KV_REST_API_URL', 'REDIS_REST_URL']) {
    for (const k of keys.filter((x) => x.endsWith(end) && env[x])) {
      const prefix = k.slice(0, -end.length);
      const tokenKey = prefix + end.replace(/URL$/, 'TOKEN');
      if (env[tokenKey]) return { url: env[k].replace(/\/+$/, ''), token: env[tokenKey] };
    }
  }
  // a redis:// or rediss:// address: Upstash serves the same database over https with the password as token
  for (const k of keys.filter((x) => /(^|_)(REDIS|KV)_URL$/.test(x) && env[x])) {
    try {
      const u = new URL(env[k]);
      if (/^rediss?:$/.test(u.protocol) && u.password && /upstash\.io$/.test(u.hostname)) return { url: 'https://' + u.hostname, token: decodeURIComponent(u.password) };
    } catch {
      /* not an address */
    }
  }
  return null;
}
const conn = findConnection(process.env) || { url: '', token: '' };
const URL_ = conn.url;
const TOKEN = conn.token;
export const storeReady = () => !!(URL_ && TOKEN);
/** names (never values) of settings that look like storage settings, to help find a wrong name */
export const storageNames = () => Object.keys(process.env).filter((k) => /REDIS|KV_|UPSTASH/.test(k)).sort();

async function redis(cmd) {
  const r = await fetch(URL_, { method: 'POST', headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify(cmd) });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.result;
}

// short-lived things expire by themselves: speed limits after 2 hours, hand-over notes after 3 days
const ttlFor = (key) => (key.startsWith('rl/') ? 7200 : key.startsWith('handoff-') ? 3 * 24 * 3600 : 0);

// "only if nobody changed it since I read it": every key has a version number beside it
const CAS = `if (redis.call('GET', KEYS[2]) or '0') == ARGV[2] then
  redis.call('SET', KEYS[1], ARGV[1])
  if tonumber(ARGV[3]) > 0 then redis.call('EXPIRE', KEYS[1], ARGV[3]) end
  return redis.call('INCR', KEYS[2])
end
return 0`;

export const redisStore = {
  async get(key) {
    const v = await redis(['GET', key]);
    return v == null ? null : JSON.parse(v);
  },
  async getWithMetadata(key) {
    const [v, ver] = await redis(['MGET', key, 'ver:' + key]);
    return v == null ? null : { data: JSON.parse(v), etag: ver || '0' };
  },
  async setJSON(key, value, opts) {
    const s = JSON.stringify(value);
    const ttl = ttlFor(key);
    if (opts && opts.onlyIfMatch != null) {
      const ok = await redis(['EVAL', CAS, '2', key, 'ver:' + key, s, String(opts.onlyIfMatch), String(ttl)]);
      return { modified: ok !== 0 };
    }
    await redis(ttl ? ['SET', key, s, 'EX', String(ttl)] : ['SET', key, s]);
    if (!ttl) await redis(['INCR', 'ver:' + key]);
    return { modified: true };
  },
  async delete(key) {
    await redis(['DEL', key, 'ver:' + key]);
  },
  async list(opts = {}) {
    const [cursor, keys] = await redis(['SCAN', opts.cursor || '0', 'COUNT', '500']);
    return { blobs: keys.filter((k) => !k.startsWith('ver:') && !k.startsWith('rl/')).map((key) => ({ key })), cursor: cursor === '0' ? undefined : cursor };
  },
};
