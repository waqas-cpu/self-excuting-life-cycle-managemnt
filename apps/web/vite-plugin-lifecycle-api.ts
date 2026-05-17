import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import {
  getLifecycleJob,
  startLifecycle,
  type LifecyclePreset,
} from './server/lifecycleRunner';

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
    });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
}

export function lifecycleApiPlugin(): Plugin {
  return {
    name: 'lifecycle-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = req.url?.split('?')[0];
        if (!url?.startsWith('/api/lifecycle')) {
          next();
          return;
        }

        try {
          if (url === '/api/lifecycle/status' && req.method === 'GET') {
            sendJson(res, 200, getLifecycleJob());
            return;
          }

          if (url === '/api/lifecycle/start' && req.method === 'POST') {
            const raw = await readBody(req);
            const body = raw ? (JSON.parse(raw) as { preset?: string }) : {};
            const preset = body.preset;
            if (preset !== 'groq' && preset !== 'natural') {
              sendJson(res, 400, { error: 'preset must be "groq" or "natural"' });
              return;
            }
            const started = startLifecycle(preset as LifecyclePreset);
            sendJson(res, 200, started);
            return;
          }

          sendJson(res, 404, { error: 'Not found' });
        } catch (e) {
          const message = e instanceof Error ? e.message : 'Request failed';
          const status = message.includes('already in progress') ? 409 : 500;
          sendJson(res, status, { error: message });
        }
      });
    },
  };
}
