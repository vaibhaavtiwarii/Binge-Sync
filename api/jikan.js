/**
 * Vercel Serverless Function: Jikan API Proxy (MyAnimeList)
 * Avoids browser CORS / ISP blocks on api.jikan.moe and handles rate limits cleanly.
 */
export default async function handler(req, res) {
  const { path } = req.query || {};
  if (!path || typeof path !== 'string' || !path.startsWith('/')) {
    return res.status(400).json({ error: 'Invalid or missing path parameter.' });
  }

  // Allowlist only anime read endpoints
  if (!path.startsWith('/top/anime') && !path.startsWith('/anime')) {
    return res.status(403).json({ error: 'Path not allowed.' });
  }

  const targetUrl = `https://api.jikan.moe/v4${path}`;

  try {
    let upstream = await fetch(targetUrl, {
      headers: { Accept: 'application/json' },
    });

    if (upstream.status === 429) {
      await new Promise((r) => setTimeout(r, 900));
      upstream = await fetch(targetUrl, {
        headers: { Accept: 'application/json' },
      });
    }

    const data = await upstream.json();
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
    return res.status(upstream.status).json(data);
  } catch (error) {
    return res.status(502).json({
      error: 'JIKAN_UNREACHABLE',
      message: `Could not reach Jikan API (${error.message}).`,
    });
  }
}
