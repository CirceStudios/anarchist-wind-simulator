import assert from 'node:assert/strict';
import http from 'node:http';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, ws: false }, appType: 'custom' });
const { cogitadorProxy } = await vite.ssrLoadModule('/cogitador-proxy.ts');

// proveedor simulado: sin facturación ni red externa
let mode = 'ok';
let providerAborted = false;
const provider = http.createServer((req, res) => {
  req.resume();
  req.on('close', () => { if (mode === 'hang') providerAborted = true; });
  if (mode === 'headers-only') return void res.writeHead(200, { 'Content-Type': 'application/json' }); // cabeceras y ningún cuerpo
  if (mode === 'hang') return;
  if (mode === 'stream-fail') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream' });
    res.write('data: {"choices":[{"delta":{"content":"hola"}}]}\n');
    return void setTimeout(() => res.destroy(), 30);
  }
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }));
});
await new Promise((r) => provider.listen(0, '127.0.0.1', r));
process.env.DEEPSEEK_URL = `http://127.0.0.1:${provider.address().port}/chat`;
process.env.DEEPSEEK_TIMEOUT_MS = '150';

let handler;
cogitadorProxy('clave-falsa').configureServer({ middlewares: { use: (fn) => { handler = fn; } } });
const app = http.createServer((req, res) => void handler(req, res, () => res.end('next')));
await new Promise((r) => app.listen(0, '127.0.0.1', r));
after(async () => {
  app.closeAllConnections();
  provider.closeAllConnections();
  app.close();
  provider.close();
  await vite.close();
});

const call = (body) =>
  fetch(`http://127.0.0.1:${app.address().port}/api/cogitador`, { method: 'POST', body: JSON.stringify({ system: 's', user: 'u', ...body }) });

test('API-01: cabeceras del proveedor sin cuerpo acaban en un 504 recuperable', async () => {
  mode = 'headers-only';
  const r = await call({});
  assert.equal(r.status, 504);
  assert.match((await r.json()).error, /timed out/);
});

test('API-01: un fallo tras el primer fragmento cierra el flujo sin segunda respuesta ni caída', async () => {
  mode = 'stream-fail';
  const r = await call({ json: false, stream: true });
  assert.equal(r.status, 200);
  assert.equal(await r.text(), 'hola');
  mode = 'ok';
  assert.equal((await call({})).status, 200); // el servidor sigue vivo
});

test('API-01: si el cliente se desconecta se cancela al proveedor', async () => {
  mode = 'hang';
  providerAborted = false;
  process.env.DEEPSEEK_TIMEOUT_MS = '5000';
  const ctrl = new AbortController();
  const req = fetch(`http://127.0.0.1:${app.address().port}/api/cogitador`, { method: 'POST', body: JSON.stringify({ system: 's', user: 'u' }), signal: ctrl.signal }).catch(() => null);
  await new Promise((r) => setTimeout(r, 100));
  ctrl.abort();
  await req;
  await new Promise((r) => setTimeout(r, 150));
  assert.equal(providerAborted, true);
  process.env.DEEPSEEK_TIMEOUT_MS = '150';
});

// ───── RED-01: guardia de acceso ─────
const { crearGuardia } = await vite.ssrLoadModule('/acceso-proxy.ts');
const pedir = (g, { method = 'GET', url = '/', headers = {}, ip = '192.168.1.20', host = 'localhost:3000' } = {}) => {
  const res = { headers: {}, statusCode: 200, setHeader(k, v) { this.headers[k] = v; }, on() {}, end() { this.ended = true; } };
  let pasa = false;
  g({ method, url, headers: { host, ...headers }, socket: { remoteAddress: ip } }, res, () => (pasa = true));
  return { status: res.statusCode, pasa, res };
};
const base = { lan: false, hosts: [], porMinuto: 2, concurrentes: 1 };

test('RED-01: rechaza un host desconocido y acepta localhost o una IP', () => {
  const g = crearGuardia(base);
  assert.equal(pedir(g, { host: 'evil.example.com' }).status, 403);
  assert.equal(pedir(g, { host: '127.0.0.1:3000' }).pasa, true);
  assert.equal(crearGuardia({ ...base, hosts: ['equipo.local'] }) && pedir(crearGuardia({ ...base, hosts: ['equipo.local'] }), { host: 'equipo.local:3000' }).pasa, true);
});

test('RED-01: una escritura a /api desde otro origen se rechaza; las lecturas y el mismo origen pasan', () => {
  const g = crearGuardia(base);
  assert.equal(pedir(g, { method: 'PUT', url: '/api/archivo', headers: { origin: 'http://evil.example.com' } }).status, 403);
  assert.equal(pedir(g, { method: 'PUT', url: '/api/archivo', headers: { origin: 'http://localhost:3000' } }).pasa, true);
  assert.equal(pedir(g, { method: 'GET', url: '/api/archivo', headers: { origin: 'http://evil.example.com' } }).pasa, true);
});

test('RED-01: en LAN hace falta el token (cookie o ?aw_token=) salvo desde la propia máquina', () => {
  const g = crearGuardia({ ...base, lan: true, token: 'secreto' });
  assert.equal(pedir(g, { url: '/api/cruzada' }).status, 401);
  assert.equal(pedir(g, { url: '/api/cruzada', headers: { cookie: 'aw-token=otro' } }).status, 401);
  assert.equal(pedir(g, { url: '/api/cruzada', headers: { cookie: 'aw-token=secreto' } }).pasa, true);
  const login = pedir(g, { url: '/?aw_token=secreto' });
  assert.equal(login.status, 302);
  assert.match(login.res.headers['Set-Cookie'], /HttpOnly; SameSite=Strict/);
  assert.equal(login.res.headers.Location, '/');
  assert.equal(pedir(g, { url: '/api/cruzada', ip: '127.0.0.1' }).pasa, true);
});

test('RED-01: los servicios de pago tienen tope por minuto y de concurrencia', () => {
  let t = 0;
  const g = crearGuardia({ ...base, porMinuto: 3, concurrentes: 10, ahora: () => t });
  for (let i = 0; i < 3; i++) assert.equal(pedir(g, { method: 'POST', url: '/api/voz' }).pasa, true);
  assert.equal(pedir(g, { method: 'POST', url: '/api/voz' }).status, 429);
  assert.equal(pedir(g, { method: 'POST', url: '/api/voz', ip: '10.0.0.9' }).pasa, true); // otro cliente
  t = 61_000;
  assert.equal(pedir(g, { method: 'POST', url: '/api/voz' }).pasa, true);
  const c = crearGuardia({ ...base, porMinuto: 99, concurrentes: 1 });
  assert.equal(pedir(c, { method: 'POST', url: '/api/imagen' }).pasa, true);
  assert.equal(pedir(c, { method: 'POST', url: '/api/imagen' }).status, 429); // la primera no ha terminado
});
