// Archivo Táctico en el servidor local: data/archivo.json (fuera de git).
// GET /api/archivo → el archivo entero · PUT /api/archivo → lo reemplaza (escritura atómica) · DELETE → lo borra.
// Así sobrevive a borrar la caché del navegador y lo comparten todos los navegadores de este equipo.
import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'fs';
import type { IncomingMessage, ServerResponse } from 'http';
import path from 'path';
import type { Plugin } from 'vite';

const MAX = 12 * 1024 * 1024;

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const parts: Buffer[] = [];
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > MAX) {
        reject(new Error('demasiado grande'));
        req.destroy();
      } else parts.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(parts).toString('utf8')));
    req.on('error', reject);
  });
}

// Varias pestañas pueden escribir a la vez: en vez de pisarse, se fusiona lo de cada una.
type Doc = Record<string, unknown> & { v: 1; epoch?: string; reset?: boolean };
type Rec = Record<string, unknown>;
const arr = (d: Rec, k: string) => (Array.isArray(d[k]) ? (d[k] as Rec[]) : []);
function byKey(a: Rec[], b: Rec[], key: (x: Rec) => string): Rec[] {
  const m = new Map<string, Rec>();
  for (const x of a) m.set(key(x), x);
  for (const x of b) m.set(key(x), x); // lo que llega gana
  return [...m.values()];
}
const union = (a: unknown, b: unknown) => [...new Set([...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])])];
function merge(cur: Doc, inc: Doc): Doc {
  const deleted = union(cur.deleted, inc.deleted) as string[];
  const games = byKey(arr(cur, 'games'), arr(inc, 'games'), (x) => String(x.id)).sort((x, y) => String(x.date).localeCompare(String(y.date)));
  const incGames = new Set(arr(inc, 'decs').map((d) => String(d.g)));
  const decs = [...arr(cur, 'decs').filter((d) => !incGames.has(String(d.g))), ...arr(inc, 'decs')].slice(-12000);
  const entries = byKey(arr(cur, 'entries'), arr(inc, 'entries'), (x) => String(x.id)).filter((e) => !deleted.includes(String(e.id)));
  const thoughts = byKey(arr(cur, 'thoughts'), arr(inc, 'thoughts'), (x) => `${x.at}|${x.by}|${x.ctx}`)
    .sort((x, y) => Number(x.at) - Number(y.at))
    .slice(-150);
  return {
    ...cur,
    ...inc,
    games: games.slice(-200),
    decs,
    entries,
    thoughts,
    deleted: deleted.slice(-2000),
    ingested: union(cur.ingested, inc.ingested).slice(-400),
    hiddenKeys: union(cur.hiddenKeys, inc.hiddenKeys),
    migrated: !!(cur.migrated || inc.migrated),
    reset: undefined,
  };
}

const send = (res: ServerResponse, code: number, body: string) => {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(body);
};

export function archivoProxy(root: string): Plugin {
  const dir = path.join(root, 'data');
  const file = path.join(dir, 'archivo.json');
  const handler = async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (!req.url?.startsWith('/api/archivo')) return next();
    try {
      if (req.method === 'GET') return send(res, 200, existsSync(file) ? readFileSync(file, 'utf8') : 'null');
      if (req.method === 'PUT') {
        const body = await readBody(req);
        const j = JSON.parse(body) as Doc;
        if (!j || typeof j !== 'object' || j.v !== 1) return send(res, 400, '{"error":"formato inválido"}');
        const cur = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Doc | null) : null;
        // se ha borrado el archivo desde otra pestaña: lo de esta ya no vale
        if (cur && !j.reset && cur.epoch && j.epoch !== cur.epoch) return send(res, 409, JSON.stringify(cur));
        const out = cur && !j.reset ? merge(cur, j) : { ...j, reset: undefined };
        const text = JSON.stringify(out);
        mkdirSync(dir, { recursive: true });
        const tmp = `${file}.tmp`;
        writeFileSync(tmp, text, 'utf8');
        renameSync(tmp, file);
        return send(res, 200, text);
      }
      if (req.method === 'DELETE') {
        if (existsSync(file)) unlinkSync(file);
        return send(res, 200, '{"ok":true}');
      }
      return send(res, 405, '{"error":"método no permitido"}');
    } catch (e) {
      return send(res, 500, JSON.stringify({ error: e instanceof Error ? e.message : 'error' }));
    }
  };
  return {
    name: 'archivo-proxy',
    configureServer: (server) => void server.middlewares.use(handler),
    configurePreviewServer: (server) => void server.middlewares.use(handler),
  };
}

/**
 * Estado del Templo y de la Cruzada: data/cruzada.json. Cada guardado lleva un número de revisión: si otra pestaña
 * ha guardado algo más nuevo, se rechaza (409) y se devuelve lo vigente para que esa pestaña se ponga al día.
 */
export function cruzadaProxy(root: string): Plugin {
  const dir = path.join(root, 'data');
  const file = path.join(dir, 'cruzada.json');
  const handler = async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (!req.url?.startsWith('/api/cruzada')) return next();
    try {
      if (req.method === 'GET') return send(res, 200, existsSync(file) ? readFileSync(file, 'utf8') : 'null');
      if (req.method === 'PUT') {
        const body = await readBody(req);
        const j = JSON.parse(body) as { v?: number; rev?: number };
        if (!j || typeof j !== 'object' || j.v !== 1 || typeof j.rev !== 'number') return send(res, 400, '{"error":"formato inválido"}');
        const cur = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as { rev?: number } | null) : null;
        if (cur && typeof cur.rev === 'number' && j.rev <= cur.rev) return send(res, 409, JSON.stringify(cur));
        mkdirSync(dir, { recursive: true });
        const tmp = `${file}.tmp`;
        writeFileSync(tmp, body, 'utf8');
        renameSync(tmp, file);
        return send(res, 200, '{"ok":true}');
      }
      return send(res, 405, '{"error":"método no permitido"}');
    } catch (e) {
      return send(res, 500, JSON.stringify({ error: e instanceof Error ? e.message : 'error' }));
    }
  };
  return {
    name: 'cruzada-proxy',
    configureServer: (server) => void server.middlewares.use(handler),
    configurePreviewServer: (server) => void server.middlewares.use(handler),
  };
}
