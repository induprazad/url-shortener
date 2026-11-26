import { kv } from '@vercel/kv';

export default async function handler(req, res) {
  const { slug } = req.query;
  if (!slug) return res.status(400).send('Missing slug');

  const host = req.headers.host;
  const key = `link:${host}/${slug}`;
  const entry = await kv.get(key);

  if (entry) {
    return res.redirect(302, entry.url);
  }

  // Slug not found — send back to homepage
  return res.redirect(302, '/');
}
