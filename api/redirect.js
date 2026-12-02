const BASE = process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;

async function redis(...args) {
  const r = await fetch(BASE, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  const j = await r.json();
  return j.result;
}

export default async function handler(req, res) {
  const { slug } = req.query;
  if (!slug) return res.redirect(302, '/');

  const host = req.headers.host;
  const raw = await redis('GET', `link:${host}/${slug}`);

  if (raw) {
    const entry = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return res.redirect(302, entry.url);
  }

  return res.redirect(302, '/');
}
