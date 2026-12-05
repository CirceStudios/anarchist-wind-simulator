// Puente local hacia DeepSeek para el Cogitador.
// La clave (DEEPSEEK_API_KEY en .env.local) solo vive en el servidor de Vite: nunca llega al navegador.
import type { IncomingMessage, ServerResponse } from 'http';
import type { Plugin } from 'vite';

const URL = 'https://api.deepseek.com/chat/completions';

function readBody(req: IncomingMessage, limit = 400_000): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const parts: Buffer[] = [];
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('demasiado grande'));
        req.destroy();
      } else parts.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(parts).toString('utf8')));
    req.on('error', reject);
  });
}

const send = (res: ServerResponse, code: number, data: unknown) => {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
};

export function cogitadorProxy(key: string | undefined): Plugin {
  const handler = async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (!req.url?.startsWith('/api/cogitador')) return next();
    if (req.method === 'GET') return send(res, 200, { ok: !!key });
    if (req.method !== 'POST') return send(res, 405, { error: 'método no permitido' });
    if (!key) return send(res, 503, { error: 'Falta DEEPSEEK_API_KEY en .env.local' });
    try {
      const body = JSON.parse(await readBody(req)) as { system: string; user?: string; messages?: { role: string; content: string }[]; json?: boolean; max?: number };
      const { system, user } = body;
      // conversación (chat con el rival) o una sola pregunta
      const turns = Array.isArray(body.messages)
        ? body.messages.filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string').slice(-20)
        : typeof user === 'string'
          ? [{ role: 'user', content: user }]
          : null;
      if (typeof system !== 'string' || !turns?.length) return send(res, 400, { error: 'petición inválida' });
      const json = body.json !== false;
      const max = Math.min(Math.max(Number(body.max) || 700, 100), 1600);
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 30_000);
      const r = await fetch(URL, {
        method: 'POST',
        signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model: 'deepseek-chat',
          messages: [{ role: 'system', content: system }, ...turns],
          temperature: 0.9,
          max_tokens: max,
          ...(json ? { response_format: { type: 'json_object' } } : {}),
        }),
      });
      clearTimeout(timer);
      const data = (await r.json()) as { choices?: { message?: { content?: string } }[]; error?: { message?: string }; usage?: unknown };
      if (!r.ok) return send(res, r.status, { error: data.error?.message ?? `DeepSeek respondió ${r.status}` });
      send(res, 200, { content: data.choices?.[0]?.message?.content ?? '', usage: data.usage });
    } catch (e) {
      send(res, 502, { error: e instanceof Error ? e.message : 'error' });
    }
  };
  return {
    name: 'cogitador-proxy',
    configureServer(server) {
      server.middlewares.use(handler);
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler);
    },
  };
}
