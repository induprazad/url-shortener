const URL_ = process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;

async function redis(cmd, ...args) {
  const r = await fetch(`${URL_}/${[cmd, ...args.map(encodeURIComponent)].join('/')}`, {
    headers: { Authorization: `Bearer ${TOKEN}` },
  });
  const json = await r.json();
  return json.result;
}

function randomSlug(len = 6) {
  const chars = 'abcdefghijkmnpqrstuvwxyz23456789';
  let s = '';
  for (let i = 0; i < len; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();

  if (req.method === 'GET') {
    const keys = await redis('keys', 'link:*');
    if (!keys || !keys.length) return res.json([]);
    const values = await Promise.all(keys.map(k => redis('get', k)));
    const links = values
      .filter(Boolean)
      .map(v => (typeof v === 'string' ? JSON.parse(v) : v))
      .sort((a, b) => b.ts - a.ts);
    return res.json(links);
  }

  if (req.method === 'POST') {
    const { url, slug: rawSlug, domain } = req.body;
    if (!url) return res.status(400).json({ error: 'url is required' });

    let destUrl;
    try {
      destUrl = new URL(url.startsWith('http') ? url : 'https://' + url).href;
    } catch {
      return res.status(400).json({ error: 'Invalid destination URL' });
    }

    const slug = (rawSlug || '').replace(/[^a-zA-Z0-9_-]/g, '') || randomSlug();
    const usedDomain = domain || req.headers.host;
    const key = `link:${usedDomain}/${slug}`;

    const existing = await redis('get', key);
    if (existing) return res.status(409).json({ error: `Slug "${slug}" is already taken on ${usedDomain}` });

    const entry = { id: `${usedDomain}/${slug}`, url: destUrl, slug, domain: usedDomain, ts: Date.now() };
    await redis('set', key, JSON.stringify(entry));
    return res.status(201).json(entry);
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
