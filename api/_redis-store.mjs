// The same small store the website code uses on Netlify (get / setJSON / delete / list),
// kept in a free Upstash Redis database that Vercel connects to the project.
// Vercel's Upstash connection sets KV_REST_API_URL + KV_REST_API_TOKEN
// (or UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN).

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
export const storeReady = () => !!(URL_ && TOKEN);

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
