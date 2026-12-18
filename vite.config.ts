import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

// Local stand-in for the Vercel route in api/ask.ts, so `npm run dev` can answer Ask requests.
// It reads GEMINI_API_KEY from .env.local, the same as Vercel reads it from its env settings.
function askApi(): Plugin {
  return {
    name: 'ask-api',
    configureServer(server) {
      const env = loadEnv(server.config.mode, server.config.root, '');
      server.middlewares.use('/api/ask', async (req, res) => {
        if (env.GEMINI_API_KEY) process.env.GEMINI_API_KEY = env.GEMINI_API_KEY;

        let raw = '';
        for await (const chunk of req) raw += chunk;
        let body: unknown = {};
        try { body = raw ? JSON.parse(raw) : {}; } catch { body = {}; }

        const send = (status: number, payload: unknown) => {
          res.statusCode = status;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(payload));
        };
        const shim = Object.assign(res, {
          status(code: number) { res.statusCode = code; return shim; },
          json(payload: unknown) { send(res.statusCode || 200, payload); },
        });

        const mod = await server.ssrLoadModule(path.resolve(server.config.root, 'api/ask.ts'));
        await mod.default(Object.assign(req, { method: req.method, body }), shim);
      });
    },
  };
}

export default defineConfig({ plugins: [react(), askApi()] });
