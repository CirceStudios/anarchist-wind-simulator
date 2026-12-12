import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const raiz = process.cwd();
const tmp = mkdtempSync(join(tmpdir(), 'aw-cache-'));
const vite = await createServer({ configFile: false, server: { middlewareMode: true, ws: false }, appType: 'custom' });
const { limpiarCache, imagenesEnUso } = await vite.ssrLoadModule('/cache-util.ts');
process.chdir(tmp); // la caché de voz se crea relativa al directorio de trabajo
const { vozProxy } = await vite.ssrLoadModule('/voz-proxy.ts');
const fetchReal = globalThis.fetch;
after(async () => {
  globalThis.fetch = fetchReal;
  process.chdir(raiz);
  rmSync(tmp, { recursive: true, force: true });
  await vite.close();
});

const fichero = (dir, nombre, bytes, edadMs = 0) => {
  const p = join(dir, nombre);
  writeFileSync(p, Buffer.alloc(bytes));
  const t = (Date.now() - edadMs) / 1000;
  utimesSync(p, t, t);
};

test('API-02: la limpieza respeta el tope, borra primero lo más viejo y no toca lo protegido', () => {
  const dir = join(tmp, 'tope');
  mkdirSync(dir);
  fichero(dir, 'a.mp3', 100, 3000);
  fichero(dir, 'b.mp3', 100, 2000);
  fichero(dir, 'protegida.png', 100, 9000);
  fichero(dir, 'c.mp3', 100, 1000);
  const borrados = limpiarCache(dir, { maxBytes: 300, maxAgeMs: 0, protegido: (n) => n === 'protegida.png' });
  assert.deepEqual(borrados, ['a.mp3']);
  assert.ok(existsSync(join(dir, 'protegida.png')) && existsSync(join(dir, 'b.mp3')));
});

test('API-02: la caducidad borra lo viejo salvo lo protegido', () => {
  const dir = join(tmp, 'edad');
  mkdirSync(dir);
  fichero(dir, 'vieja.mp3', 10, 10 * 86_400_000);
  fichero(dir, 'nueva.mp3', 10, 1000);
  fichero(dir, 'guardada.jpg', 10, 10 * 86_400_000);
  assert.deepEqual(limpiarCache(dir, { maxBytes: 0, maxAgeMs: 86_400_000, protegido: (n) => n === 'guardada.jpg' }), ['vieja.mp3']);
});

test('API-02: las ilustraciones que cita un guardado se detectan como en uso', () => {
  const data = join(tmp, 'data');
  mkdirSync(join(data, 'cruzadas'), { recursive: true });
  mkdirSync(join(data, 'retratos'));
  writeFileSync(join(data, 'cruzadas', 'a.json'), JSON.stringify({ ilus: { noche_1: '/api/imagen/noche_1_abc.png' } }));
  writeFileSync(join(data, 'retratos', 'x.json'), '"/api/imagen/ignorada.png"');
  assert.deepEqual([...imagenesEnUso(data)], ['noche_1_abc.png']);
});

test('API-02: dos clientes que piden la misma frase a la vez cuestan una sola llamada al proveedor', async () => {
  let llamadas = 0;
  globalThis.fetch = async () => {
    llamadas++;
    await new Promise((r) => setTimeout(r, 60));
    return new Response(Buffer.from('mp3'), { status: 200 });
  };
  let handler;
  vozProxy({}, { key: 'falsa' }).configureServer({ middlewares: { use: (f) => { handler = f; } } });
  const pide = async () => {
    const req = Object.assign(Readable.from([Buffer.from(JSON.stringify({ text: 'Frase de prueba para el Rey.', role: 'circe', lang: 'es' }))]), { method: 'POST', url: '/api/voz', headers: {} });
    const res = { headers: {}, setHeader() {}, end(b) { this.body = b; } };
    await handler(req, res, () => assert.fail('sin ruta'));
    return res;
  };
  const [a, b] = await Promise.all([pide(), pide()]);
  assert.equal(a.statusCode, 200);
  assert.equal(b.statusCode, 200);
  assert.equal(llamadas, 1);
  assert.equal((await pide()).statusCode, 200);
  assert.equal(llamadas, 1); // y la tercera sale de la caché del disco
});
