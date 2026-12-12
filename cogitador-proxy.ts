// Puente local hacia DeepSeek para el Cogitador.
// La clave (DEEPSEEK_API_KEY en .env.local) solo vive en el servidor de Vite: nunca llega al navegador.
import type { IncomingMessage, ServerResponse } from 'http';
import type { Plugin } from 'vite';

const url = () => process.env.DEEPSEEK_URL?.trim() || 'https://api.deepseek.com/chat/completions';
// plazo (ms) hasta cabeceras, hasta el cuerpo completo o entre dos fragmentos del flujo
const timeoutMs = () => Number(process.env.DEEPSEEK_TIMEOUT_MS) || 30_000;

function readBody(req: IncomingMessage, limit = 400_000): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const parts: Buffer[] = [];
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('request too large'));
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

export function cogitadorProxy(initialKey: string | undefined): Plugin {
  const getKey = () => process.env.DEEPSEEK_API_KEY?.trim() || initialKey?.trim() || undefined;
  const handler = async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (!req.url?.startsWith('/api/cogitador')) return next();
    const key = getKey();
    if (req.method === 'GET') return send(res, 200, { ok: !!key });
    if (req.method !== 'POST') return send(res, 405, { error: 'method not allowed' });
    if (!key) return send(res, 503, { error: 'Missing DEEPSEEK_API_KEY in server environment variables' });
    let stopTimer = () => {};
    let timedOutNow = () => false;
    try {
      const body = JSON.parse(await readBody(req)) as { system: string; user?: string; messages?: { role: string; content: string }[]; json?: boolean; max?: number; stream?: boolean };
      const { user } = body;
      // idioma del jugador (cookie aw-lang): las instrucciones están en español, pero en inglés se responde en inglés
      const english = /(?:^|;\s*)aw-lang=en\b/.test(req.headers.cookie ?? '');
      const system =
        typeof body.system === 'string' && english
          ? `${body.system}\n\nLANGUAGE — MANDATORY: the player plays in ENGLISH. Even though these instructions and the data are written in Spanish, write EVERY piece of text the player will read (speech, chat lines, advice, reports, names you invent, all human-readable JSON string values) in natural, flavourful English: this overrides any "en español" / "Español" instruction above. Keep JSON keys, ids, unit ids and any enum/code values exactly as specified above (do not translate them). Game terms stay in their official English form (Command Points, Dark Pact, Advance, Fall Back…).`
          : body.system;
      // conversación (chat con el rival) o una sola pregunta
      const turns = Array.isArray(body.messages)
        ? body.messages.filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string').slice(-20)
        : typeof user === 'string'
          ? [{ role: 'user', content: user }]
          : null;
      if (typeof system !== 'string' || !turns?.length) return send(res, 400, { error: 'invalid request' });
      const json = body.json !== false;
      const stream = body.stream === true && !json; // texto libre: se reenvía trozo a trozo según escribe DeepSeek
      const max = Math.min(Math.max(Number(body.max) || 700, 100), 4000); // el informe de situación pide hasta 4000
      const ctrl = new AbortController();
      let timedOut = false;
      timedOutNow = () => timedOut;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const arm = () => {
        clearTimeout(timer);
        timer = setTimeout(() => ((timedOut = true), ctrl.abort()), timeoutMs());
      };
      arm();
      // el cliente se va (cierra la pestaña o cancela): no se sigue pagando al proveedor
      res.on('close', () => {
        clearTimeout(timer);
        if (!res.writableEnded) ctrl.abort();
      });
      stopTimer = () => clearTimeout(timer);
      const r = await fetch(url(), {
        method: 'POST',
        signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model: 'deepseek-chat',
          messages: [{ role: 'system', content: system }, ...turns],
          temperature: 0.9,
          max_tokens: max,
          ...(stream ? { stream: true } : {}),
          ...(json ? { response_format: { type: 'json_object' } } : {}),
        }),
      });
      if (stream && r.ok && r.body) {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        const reader = r.body.getReader();
        const dec = new TextDecoder();
        let buf = '';
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          arm();
          buf += dec.decode(value, { stream: true });
          let i: number;
          while ((i = buf.indexOf('\n')) >= 0) {
            const line = buf.slice(0, i).trim();
            buf = buf.slice(i + 1);
            if (!line.startsWith('data:')) continue;
            const d = line.slice(5).trim();
            if (d === '[DONE]') continue;
            try {
              const t = (JSON.parse(d) as { choices?: { delta?: { content?: string } }[] }).choices?.[0]?.delta?.content;
              if (t) res.write(t);
            } catch {
              /* trozo incompleto */
            }
          }
        }
        stopTimer();
        res.end();
        return;
      }
      const data = (await r.json()) as { choices?: { message?: { content?: string } }[]; error?: { message?: string }; usage?: unknown };
      if (!r.ok) return send(res, r.status, { error: data.error?.message ?? `DeepSeek returned ${r.status}` });
      stopTimer();
      send(res, 200, { content: data.choices?.[0]?.message?.content ?? '', usage: data.usage });
    } catch (e) {
      stopTimer();
      // con la respuesta ya empezada no se puede mandar otro encabezado: se corta el flujo y el cliente ve el texto truncado
      if (res.headersSent) return void (res.writableEnded || res.end());
      if (e instanceof Error && e.message === 'request too large') return send(res, 413, { error: e.message });
      send(res, timedOutNow() ? 504 : 502, { error: timedOutNow() ? 'DeepSeek timed out' : e instanceof Error ? e.message : 'error' });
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
