/**
 * Vercel Serverless Function: TMDB API Proxy
 * Keeps TMDB_API_KEY secret on the server so it is never exposed in browser code.
 */
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const apiKey = process.env.TMDB_API_KEY;
  if (!apiKey || apiKey === 'your_tmdb_api_key_here') {
    return res.status(503).json({
      error: 'TMDB_API_KEY_MISSING',
      message: 'TMDB API key is not configured. Add TMDB_API_KEY to your .env or Vercel environment variables.',
    });
  }

  const { endpoint, ...rest } = req.query || {};
  if (!endpoint || typeof endpoint !== 'string' || !endpoint.startsWith('/')) {
    return res.status(400).json({ error: 'Invalid or missing endpoint parameter.' });
  }

  // Allowlist only safe TMDB read endpoints
  const allowedPrefixes = [
    '/trending/',
    '/movie/popular',
    '/movie/',
    '/tv/popular',
    '/tv/',
    '/search/movie',
    '/search/tv',
    '/genre/movie/list',
    '/genre/tv/list',
    '/discover/movie',
    '/discover/tv',
  ];
  const isAllowed = allowedPrefixes.some((prefix) => endpoint.startsWith(prefix));
  if (!isAllowed) {
    return res.status(403).json({ error: 'Endpoint not allowed.' });
  }

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(rest)) {
    if (value !== undefined && value !== null && value !== '') {
      params.set(key, String(value));
    }
  }
  params.set('api_key', apiKey);

  const tmdbUrl = `https://api.themoviedb.org/3${endpoint}?${params.toString()}`;

  try {
    const upstream = await fetch(tmdbUrl);
    const data = await upstream.json();
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
    return res.status(upstream.status).json(data);
  } catch (error) {
    return res.status(502).json({ error: 'Failed to reach TMDB API', details: error.message });
  }
}
