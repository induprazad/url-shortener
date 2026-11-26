const URL_ = process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;

async function redis(cmd, ...args) {
  const r = await fetch(`${URL_}/${[cmd, ...args.map(encodeURIComponent)].join('/')}`, {
    headers: { Authorization: `Bearer ${TOKEN}` },
  });
  const json = await r.json();
  return json.result;
}

export default async function handler(req, res) {
  const { slug } = req.query;
  if (!slug) return res.redirect(302, '/');

  const host = req.headers.host;
  const key = `link:${host}/${slug}`;
  const raw = await redis('get', key);

  if (raw) {
    const entry = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return res.redirect(302, entry.url);
  }

  return res.redirect(302, '/');
}
