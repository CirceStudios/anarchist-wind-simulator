// Archivo Táctico en el servidor local: data/archivo.json (fuera de git).
// GET /api/archivo → el archivo entero · PUT /api/archivo → fusiona el documento o confirma un borrón.
// Así sobrevive a borrar la caché del navegador y lo comparten todos los navegadores de este equipo.
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'fs';
import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'http';
import path from 'path';
import type { Plugin } from 'vite';
import { isSlotId, isSlotSnapshot, type SlotSnapshot as Slot } from './src/play/crusadeSave.ts';
import { archiveVisibility, hiddenKeysOf } from './src/play/archivePrefs.ts';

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
type Doc = Record<string, unknown> & { v: 1; epoch?: string; resetFrom?: string };
type Rec = Record<string, unknown>;
const arr = (d: Rec, k: string) => (Array.isArray(d[k]) ? (d[k] as Rec[]) : []);
function byKey(a: Rec[], b: Rec[], key: (x: Rec) => string): Rec[] {
  const m = new Map<string, Rec>();
  for (const x of a) m.set(key(x), x);
  for (const x of b) m.set(key(x), x); // lo que llega gana
  return [...m.values()];
}
const union = (a: unknown, b: unknown) => [...new Set([...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])])];
function decisions(a: Rec[]) {
  const counts = new Map<string, number>();
  return a.map((row) => {
    const signature = JSON.stringify(Object.keys(row).sort().map((key) => [key, row[key]]));
    const ordinal = (counts.get(signature) ?? 0) + 1;
    counts.set(signature, ordinal);
    return [`${signature}:${ordinal}`, row] as const;
  });
}
function merge(cur: Doc, inc: Doc): Doc {
  const deleted = union(cur.deleted, inc.deleted) as string[];
  const games = byKey(arr(cur, 'games'), arr(inc, 'games'), (x) => String(x.id)).sort((x, y) => String(x.date).localeCompare(String(y.date)));
  const gameOrder = new Map(games.map((game, i) => [String(game.id), i]));
  const decs = [...new Map([...decisions(arr(cur, 'decs')), ...decisions(arr(inc, 'decs'))]).values()]
    .sort((a, b) => (gameOrder.get(String(a.g)) ?? -1) - (gameOrder.get(String(b.g)) ?? -1)).slice(-12000);
  const entryMap = new Map(arr(cur, 'entries').map((entry) => [String(entry.id), entry]));
  for (const entry of arr(inc, 'entries')) {
    const prior = entryMap.get(String(entry.id));
    if (!prior || Number(entry.at ?? 0) > Number(prior.at ?? 0)) entryMap.set(String(entry.id), entry);
  }
  const visibility = archiveVisibility(cur.hiddenKeys, cur.visibility);
  for (const [key, op] of Object.entries(archiveVisibility(inc.hiddenKeys, inc.visibility))) {
    const prior = visibility[key];
    if (!prior || op.at > prior.at || (op.at === prior.at && op.id > prior.id)) visibility[key] = op;
  }
  const entries = [...entryMap.values()].filter((e) => !deleted.includes(String(e.id)) ||
    (e.src === 'datos' && visibility[`${e.about}:${e.key}`]?.hidden === false));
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
    visibility,
    hiddenKeys: hiddenKeysOf(visibility),
    migrated: !!(cur.migrated || inc.migrated),
    resetFrom: undefined,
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
        const epoch = cur?.epoch ?? 'e0';
        const incoming = j.epoch ?? 'e0';
        if (incoming !== epoch && j.resetFrom !== epoch) return send(res, 409, JSON.stringify(cur));
        if (j.resetFrom !== undefined && (typeof j.resetFrom !== 'string' || typeof j.epoch !== 'string' || j.resetFrom === j.epoch))
          return send(res, 400, '{"error":"borrón inválido"}');
        const out = cur && incoming === epoch ? merge(cur, { ...j, epoch: incoming }) : { ...j, epoch: incoming, reset: undefined, resetFrom: undefined };
        const text = JSON.stringify(out);
        writeJson(file, out);
        return send(res, 200, text);
      }
      return send(res, 405, '{"error":"método no permitido"}');
    } catch (e) {
      return send(res, 500, JSON.stringify({ error: e instanceof Error ? e.message : 'error' }));
    }
  };
  return { name: 'archivo-proxy', configureServer: (server) => void server.middlewares.use(handler), configurePreviewServer: (server) => void server.middlewares.use(handler) };
}

const writeJson = (f: string, j: unknown) => {
  mkdirSync(path.dirname(f), { recursive: true });
  const tmp = `${f}.tmp`;
  const fd = openSync(tmp, 'w');
  try {
    writeFileSync(fd, JSON.stringify(j), 'utf8');
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
  renameSync(tmp, f);
};
const removeFile = (f: string) => { if (existsSync(f)) unlinkSync(f); };

export function cruzadaProxy(root: string): Plugin {
  const dir = path.join(root, 'data');
  const file = path.join(dir, 'cruzada.json');
  const slots = path.join(dir, 'cruzadas');
  let emptyGeneration = randomUUID();
  const legacyGeneration = randomUUID();
  type Read = { doc: Slot | null; issue?: 'recovered' | 'corrupt' };
  const read = (f: string, slot?: string): Read => {
    const parse = (source: string): Slot => {
      const saved: unknown = JSON.parse(readFileSync(source, 'utf8'));
      if (!isSlotSnapshot(saved) || (slot && (saved.slot ?? 'principal') !== slot)) throw new Error('Invalid save snapshot');
      return saved;
    };
    if (!existsSync(f)) return { doc: null };
    try {
      return { doc: parse(f) };
    } catch {
      console.warn(`[cruzada] Invalid snapshot: ${path.basename(f)}`);
      if (existsSync(`${f}.bak`)) {
        try {
          return { doc: parse(`${f}.bak`), issue: 'recovered' };
        } catch {
          console.warn(`[cruzada] Invalid backup: ${path.basename(f)}`);
        }
      }
      return { doc: null, issue: 'corrupt' };
    }
  };
  const tag = ({ doc, issue }: Read) => doc
    ? `"${doc.slot ?? 'principal'}:${doc.generation ?? legacyGeneration}:${doc.rev}${issue ? ':recovered' : ''}"`
    : `"${issue ?? 'empty'}:${emptyGeneration}"`;
  const snapshot = (res: ServerResponse, current: Read, code = 200) => {
    res.setHeader('ETag', tag(current));
    if (current.issue) res.setHeader('X-AW-Recovery', current.issue);
    if (current.issue === 'corrupt') return send(res, 422, '{"error":"cruzada dañada"}');
    return send(res, code, JSON.stringify(current.doc));
  };
  const matches = (req: IncomingMessage, current: Read) => req.headers['if-match'] === tag(current);
  const keepPrevious = (f: string, previous: Read) => {
    if (previous.doc && !previous.issue) writeJson(`${f}.bak`, previous.doc);
  };
  const meta = ({ doc: j, issue }: Read, active: boolean, id = j?.slot ?? 'principal') => {
    const c = (j?.crusade ?? null) as { turn?: number; worlds?: number; owner?: Record<string, string>; victory?: string; lost?: boolean } | null;
    return {
      id,
      issue,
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
  const archive = (cur: Slot | null) => {
    if (!cur) return;
    const id = cur.slot ?? 'principal';
    const f = path.join(slots, `${id}.json`);
    keepPrevious(f, read(f, id));
    writeJson(f, { ...cur, slot: id });
  };
  const replaceActive = (doc: Slot, current: Read) => {
    if (current.issue === 'corrupt') {
      const quarantine = path.join(dir, `cruzada-danada-${randomUUID()}`);
      if (existsSync(`${file}.bak`)) renameSync(`${file}.bak`, `${quarantine}.bak`);
      // Copy before replacing so a failed write cannot leave the active file missing.
      writeFileSync(`${quarantine}.json`, readFileSync(file));
    }
    removeFile(`${file}.bak`);
    writeJson(file, doc);
  };
  // Ranuras: GET /api/cruzadas (lista) · POST /api/cruzadas {accion: 'nueva', name} | {accion: 'activar', id} · DELETE /api/cruzadas/<id>
  const slotHandler = async (req: IncomingMessage, res: ServerResponse) => {
    const id = decodeURIComponent((req.url ?? '').replace(/^\/api\/cruzadas\/?/, '').split('?')[0]);
    const input = req.method === 'POST' ? JSON.parse(await readBody(req)) as { accion?: string; id?: string; name?: string } : null;
    const current = read(file);
    const curId = current.issue === 'corrupt' ? '@activa' : current.doc?.slot ?? 'principal';
    if (req.method === 'GET') {
      const list = existsSync(slots)
        ? readdirSync(slots)
            .filter((f) => f.endsWith('.json'))
            .map((f) => f.slice(0, -5))
            .filter((id) => isSlotId(id) && (!(current.doc || current.issue) || id !== curId))
            .map((id) => meta(read(path.join(slots, `${id}.json`), id), false, id))
        : [];
      return send(res, 200, JSON.stringify([...(current.doc || current.issue ? [meta(current, true, curId)] : []), ...list].sort((a, b) => Number(b.active) - Number(a.active) || b.updated - a.updated)));
    }
    if (staleTab(root, req) || !matches(req, current)) return snapshot(res, current, 409);
    if (req.method === 'POST' && input) {
      const j = input;
      if (j.accion === 'nueva') {
        archive(current.doc);
        const nid = `c-${randomUUID()}`;
        const name =
          String(j.name ?? '')
            .trim()
            .slice(0, 40) || `Cruzada ${new Date().toLocaleDateString('es-ES')}`;
        const doc: Slot = { v: 1, rev: 0, slot: nid, generation: randomUUID(), name, updated: Date.now() };
        replaceActive(doc, current);
        return snapshot(res, { doc });
      }
      if (j.accion === 'activar' && isSlotId(j.id)) {
        if (current.doc && j.id === curId) return snapshot(res, current);
        const target = read(path.join(slots, `${j.id}.json`), j.id);
        if (!target.doc) return send(res, target.issue ? 422 : 404, '{"error":"ranura no disponible"}');
        archive(current.doc);
        const doc = { ...target.doc, slot: j.id, generation: randomUUID(), writeId: undefined };
        replaceActive(doc, current);
        if (target.issue) res.setHeader('X-AW-Recovery', target.issue);
        return snapshot(res, { doc });
      }
      return send(res, 400, '{"error":"acción inválida"}');
    }
    // DELETE /api/cruzadas/todas: borra todas las cruzadas (también la activa); DELETE /api/cruzadas/<id>: una, la activa incluida
    if (req.method === 'DELETE' && id === 'todas') {
      if (existsSync(slots)) for (const f of readdirSync(slots)) if (/^[a-z0-9-]{1,40}\.json(?:\.bak)?$/.test(f)) removeFile(path.join(slots, f));
      removeFile(`${file}.bak`);
      removeFile(file);
      emptyGeneration = randomUUID();
      return snapshot(res, { doc: null });
    }
    if (req.method === 'DELETE' && id === '@activa' && current.issue === 'corrupt') {
      removeFile(`${file}.bak`);
      removeFile(file);
      emptyGeneration = randomUUID();
      return snapshot(res, { doc: null });
    }
    if (req.method === 'DELETE' && isSlotId(id)) {
      if (current.issue === 'corrupt') return snapshot(res, current);
      const f = path.join(slots, `${id}.json`);
      removeFile(`${f}.bak`);
      removeFile(f);
      if (id !== curId || (!current.doc && !current.issue)) return snapshot(res, current);
      removeFile(`${file}.bak`);
      removeFile(file);
      emptyGeneration = randomUUID();
      return snapshot(res, { doc: null });
    }
    return send(res, 405, '{"error":"método no permitido"}');
  };
  const handler = async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (req.url === '/api/reset') return send(res, 200, JSON.stringify({ epoch: resetStamp(root) }));
    if (req.url?.startsWith('/api/cruzadas')) {
      try {
        return await slotHandler(req, res);
      } catch (e) {
        return send(res, 500, JSON.stringify({ error: e instanceof Error ? e.message : 'error' }));
      }
    }
    if (req.url !== '/api/cruzada' && !req.url?.startsWith('/api/cruzada?')) return next();
    try {
      if (req.method === 'GET') return snapshot(res, read(file));
      if (req.method === 'PUT') {
        const j: unknown = JSON.parse(await readBody(req));
        if (!isSlotSnapshot(j)) return send(res, 400, '{"error":"formato inválido"}');
        const current = read(file);
        const writeId = req.headers['x-aw-write'];
        if (current.issue === 'corrupt' || staleTab(root, req) || (j.slot ?? 'principal') !== (current.doc?.slot ?? 'principal')) return snapshot(res, current, 409);
        if (!current.issue && isSlotId(writeId) && writeId === current.doc?.writeId) return snapshot(res, current);
        if (!matches(req, current)) return snapshot(res, current, 409);
        const doc = {
          ...j,
          name: current.doc?.name ?? j.name,
          slot: current.doc?.slot ?? 'principal',
          generation: current.issue ? randomUUID() : current.doc ? current.doc.generation ?? legacyGeneration : randomUUID(),
          rev: (current.doc?.rev ?? 0) + 1,
          writeId: isSlotId(writeId) ? writeId : undefined,
        };
        keepPrevious(file, current);
        writeJson(file, doc);
        return snapshot(res, { doc });
      }
      return send(res, 405, '{"error":"método no permitido"}');
    } catch (e) {
      return send(res, 500, JSON.stringify({ error: e instanceof Error ? e.message : 'error' }));
    }
  };
  return { name: 'cruzada-proxy', configureServer: (server) => void server.middlewares.use(handler), configurePreviewServer: (server) => void server.middlewares.use(handler) };
}
