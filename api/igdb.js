/**
 * Vercel Serverless Function: IGDB API Proxy (via Twitch OAuth)
 * Keeps TWITCH_CLIENT_ID and TWITCH_CLIENT_SECRET secret on the server.
 */

let cachedToken = null;
let tokenExpiresAt = 0;

async function getTwitchToken(clientId, clientSecret) {
  if (cachedToken && Date.now() < tokenExpiresAt - 60_000) {
    return cachedToken;
  }

  const params = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    grant_type: 'client_credentials',
  });

  const res = await fetch(`https://id.twitch.tv/oauth2/token?${params.toString()}`, {
    method: 'POST',
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Twitch OAuth failed (${res.status}): ${errText}`);
  }

  const data = await res.json();
  cachedToken = data.access_token;
  tokenExpiresAt = Date.now() + (data.expires_in || 3600) * 1000;
  return cachedToken;
}

const IGDB_GENRES = {
  action: 4, // Fighting / Action-style; IGDB also uses themes/genres
  adventure: 31,
  rpg: 12,
  strategy: 15,
  shooter: 5,
  simulation: 13,
  sports: 14,
  indie: 32,
};

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const clientId = process.env.TWITCH_CLIENT_ID;
  const clientSecret = process.env.TWITCH_CLIENT_SECRET;

  if (!clientId || !clientSecret || clientId === 'your_twitch_client_id_here') {
    return res.status(503).json({
      error: 'IGDB_KEY_MISSING',
      message: 'IGDB (Twitch) credentials are not configured. Add TWITCH_CLIENT_ID and TWITCH_CLIENT_SECRET to .env.',
    });
  }

  const { action = 'list', id, page = '1', query = '', genre = '', year = '', sort = 'popular' } = req.query || {};

  try {
    const token = await getTwitchToken(clientId, clientSecret);
    let apicalypse = '';

    if (action === 'detail') {
      if (!id || !/^\d+$/.test(String(id))) {
        return res.status(400).json({ error: 'Invalid game ID' });
      }
      apicalypse = `
        fields name, summary, first_release_date, total_rating, cover.image_id, genres.name, platforms.name;
        where id = ${Number(id)};
        limit 1;
      `;
    } else {
      const pageNum = Math.max(1, Number(page) || 1);
      const limit = 20;
      const offset = (pageNum - 1) * limit;

      const conditions = ['cover != null'];
      if (genre && IGDB_GENRES[genre]) {
        conditions.push(`genres = (${IGDB_GENRES[genre]})`);
      }
      if (year && /^\d{4}$/.test(String(year))) {
        const start = Math.floor(new Date(`${year}-01-01T00:00:00Z`).getTime() / 1000);
        const end = Math.floor(new Date(`${year}-12-31T23:59:59Z`).getTime() / 1000);
        conditions.push(`first_release_date >= ${start} & first_release_date <= ${end}`);
      }

      let sortClause = 'sort total_rating_count desc;';
      if (sort === 'rating') sortClause = 'sort total_rating desc;';
      else if (sort === 'newest') sortClause = 'sort first_release_date desc;';
      else if (sort === 'oldest') sortClause = 'sort first_release_date asc;';
      else if (sort === 'title') sortClause = 'sort name asc;';

      if (query && String(query).trim()) {
        const cleanQuery = String(query).replace(/"/g, '').trim();
        apicalypse = `
          search "${cleanQuery}";
          fields name, summary, first_release_date, total_rating, cover.image_id, genres.name, platforms.name;
          where ${conditions.join(' & ')};
          limit ${limit};
          offset ${offset};
        `;
      } else {
        if (sort === 'rating') conditions.push('total_rating_count >= 50');
        if (sort === 'newest' || sort === 'oldest') conditions.push('first_release_date != null');

        apicalypse = `
          fields name, summary, first_release_date, total_rating, cover.image_id, genres.name, platforms.name;
          where ${conditions.join(' & ')};
          ${sortClause}
          limit ${limit};
          offset ${offset};
        `;
      }
    }

    const upstream = await fetch('https://api.igdb.com/v4/games', {
      method: 'POST',
      headers: {
        'Client-ID': clientId,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'text/plain',
      },
      body: apicalypse,
    });

    const data = await upstream.json();
    if (!upstream.ok) {
      return res.status(upstream.status).json({ error: 'IGDB API error', details: data });
    }

    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
    return res.status(200).json({ results: data });
  } catch (error) {
    return res.status(502).json({ error: 'Failed to reach IGDB API', message: error.message });
  }
}
