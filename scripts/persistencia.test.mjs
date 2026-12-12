import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, ws: false }, appType: 'custom' });
after(() => vite.close());
const { archivoProxy, cruzadaProxy } = await vite.ssrLoadModule('/archivo-proxy.ts');

async function fixture(t, plugin) {
  const root = await mkdtemp(join(tmpdir(), 'aw-persistence-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  let handler;
  plugin(root).configureServer({ middlewares: { use: (fn) => { handler = fn; } } });
  const send = async (method, url, body, tag, writeId) => {
    const req = Object.assign(Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))]), {
      method, url, headers: { 'if-match': tag, 'x-aw-write': writeId },
    });
    const headers = {};
    const res = {
      setHeader(k, v) { headers[k] = v; },
      end(text) { this.json = JSON.parse(text); },
    };
    await handler(req, res, () => assert.fail(`Unrouted: ${url}`));
    return { status: res.statusCode, data: res.json, tag: headers.ETag, recovery: headers['X-AW-Recovery'] };
  };
  return { root, send };
}

test('slot activation and deletion reject stale writes; a lost acknowledgement is idempotent', async (t) => {
  const { send } = await fixture(t, cruzadaProxy);
  const empty = await send('GET', '/api/cruzada');
  const a = await send('POST', '/api/cruzadas', { accion: 'nueva', name: 'Ficticia A' }, empty.tag);
  const change = { ...a.data, warp: 40 };
  const saved = await send('PUT', '/api/cruzada', change, a.tag, 'save-one');
  const replay = await send('PUT', '/api/cruzada', change, a.tag, 'save-one');
  assert.equal(saved.data.rev, a.data.rev + 1);
  assert.deepEqual(replay, saved);
  const b = await send('POST', '/api/cruzadas', { accion: 'nueva', name: 'Ficticia B' }, saved.tag);
  const stale = { ...change, rev: 99, warp: 999 };
  assert.equal((await send('PUT', '/api/cruzada', stale, saved.tag)).status, 409);
  assert.equal((await send('DELETE', `/api/cruzadas/${b.data.slot}`, undefined, saved.tag)).status, 409);
  const back = await send('POST', '/api/cruzadas', { accion: 'activar', id: a.data.slot }, b.tag);
  assert.equal(back.data.warp, 40);
  assert.notEqual(back.tag, saved.tag);
  assert.equal((await send('PUT', '/api/cruzada', stale, saved.tag)).status, 409);
  const deleted = await send('DELETE', `/api/cruzadas/${a.data.slot}`, undefined, back.tag);
  assert.equal(deleted.data, null);
  assert.equal((await send('PUT', '/api/cruzada', stale, back.tag)).status, 409);
  assert.equal((await send('GET', '/api/cruzada')).data, null);
});

test('damaged saves do not hide healthy slots; recover only the backup of the active generation', async (t) => {
  const { root, send } = await fixture(t, cruzadaProxy);
  const dir = join(root, 'data', 'cruzadas');
  await mkdir(dir, { recursive: true });
  const active = join(root, 'data', 'cruzada.json');
  await writeFile(active, JSON.stringify({ v: 1, rev: 2, warp: 31 }));
  await writeFile(join(dir, 'good.json'), JSON.stringify({ v: 1, rev: 1, slot: 'good', warp: 70 }));
  await writeFile(join(dir, 'broken.json'), '{');
  const list = await send('GET', '/api/cruzadas');
  assert.equal(list.status, 200);
  assert.deepEqual(list.data.map((slot) => [slot.id, slot.issue]), [['principal', undefined], ['broken', 'corrupt'], ['good', undefined]]);
  const legacy = await send('GET', '/api/cruzada');
  assert.equal((await send('PUT', '/api/cruzada', { ...legacy.data, crusade: { v: 2 } }, legacy.tag)).status, 400);
  await mkdir(`${active}.tmp`);
  assert.equal((await send('PUT', '/api/cruzada', { ...legacy.data, warp: 33 }, legacy.tag)).status, 500);
  assert.deepEqual(await send('GET', '/api/cruzada'), legacy);
  await rm(`${active}.tmp`, { recursive: true });
  await send('PUT', '/api/cruzada', { ...legacy.data, warp: 32 }, legacy.tag);
  await writeFile(active, '{');
  const recovered = await send('GET', '/api/cruzada');
  assert.equal(recovered.recovery, 'recovered');
  assert.equal(recovered.data.warp, 31);
  const good = await send('POST', '/api/cruzadas', { accion: 'activar', id: 'good' }, recovered.tag);
  assert.equal(good.data.warp, 70);
  await writeFile(active, '{');
  const damaged = await send('GET', '/api/cruzada');
  assert.equal(damaged.status, 422);
  const reopen = await send('POST', '/api/cruzadas', { accion: 'activar', id: 'principal' }, damaged.tag);
  assert.equal(reopen.data.warp, 31);
});

test('archive merge keeps decisions and the newest visibility operation; reset does not replay over later edits', async (t) => {
  const { send } = await fixture(t, archivoProxy);
  const first = { g: 'test', k: 'roll', p: 1 };
  const second = { g: 'test', k: 'move' };
  const archive = { v: 1, epoch: 'e0', decs: [first, first, second] };
  const commit = (body) => send('PUT', '/api/archivo', body);
  const key = 'cadete:example';
  const hidden = { ...archive, visibility: { [key]: { at: 1, id: 'hide', hidden: true } } };
  await commit(hidden);
  await commit({ ...archive, visibility: { [key]: { at: 2, id: 'restore', hidden: false } } });
  const older = await commit({ ...hidden, decs: [first] });
  assert.deepEqual(older.data.decs, archive.decs);
  assert.deepEqual(older.data.hiddenKeys, []);
  const reset = { v: 1, epoch: 'fresh', resetFrom: 'e0', migrated: true };
  assert.equal((await commit(reset)).data.decs, undefined);
  await commit({ ...archive, epoch: 'fresh' });
  assert.deepEqual((await commit(reset)).data.decs, archive.decs);
  assert.equal((await commit(hidden)).status, 409);
  assert.equal((await commit({ ...reset, epoch: 'stale-reset' })).status, 409);
});

function mockStorage(t, local = new Map()) {
  const prevStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true, value: {
      getItem: (key) => local.get(key) ?? null,
      setItem: (key, value) => local.set(key, value),
      removeItem: (key) => local.delete(key),
    },
  });
  const previousFetch = globalThis.fetch;
  const previousWindow = globalThis.window;
  globalThis.window = {};
  t.after(() => {
    globalThis.fetch = previousFetch;
    if (previousWindow) globalThis.window = previousWindow;
    else delete globalThis.window;
    if (prevStorage) Object.defineProperty(globalThis, 'localStorage', prevStorage);
    else delete globalThis.localStorage;
  });
  return local;
}

test('browser loads an offline copy, serializes writes, and clears memory on authoritative deletion', async (t) => {
  const { send } = await fixture(t, cruzadaProxy);
  const empty = await send('GET', '/api/cruzada');
  const server = await send('POST', '/api/cruzadas', { accion: 'nueva', name: 'Ficticia local' }, empty.tag);
  const local = mockStorage(t, new Map([['aw-cruzada', JSON.stringify({ doc: { ...server.data, warp: 18 }, base: server.tag, pending: false })]]));
  let outage = true, release, begun;
  const began = new Promise((resolve) => { begun = resolve; });
  const gate = new Promise((resolve) => { release = resolve; });
  const seen = [];
  globalThis.fetch = async (url, opts = {}) => {
    if (outage) return new Response(null, { status: 503 });
    const body = opts.body ? JSON.parse(opts.body) : undefined;
    if (opts.method === 'PUT') {
      seen.push(body.warp);
      if (seen.length === 1) {
        begun();
        await gate;
      }
    }
    const r = await send(opts.method ?? 'GET', url, body, opts.headers?.['If-Match'], opts.headers?.['X-AW-Write']);
    return new Response(JSON.stringify(r.data), { status: r.status, headers: r.tag ? { ETag: r.tag } : {} });
  };
  const temple = await vite.ssrLoadModule('/src/play/templo.ts');
  assert.equal((await temple.loadTemple()).warp, 18);
  assert.equal(temple.templeSaveStatus(), 'offline');
  outage = false;
  temple.temple().warp = 19;
  temple.saveTemple(true);
  await began;
  temple.temple().warp = 20;
  temple.saveTemple(true);
  assert.deepEqual(seen, [19]);
  release();
  assert.equal(await temple.flushTemple(), true);
  assert.deepEqual(seen, [19, 20]);
  assert.equal((await send('GET', '/api/cruzada')).data.warp, 20);
  const setItem = localStorage.setItem;
  localStorage.setItem = () => { throw new DOMException('Fixture quota', 'QuotaExceededError'); };
  outage = true;
  temple.temple().warp = 21;
  temple.saveTemple(true);
  assert.equal(await temple.flushTemple(), false);
  assert.equal(temple.templeSaveStatus(), 'storage');
  assert.equal(temple.temple().warp, 21);
  localStorage.setItem = setItem;
  outage = false;
  assert.equal(await temple.flushTemple(), true);
  const latest = await send('GET', '/api/cruzada');
  assert.equal(latest.data.warp, 21);
  await send('DELETE', `/api/cruzadas/${latest.data.slot}`, undefined, latest.tag);
  await temple.loadTemple(true);
  assert.equal(temple.temple().warp, undefined);
  assert.equal(local.has('aw-cruzada'), false);
});

test('archive keeps an offline reset in the browser until the server confirms it', async (t) => {
  const { send } = await fixture(t, archivoProxy);
  const local = mockStorage(t);
  const opened = await send('PUT', '/api/archivo', { v: 1, epoch: 'e0', migrated: true, decs: [{ g: 'example', k: 'roll' }] });
  assert.equal(opened.status, 200);
  let outage = false;
  globalThis.fetch = async (url, opts = {}) => {
    if (outage) return new Response(null, { status: 503 });
    const r = await send(opts.method ?? 'GET', url, opts.body ? JSON.parse(opts.body) : undefined);
    return new Response(JSON.stringify(r.data), { status: r.status });
  };
  const archive = await vite.ssrLoadModule('/src/play/archivo.ts');
  assert.equal((await archive.loadArchive()).decs.length, 1);
  outage = true;
  await archive.wipeArchive();
  assert.equal(archive.archiveSync(), 'offline');
  assert.equal(JSON.parse(local.get('aw-archivo')).resetFrom, 'e0');
  assert.equal((await send('GET', '/api/archivo')).data.decs.length, 1);
  outage = false;
  await archive.retryArchive();
  assert.equal(archive.archiveSync(), null);
  assert.equal(JSON.parse(local.get('aw-archivo')).pending, undefined);
  assert.deepEqual((await send('GET', '/api/archivo')).data.decs, []);
});
