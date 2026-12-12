import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createReadStream } from 'node:fs';
import { stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { createServer as viteServer } from 'vite';

const brief = 'aside[aria-labelledby="circe-operations"]';
const audience = '[role="dialog"][aria-labelledby="audience-room"]';
const css = (selector) => ['css selector', selector];
const button = (text, inside = '') => ['xpath', `${inside}//button[contains(normalize-space(.), ${JSON.stringify(text)})]`];
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp' };

async function until(fn, label, timeout = 10000) {
  for (const end = Date.now() + timeout; Date.now() < end;) {
    const result = await fn();
    if (result) return result;
    await sleep(100);
  }
  throw new Error(`Timed out: ${label}`);
}

function tone() {
  const rate = 8000, samples = rate * 2;
  const wav = Buffer.alloc(44 + samples * 2);
  wav.write('RIFF', 0); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate * 2, 28);
  wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36);
  wav.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++) wav.writeInt16LE(Math.round(400 * Math.sin(i * 0.24)), 44 + i * 2);
  return wav;
}

// npm run build && node --test scripts/circe-browser.mjs (Firefox and geckodriver; override with FIREFOX and GECKODRIVER).
test('Firefox: room orders, saved receipts and manual battle continuity', { timeout: 180000 }, async (t) => {
  const browserPath = process.env.FIREFOX ?? '/usr/bin/firefox';
  const driverPath = process.env.GECKODRIVER ?? 'geckodriver';
  const dist = resolve('dist');
  await stat(resolve(dist, 'index.html'));
  const vite = await viteServer({ configFile: false, server: { middlewareMode: true, ws: false }, appType: 'custom' });
  let doc, homeId, battleDoc, checkpoint, skirmish;
  try {
    const load = (name) => vite.ssrLoadModule(`/src/play/galaxia/${name}.ts`);
    const estado = await load('estado');
    const { dip } = await load('diplomacia');
    const { fl } = await load('flotas');
    const { eco } = await load('economia');
    const { temple } = await vite.ssrLoadModule('/src/play/templo.ts');
    const g = estado.startGalaxy(42);
    g.tuto = true;
    for (const k of estado.GRES) g.res[k] = 100000;
    const gal = estado.galaxy(g);
    homeId = gal.home;
    fl(g).yards[gal.home].queue.push({ cls: 'carguero', left: 3 });
    eco(g).orders = { [homeId]: { ceramita: 300 } };
    Object.assign(dip(g).rel.tau, { contact: true, att: 80 });
    doc = JSON.parse(JSON.stringify({ ...temple(), name: 'Fase Cuatro', slot: 'phase-four' }));
    const { prepareBattle, armyPool } = await load('batallas');
    const { Session } = await vite.ssrLoadModule('/src/play/session.ts');
    const { DEFAULT_CONFIG } = await vite.ssrLoadModule('/src/play/battle.ts');
    temple().slot = 'manual-battle';
    const fleet = fl(g).fleets[0];
    const lane = gal.adj[gal.home][0];
    const target = lane.a === gal.home ? lane.b : lane.a;
    fleet.at = target;
    fleet.troops = 4;
    g.owner[target] = 'imperio';
    g.garrison[target] = 3;
    (fl(g).orbit ??= {})[target] = g.turn;
    const r = prepareBattle('asalto', fleet.id, [armyPool()[0]], 'jugar');
    assert.ok(r.cfg, r.error);
    battleDoc = JSON.parse(JSON.stringify({ ...temple(), name: 'Batalla manual' }));
    const s = new Session(456, 'Asalto ficticio', 'veterano', { ...DEFAULT_CONFIG, ...r.cfg, deploy: false });
    let decisions = 0;
    for (let i = 0; i < 100 && !s.done && !(decisions >= 2 && s.step?.free); i++) {
      const step = s.step;
      const decision = !!(step.choice || step.pickUnit || step.pickPoint || step.free);
      s.next(step.choice?.[0]?.id ?? step.pickUnit?.candidates[0] ?? (step.pickPoint ? null : undefined), decision);
      if (decision) decisions++;
    }
    assert.ok(decisions >= 2 && s.step?.free);
    checkpoint = JSON.parse(JSON.stringify(s.save()));
    skirmish = new Session(123, 'Escaramuza ficticia', 'veterano', DEFAULT_CONFIG).save();
  } finally {
    await vite.close();
  }

  let probe;
  const ship = 'encarga nave carguero en Roca Negra';
  const treaty = 'ofrece tratado comercio a tau';
  const supplies = 'cancela pedido de suministros en Roca Negra';
  let releaseTreaty;
  const api = { treaty: 0, voices: [], images: [], sources: [] };
  const audio = tone();
  const server = createServer(async (req, res) => {
    const { pathname } = new URL(req.url, 'http://localhost');
    const json = (body, status = 200) => res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
    let body;
    if (req.method === 'POST' || req.method === 'PUT') {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      body = JSON.parse(Buffer.concat(chunks).toString());
    }
    if (pathname === '/api/cruzada') {
      const tag = () => `"${doc.slot}:fixture:${doc.rev}"`;
      if (req.method === 'PUT') {
        if (req.headers['if-match'] !== tag()) {
          res.setHeader('ETag', tag());
          return json(doc, 409);
        }
        doc = { ...body, rev: doc.rev + 1, writeId: req.headers['x-aw-write'] };
      }
      res.setHeader('ETag', tag());
      return json(doc);
    }
    if (pathname === '/api/archivo') return json(body ?? null);
    if (pathname === '/api/cruzadas') return json([{ id: doc.slot, name: doc.name, active: true, turn: doc.crusade.turn, worlds: 1, started: true, ended: null }]);
    if (pathname === '/api/imagen') {
      api.images.push(body);
      return json({ url: `/estancias/${body.estancia}.jpg` });
    }
    if (pathname === '/api/voz') {
      if (req.method === 'GET') return json({ ok: true });
      api.voices.push(body);
      return res.writeHead(200, { 'Content-Type': 'audio/wav' }).end(audio);
    }
    if (pathname === '/api/cogitador') {
      if (req.method === 'GET') return json({ ok: true });
      const respond = (content) => json({ content: JSON.stringify(content) });
      if (body.system.includes('"ordenes"')) {
        api.sources.push(JSON.parse(body.user));
        return respond({ ordenes: [probe, ship, treaty, supplies], pendientes: ['La escolta queda por decidir.'] });
      }
      if (body.system.includes('dark political fairy tale')) return respond({ texto: 'Circe dobló el mapa sin apartar la mirada.', pregunta: '' });
      if (body.system.includes('"acepta":true|false,"mensaje"')) {
        api.treaty++;
        await new Promise((done) => { releaseTreaty = done; });
        return respond({ acepta: true, mensaje: 'Aceptamos abrir el comercio.' });
      }
      return respond({ texto: 'Las cartas quedan sobre la mesa.', audiencia: false, hablar: false });
    }
    if (pathname.startsWith('/api/')) return json({ error: 'API not mocked' }, 404);
    const file = resolve(dist, `.${pathname === '/' ? '/index.html' : decodeURIComponent(pathname)}`);
    const info = file.startsWith(`${dist}${sep}`) && await stat(file).catch(() => undefined);
    if (!info?.isFile()) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': mime[extname(file)] ?? 'application/octet-stream', 'Content-Length': info.size });
    createReadStream(file).pipe(res);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { releaseTreaty?.(); server.closeAllConnections(); server.close(); });
  const origin = `http://127.0.0.1:${server.address().port}`;

  const driver = spawn(driverPath, ['--host', '127.0.0.1', '--port', '0'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let driverLog = '', port, session;
  driver.on('error', (err) => { driverLog += err.message; });
  for (const stream of [driver.stdout, driver.stderr]) stream.on('data', (data) => {
    driverLog += data;
    port ??= driverLog.match(/Listening on 127\.0\.0\.1:(\d+)/)?.[1];
  });
  t.after(async () => {
    try { if (session) await wd('DELETE', ''); }
    finally { if (driver.exitCode === null && driver.pid) driver.kill(); }
  });
  await until(() => port || driver.exitCode !== null, 'geckodriver starts');
  assert.ok(port, driverLog);
  async function wd(method, path, body) {
    const response = await fetch(`http://127.0.0.1:${port}${session ? `/session/${session}` : ''}${path}`, {
      method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000),
    });
    const { value } = await response.json();
    if (!response.ok) throw Object.assign(new Error(value.message), { code: value.error });
    return value;
  }
  const browser = await wd('POST', '/session', { capabilities: { alwaysMatch: { browserName: 'firefox', webSocketUrl: true, unhandledPromptBehavior: 'ignore', 'moz:firefoxOptions': {
    binary: browserPath, args: ['-headless'], prefs: { 'media.autoplay.default': 0 },
  } } } });
  session = browser.sessionId;
  const bidi = new WebSocket(browser.capabilities.webSocketUrl);
  t.after(() => bidi.close());
  await once(bidi, 'open');
  let command = 0;
  async function send(method, params = {}) {
    const id = ++command;
    const result = once(bidi, 'message');
    bidi.send(JSON.stringify({ id, method, params }));
    const [event] = await result;
    const reply = JSON.parse(event.data);
    assert.equal(reply.id, id);
    assert.equal(reply.type, 'success', reply.message);
    return reply.result;
  }
  const { contexts: [{ context }] } = await send('browsingContext.getTree');
  const viewport = (width, height) => send('browsingContext.setViewport', { context, viewport: { width, height } });
  const elKey = 'element-6066-11e4-a52e-4f735466cecf';
  const execute = (script, ...args) => wd('POST', '/execute/sync', { script, args });
  const all = ([using, value]) => wd('POST', '/elements', { using, value });
  const find = async (selector) => {
    try { return await until(async () => (await all(selector))[0]?.[elKey], selector.join(': ')); }
    catch (err) {
      const buttons = await execute('return Array.from(document.querySelectorAll("button")).filter(b => b.getClientRects().length).slice(0, 40).map(b => b.textContent.trim())');
      throw new Error(`${err.message}; visible buttons: ${buttons.join(' | ')}`, { cause: err });
    }
  };
  const click = async (selector) => wd('POST', `/element/${await find(selector)}/click`, {});
  const type = async (selector, text) => wd('POST', `/element/${await find(selector)}/value`, { text });
  const hasText = (selector, phrase) => until(() => execute('return document.querySelector(arguments[0])?.innerText.toLowerCase().includes(arguments[1].toLowerCase())', selector, phrase), phrase);
  const clickText = (text, inside) => click(button(text, inside));
  const clickReady = async (text, inside = '') => {
    const selector = button(text, inside);
    await until(async () => {
      const id = (await all(selector))[0]?.[elKey];
      return id && await wd('GET', `/element/${id}/enabled`);
    }, `${text} enabled`);
    await click(selector);
  };
  const rows = '//aside[@aria-labelledby="circe-operations"]/ol/li';
  const researchReminder = async () => {
    const research = button('⭐', '//div[div[contains(., "El Empíreo está callado")]]');
    if ((await all(research)).length) await click(research);
  };
  const operations = async () => {
    await researchReminder();
    await clickText('Operaciones de Circe');
  };
  const closeBrief = () => click(css(`${brief} button[aria-label="Cerrar el parte"]`));
  const saved = () => doc.crusade;
  const items = () => saved().operacionesCirce?.items;
  const continueCrusade = () => clickReady('Continuar Cruzada');
  const commandTable = async () => {
    await find(button('Mesa de mando'));
    if ((await all(button('¡Por la Anarquía!'))).length) await clickText('¡Por la Anarquía!');
    if (!await wd('GET', `/element/${await find(button('Mesa de mando'))}/enabled`)) {
      await clickText('Circe, tu hija y lugarteniente');
      await clickText('Salir ✕');
    }
    await clickText('Mesa de mando');
    if ((await all(button('A tus órdenes'))).length) await clickText('A tus órdenes');
  };
  const nextDay = async () => {
    const before = saved().turn;
    if ((await all(button('¡Por la Anarquía!'))).length) await clickText('¡Por la Anarquía!');
    await researchReminder();
    await click(css('[data-tour="fin"]'));
    await until(() => saved().turn === before + 1, 'turn saved');
    await commandTable();
  };

  await viewport(1366, 900);
  await wd('POST', '/url', { url: origin });
  await execute("localStorage.setItem('aw-lang', 'es')");
  await wd('POST', '/refresh', {});
  await continueCrusade();
  await find(button('Intercom'));
  if (!(await all(button('Ir a la audiencia'))).length) await clickText('Intercom');
  await clickText('Ir a la audiencia');
  await hasText(audience, 'Narrando…');
  assert.equal((await all(css(`${audience} textarea`))).length, 0);
  await find(css(`${audience} textarea`));
  await sleep(350);
  await hasText(audience, 'Página 1');
  await clickText('Guardar silencio');
  await clickText('Leer sin voz');
  await clickText('Guardar silencio');
  const promiseButton = button('Prometo lanzar una sonda a');
  const promiseText = await wd('GET', `/element/${await find(promiseButton)}/text`);
  const [, destination] = promiseText.match(/^Prometo lanzar una sonda a (.+) en dos jornadas$/);
  probe = `lanza una sonda a ${destination}`;
  await click(promiseButton);
  await until(() => saved().intercom?.promise, 'promise saved');
  assert.equal(saved().intercom.promise.launched, undefined);
  await clickText('Intercom');
  await clickText('Ir a la audiencia');
  await clickText('Leer sin voz');
  await type(css(`${audience} textarea`), `${probe}. ${ship}.`);
  await clickText('Responder');
  await hasText(audience, 'Página 2');
  await type(css(`${audience} textarea`), `${treaty}. ${supplies}. Todavía no decido la escolta.`);
  await clickText('Responder y despedirme');
  await clickText('Cerrar la audiencia');
  await clickText('Preparar órdenes del mapa con lo hablado');
  await hasText(brief, 'Directorio de salas');
  const cogLauncherVisible = () => execute('return !!document.querySelector(\'[data-tour="cogitadora"]\')?.getClientRects().length');
  assert.equal(await cogLauncherVisible(), false, 'the floating launcher does not cover the directory');
  await until(() => items()?.length === 5, 'draft saved');
  assert.ok(JSON.stringify(api.sources[0]).includes(ship) && JSON.stringify(api.sources[0]).includes(treaty));
  assert.ok(api.voices.some(({ lang }) => lang === 'es'));
  assert.ok(api.images.some(({ caras, estancia }) => estancia === 'cuartel' && caras.join(',') === 'circe,rey'));
  assert.ok(api.images.some(({ estancia }) => estancia === 'aposentos'));
  assert.equal(saved().probes.length, 0);
  assert.equal(saved().eco.orders[homeId].ceramita, 300);
  assert.equal(api.treaty, 0);
  assert.equal((await all(button('Confirmar', rows))).length, 0);
  assert.equal((await all(css(`[data-operation-target="${saved().intercom.promise.destination}"]`))).length, 1);
  await hasText(brief, 'La escolta queda por decidir.');
  await hasText(brief, 'Cola: 3 t');
  const snapshot = async (label) => {
    if (!process.env.CIRCE_SCREENSHOTS) return;
    const data = await wd('GET', '/screenshot');
    await writeFile(resolve(process.env.CIRCE_SCREENSHOTS, `circe-${label}.png`), Buffer.from(data, 'base64'));
  };
  await snapshot('directorio');
  await clickText('Ir a: Gabinete');
  await hasText(brief, 'Gabinete de la Cogitadora');
  await clickText('Confirmar', rows);
  await hasText(brief, 'Cumplido: lanzamiento en la jornada 1.');
  await hasText(brief, 'resultados');
  await until(() => items()?.[0].tracking && saved().probes.length === 1, 'probe and receipt saved');

  // Reopen the directory from a real room, not by mutating the fixture.
  await clickText(`Centrar: ${destination}`, rows);
  await hasText(brief, 'Directorio de salas');
  await clickText('Ir a: Sala de Asambleas', rows);
  await hasText(brief, 'Se quita la demanda de los convoyes');
  await clickText('Confirmar', rows);
  await hasText(brief, 'Pedido de suministros anulado.');
  await until(() => items()[3].done && !saved().eco.orders[homeId], 'supply cancellation and receipt saved');
  await clickText('Centrar: Roca Negra', rows);
  await clickText('Ir a: Sala de Embajadas', rows);
  await clickText('Confirmar', rows);
  await hasText(brief, 'Orden en curso…');
  await until(() => releaseTreaty, 'treaty request in flight');
  assert.equal(await wd('GET', `/element/${await find(button('Confirmar', rows))}/enabled`), false);
  assert.equal(items()[2].done, undefined);
  releaseTreaty();
  await hasText(brief, 'Aceptamos abrir el comercio.');
  await until(() => items()[2].done, 'embassy receipt saved');
  assert.equal(api.treaty, 1);

  await closeBrief();
  const closeComms = ['xpath', '//button[normalize-space(.)="✕" and contains(@class,"ml-auto") and contains(@class,"text-slate-400")]'];
  await click(closeComms);
  await commandTable();
  await nextDay();
  await operations();
  await hasText(brief, 'Pendiente de volver a revisar');
  await clickText('Revisar de nuevo', `${rows}[2]`);
  await until(() => items()[1].p.turn === saved().turn, 'fresh review saved');
  assert.equal(items()[0].p.turn, 1);
  assert.equal(items()[1].tracking, undefined);

  await viewport(360, 640);
  const paper = () => execute(`
    const el = document.querySelector(arguments[0]), rect = el.getBoundingClientRect();
    const s = getComputedStyle(el), seal = el.querySelector('svg[aria-hidden="true"]'), list = el.querySelector('ol');
    return { x: rect.x, right: rect.right, bottom: rect.bottom, width: innerWidth, height: innerHeight,
      background: s.backgroundImage, font: s.fontFamily, stamp: seal.textContent, opacity: getComputedStyle(seal).opacity,
      pointerEvents: getComputedStyle(seal).pointerEvents, listHeight: list.clientHeight };
  `, brief);
  const verifyPaper = async () => {
    const layout = await paper();
    assert.equal(layout.width, 360);
    assert.ok(layout.x >= 0 && layout.right <= layout.width && layout.bottom <= layout.height, JSON.stringify(layout));
    assert.ok(layout.listHeight >= 100, JSON.stringify(layout));
    assert.match(layout.background, /partes-papel-quemado\.webp/);
    assert.match(layout.font, /Courier New/);
    assert.match(layout.stamp, /NI DIOS NI AMO/);
    assert.equal(layout.pointerEvents, 'none');
    assert.ok(Number(layout.opacity) > 0 && Number(layout.opacity) < 0.25);
  };
  await verifyPaper();
  await clickText('Ir a: Cuartel de la Legión', rows);
  await verifyPaper();
  await clickReady('Confirmar', rows);
  await hasText(brief, 'Puesto 2');
  await until(() => items()[1].tracking, 'yard order saved');
  await snapshot('cuartel-movil');

  await viewport(1366, 900);
  await closeBrief();
  await clickText('Salir ✕');
  await commandTable();
  const completionDay = await until(async () => {
    if (saved().turn >= 16) throw new Error('Probe and ship did not finish in the expected window');
    await nextDay();
    await operations();
    const text = await execute('return document.querySelector(arguments[0]).innerText', brief);
    const complete = text.match(/Cumplido en la jornada \d+/g);
    await closeBrief();
    assert.equal(await cogLauncherVisible(), true);
    return complete?.length === 2 && complete;
  }, 'both native milestones complete', 60000);

  await execute("localStorage.removeItem('aw-cruzada')");
  await wd('POST', '/refresh', {});
  await continueCrusade();
  await commandTable();
  await operations();
  for (const [i, done] of completionDay.entries()) await hasText(`${brief} ol > li:nth-child(${i + 1})`, done);
  await hasText(brief, 'Aceptamos abrir el comercio.');

  doc = battleDoc;
  await viewport(1366, 900);
  const key = `aw-partida-v3:${checkpoint.cfg.crusadeSlot}:${checkpoint.cfg.crusade}`;
  await execute("localStorage.setItem(arguments[0], JSON.stringify(arguments[1])); localStorage.setItem('aw-partida-v3', JSON.stringify(arguments[2])); localStorage.removeItem('aw-cruzada');", key, checkpoint, skirmish);
  await wd('POST', '/refresh', {});
  await clickText('Tutorial del Cogitador');
  await clickText('Ver mi Ejército y Empezar');
  await clickText('Cambiar ejército');
  await clickText('← Volver');
  assert.deepEqual(await execute("return JSON.parse(localStorage.getItem('aw-partida-v3'))"), skirmish);
  await continueCrusade();
  await commandTable();
  await researchReminder();
  await clickReady('volver a la batalla');
  await find(button('Menú'));
  const resumed = await execute('return JSON.parse(localStorage.getItem(arguments[0]))', key);
  assert.equal(resumed.seed, checkpoint.seed);
  assert.deepEqual(resumed.log, checkpoint.log);
  await wd('POST', '/refresh', {});
  await continueCrusade();
  await commandTable();
  await researchReminder();
  await clickReady('volver a la batalla');
  await find(button('Menú'));
  assert.deepEqual((await execute('return JSON.parse(localStorage.getItem(arguments[0]))', key)).log, checkpoint.log);
  await clickText('☰ Menú');
  await continueCrusade();
  await commandTable();
  await researchReminder();
  await clickText('abandonarla');
  await wd('POST', '/alert/accept', {});
  await until(() => !doc.crusade.pending, 'abandonment saved');
  assert.equal(await execute('return localStorage.getItem(arguments[0])', key), null);
  assert.deepEqual(await execute("return JSON.parse(localStorage.getItem('aw-partida-v3'))"), skirmish);
});
