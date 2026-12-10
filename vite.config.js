import { defineConfig, loadEnv } from 'vite';
import { resolve } from 'path';
import tmdbHandler from './api/tmdb.js';
import igdbHandler from './api/igdb.js';
import jikanHandler from './api/jikan.js';
import anilistHandler from './api/anilist.js';

/**
 * Local dev plugin so /api/* routes work during `npm run dev`
 * using keys from `.env` (just like Vercel serverless functions in production).
 */
function localApiProxyPlugin() {
  return {
    name: 'local-api-proxy',
    configureServer(server) {
      const env = loadEnv(server.config.mode, process.cwd(), '');
      if (env.TMDB_API_KEY) process.env.TMDB_API_KEY = env.TMDB_API_KEY;
      if (env.TWITCH_CLIENT_ID) process.env.TWITCH_CLIENT_ID = env.TWITCH_CLIENT_ID;
      if (env.TWITCH_CLIENT_SECRET) process.env.TWITCH_CLIENT_SECRET = env.TWITCH_CLIENT_SECRET;

      const adaptHandler = (handler) => async (req, res, next) => {
        const url = new URL(req.url, 'http://localhost');
        const query = Object.fromEntries(url.searchParams.entries());
        let body = '';
        if (req.method === 'POST') {
          body = await new Promise((resolveBody) => {
            let chunks = '';
            req.on('data', (c) => { chunks += c; });
            req.on('end', () => resolveBody(chunks));
          });
        }
        const fakeReq = { query, method: req.method, body };
        const fakeRes = {
          statusCode: 200,
          setHeader(k, v) {
            res.setHeader(k, v);
          },
          status(code) {
            this.statusCode = code;
            return this;
          },
          json(payload) {
            res.statusCode = this.statusCode;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify(payload));
          },
        };
        try {
          await handler(fakeReq, fakeRes);
        } catch (err) {
          next(err);
        }
      };

      server.middlewares.use('/api/tmdb', adaptHandler(tmdbHandler));
      server.middlewares.use('/api/igdb', adaptHandler(igdbHandler));
      server.middlewares.use('/api/jikan', adaptHandler(jikanHandler));
      server.middlewares.use('/api/anilist', adaptHandler(anilistHandler));

      // Support public profile URLs (/u/username) in local dev
      server.middlewares.use((req, _res, next) => {
        if (req.url && req.url.startsWith('/u/') && !req.url.includes('.')) {
          const username = req.url.replace(/^\/u\//, '').split('?')[0];
          req.url = `/profile.html?u=${encodeURIComponent(username)}`;
        }
        next();
      });
    },
  };
}

export default defineConfig({
  root: '.',
  publicDir: 'public',
  plugins: [localApiProxyPlugin()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        anime: resolve(__dirname, 'anime.html'),
        manga: resolve(__dirname, 'manga.html'),
        movies: resolve(__dirname, 'movies.html'),
        series: resolve(__dirname, 'series.html'),
        games: resolve(__dirname, 'games.html'),
        list: resolve(__dirname, 'list.html'),
        friends: resolve(__dirname, 'friends.html'),
        profile: resolve(__dirname, 'profile.html'),
        detail: resolve(__dirname, 'detail.html'),
        auth: resolve(__dirname, 'auth.html'),
      },
    },
  },
  server: {
    port: 3000,
    open: true,
  },
});
