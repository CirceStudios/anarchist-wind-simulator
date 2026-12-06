// Archivo Táctico en el servidor local: data/archivo.json (fuera de git).
// GET /api/archivo → el archivo entero · PUT /api/archivo → lo reemplaza (escritura atómica) · DELETE → lo borra.
// Así sobrevive a borrar la caché del navegador y lo comparten todos los navegadores de este equipo.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'fs';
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

/** Borrón: data/reset.json guarda el sello del último borrado total. Escribir sin ese sello (una pestaña de antes) → 409. */
const resetFile = (root: string) => path.join(root, 'data', 'reset.json');
const resetStamp = (root: string): string => {
  try {
    return existsSync(resetFile(root)) ? String((JSON.parse(readFileSync(resetFile(root), 'utf8')) as { epoch?: number }).epoch ?? '') : '';
  } catch {
    return '';
  }
};
const staleTab = (root: string, req: IncomingMessage) => {
  const stamp = resetStamp(root);
  return !!stamp && req.headers['x-aw-reset'] !== stamp;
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
        if (staleTab(root, req)) return send(res, 409, existsSync(file) ? readFileSync(file, 'utf8') : 'null');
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
  return { name: 'archivo-proxy', configureServer: (server) => void server.middlewares.use(handler), configurePreviewServer: (server) => void server.middlewares.use(handler) };
}

/**
 * Estado del Templo y de la Cruzada: data/cruzada.json. Cada guardado lleva un número de revisión: si otra pestaña
 * ha guardado algo más nuevo, se rechaza (409) y se devuelve lo vigente para que esa pestaña se ponga al día.
 */
type Slot = { v: 1; rev: number; slot?: string; name?: string; updated?: number; crusade?: unknown };
export function cruzadaProxy(root: string): Plugin {
  const dir = path.join(root, 'data');
  const file = path.join(dir, 'cruzada.json');
  const slots = path.join(dir, 'cruzadas');
  const readJson = (f: string) => (existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as Slot | null) : null);
  const writeJson = (f: string, j: unknown) => {
    mkdirSync(path.dirname(f), { recursive: true });
    writeFileSync(`${f}.tmp`, JSON.stringify(j), 'utf8');
    renameSync(`${f}.tmp`, f);
  };
  const safe = (id: string) => /^[a-z0-9-]{1,40}$/.test(id);
  const meta = (j: Slot | null, active: boolean) => {
    const c = (j?.crusade ?? null) as { turn?: number; worlds?: number; owner?: Record<string, string>; victory?: string; lost?: boolean } | null;
    return {
      id: j?.slot ?? 'principal',
      name: j?.name ?? 'Cruzada',
      active,
      turn: c?.turn ?? 0,
      worlds: c?.worlds ?? (c?.owner ? Object.values(c.owner).filter((o) => o === 'anarquia').length : 0),
      started: !!c,
      ended: c?.victory ? 'victoria' : c?.lost ? 'derrota' : null,
      updated: j?.updated ?? 0,
    };
  };
  /** Guarda la cruzada activa en su ranura antes de cambiar a otra. */
  const archive = () => {
    const cur = readJson(file);
    if (cur) writeJson(path.join(slots, `${cur.slot ?? 'principal'}.json`), { ...cur, slot: cur.slot ?? 'principal' });
    return cur;
  };
  // Ranuras: GET /api/cruzadas (lista) · POST /api/cruzadas {accion: 'nueva', name} | {accion: 'activar', id} · DELETE /api/cruzadas/<id>
  const slotHandler = async (req: IncomingMessage, res: ServerResponse) => {
    const id = decodeURIComponent((req.url ?? '').replace(/^\/api\/cruzadas\/?/, '').split('?')[0]);
    const cur = readJson(file);
    const curId = cur?.slot ?? 'principal';
    if (req.method === 'GET') {
      const list = existsSync(slots)
        ? readdirSync(slots)
            .filter((f) => f.endsWith('.json'))
            .map((f) => readJson(path.join(slots, f)))
            .filter((j): j is Slot => !!j && (j.slot ?? 'principal') !== curId)
            .map((j) => meta(j, false))
        : [];
      return send(res, 200, JSON.stringify([...(cur ? [meta(cur, true)] : []), ...list].sort((a, b) => Number(b.active) - Number(a.active) || b.updated - a.updated)));
    }
    if (req.method === 'POST') {
      const j = JSON.parse(await readBody(req)) as { accion?: string; id?: string; name?: string };
      const rev = (cur?.rev ?? 0) + 1;
      if (j.accion === 'nueva') {
        archive();
        const nid = `c${Date.now().toString(36)}`;
        const name =
          String(j.name ?? '')
            .trim()
            .slice(0, 40) || `Cruzada ${new Date().toLocaleDateString('es-ES')}`;
        writeJson(file, { v: 1, rev, slot: nid, name, updated: Date.now() });
        return send(res, 200, JSON.stringify({ ok: true, id: nid }));
      }
      if (j.accion === 'activar' && j.id && safe(j.id)) {
        if (j.id === curId) return send(res, 200, '{"ok":true}');
        const target = readJson(path.join(slots, `${j.id}.json`));
        if (!target) return send(res, 404, '{"error":"no existe"}');
        archive();
        writeJson(file, { ...target, rev });
        return send(res, 200, '{"ok":true}');
      }
      return send(res, 400, '{"error":"acción inválida"}');
    }
    // DELETE /api/cruzadas/todas: borra todas las cruzadas (también la activa); DELETE /api/cruzadas/<id>: una, la activa incluida
    if (req.method === 'DELETE' && id === 'todas') {
      if (existsSync(slots)) for (const f of readdirSync(slots)) if (f.endsWith('.json')) unlinkSync(path.join(slots, f));
      if (existsSync(file)) unlinkSync(file);
      return send(res, 200, '{"ok":true}');
    }
    if (req.method === 'DELETE' && safe(id)) {
      const f = path.join(slots, `${id}.json`);
      if (existsSync(f)) unlinkSync(f);
      if (id === curId && existsSync(file)) unlinkSync(file);
      return send(res, 200, '{"ok":true}');
    }
    return send(res, 405, '{"error":"método no permitido"}');
  };
  const handler = async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (req.url === '/api/reset') return send(res, 200, JSON.stringify({ epoch: resetStamp(root) }));
    if (req.url?.startsWith('/api/cruzadas')) {
      if (req.method !== 'GET' && staleTab(root, req)) return send(res, 409, '{"error":"datos borrados: recarga la página"}');
      try {
        return await slotHandler(req, res);
      } catch (e) {
        return send(res, 500, JSON.stringify({ error: e instanceof Error ? e.message : 'error' }));
      }
    }
    if (req.url !== '/api/cruzada' && !req.url?.startsWith('/api/cruzada?')) return next();
    try {
      if (req.method === 'GET') return send(res, 200, existsSync(file) ? readFileSync(file, 'utf8') : 'null');
      if (req.method === 'PUT') {
        const body = await readBody(req);
        if (staleTab(root, req)) return send(res, 409, existsSync(file) ? readFileSync(file, 'utf8') : 'null');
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
  return { name: 'cruzada-proxy', configureServer: (server) => void server.middlewares.use(handler), configurePreviewServer: (server) => void server.middlewares.use(handler) };
}
