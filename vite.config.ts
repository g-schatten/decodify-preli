import { fileURLToPath, URL } from 'node:url';
import { defineConfig, loadEnv, type Plugin } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const llmTarget = (env.FREELLMAPI_URL || 'http://localhost:3001').replace(/\/+$/, '');

  /**
   * `GET /llm-status?base=/llm/v1` → `{ "online": boolean }`, always HTTP 200.
   * The game probes the gateway through this instead of hitting `/llm/...`
   * directly, so an offline gateway does not fill the browser console with
   * 502 errors. Only `/llm…` bases are accepted (it is not an open proxy).
   */
  const llmStatus: Plugin = {
    name: 'decodify-llm-status',
    configureServer(server) {
      server.middlewares.use('/llm-status', (req, res) => {
        const base = new URL(req.url ?? '/', 'http://x').searchParams.get('base') ?? '/llm/v1';
        const send = (online: boolean) => {
          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Cache-Control', 'no-store');
          res.end(JSON.stringify({ online }));
        };
        if (!/^\/llm(\/[\w./-]*)?$/.test(base)) return send(false);
        const url = `${llmTarget}${base.slice(4).replace(/\/+$/, '')}/models`;
        const key = env.VITE_AI_API_KEY;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 2500);
        fetch(url, { headers: key ? { Authorization: `Bearer ${key}` } : {}, signal: controller.signal })
          .then((r) => send(r.ok))
          .catch(() => send(false))
          .finally(() => clearTimeout(timer));
      });
    },
  };

  return {
    plugins: [llmStatus],
    // Relative base keeps the build portable: Vercel, Netlify, GitHub Pages,
    // or even opening `dist/index.html` from disk all work.
    base: './',
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: {
      port: 5173,
      open: false,
      proxy: {
        '/coop': { target: env.COOP_SERVER_URL || 'http://localhost:8787', changeOrigin: true },
        // Optional AI track: lets the browser reach a local OpenAI-compatible
        // gateway (FreeLLMAPI) without CORS. The base game never calls it.
        // Set FREELLMAPI_URL in `.env.local` to point at your gateway.
        '/llm': {
          target: env.FREELLMAPI_URL || 'http://localhost:3001',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/llm/, ''),
        },
      },
    },
    build: {
      target: 'es2022',
      assetsInlineLimit: 0,
    },
  };
});
