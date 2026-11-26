import { kv } from '@vercel/kv';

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

  // GET /api/links — list all links
  if (req.method === 'GET') {
    const keys = await kv.keys('link:*');
    if (!keys.length) return res.json([]);
    const links = await kv.mget(...keys);
    const sorted = links.filter(Boolean).sort((a, b) => b.ts - a.ts);
    return res.json(sorted);
  }

  // POST /api/links — create a link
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

    const existing = await kv.get(key);
    if (existing) {
      return res.status(409).json({ error: `Slug "${slug}" is already taken on ${usedDomain}` });
    }

    const entry = { id: `${usedDomain}/${slug}`, url: destUrl, slug, domain: usedDomain, ts: Date.now() };
    await kv.set(key, entry);
    return res.status(201).json(entry);
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
