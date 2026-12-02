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

async function pipe(commands) {
  const r = await fetch(`${BASE}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(commands),
  });
  return r.json();
}

function randomSlug(len = 6) {
  const chars = 'abcdefghijkmnpqrstuvwxyz23456789';
  let s = '';
  for (let i = 0; i < len; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

async function createOne(url, rawSlug, domain) {
  let destUrl;
  try {
    destUrl = new URL(url.startsWith('http') ? url : 'https://' + url).href;
  } catch {
    return { error: `Invalid URL: ${url}` };
  }

  const slug = (rawSlug || '').replace(/[^a-zA-Z0-9_-]/g, '') || randomSlug();
  const key = `link:${domain}/${slug}`;

  const existing = await redis('GET', key);
  if (existing) return { error: `Slug "${slug}" already taken on ${domain}` };

  const entry = { id: `${domain}/${slug}`, url: destUrl, slug, domain, ts: Date.now() };
  await pipe([
    ['SET', key, JSON.stringify(entry)],
    ['ZADD', 'links_index', String(entry.ts), `${domain}/${slug}`],
  ]);
  return entry;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();

  // GET — list all links newest first
  if (req.method === 'GET') {
    const members = await redis('ZREVRANGE', 'links_index', 0, -1);
    if (!members || !members.length) return res.json([]);
    const raws = await Promise.all(members.map(m => redis('GET', `link:${m}`)));
    const links = raws
      .filter(Boolean)
      .map(v => (typeof v === 'string' ? JSON.parse(v) : v));
    return res.json(links);
  }

  // POST — create one or many links
  if (req.method === 'POST') {
    const { url, urls, slug, domain } = req.body;
    const usedDomain = domain || req.headers.host;

    // Bulk: array of URLs
    if (urls && Array.isArray(urls)) {
      const results = await Promise.all(
        urls.map((u, i) => createOne(u, '', usedDomain))
      );
      return res.status(201).json(results);
    }

    // Single
    if (!url) return res.status(400).json({ error: 'url is required' });
    const result = await createOne(url, slug, usedDomain);
    if (result.error) return res.status(409).json(result);
    return res.status(201).json(result);
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
