/**
 * Vercel Serverless Function: AniList GraphQL API Proxy (Anime)
 * Free public API, no API key required.
 */
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ error: 'Invalid JSON body' });
    }
  }

  if (!body || !body.query) {
    return res.status(400).json({ error: 'Missing GraphQL query' });
  }

  try {
    const upstream = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ query: body.query, variables: body.variables || {} }),
    });

    const data = await upstream.json();
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
    return res.status(upstream.status).json(data);
  } catch (error) {
    return res.status(502).json({
      error: 'ANILIST_UNREACHABLE',
      message: `Could not reach AniList API (${error.message}).`,
    });
  }
}
