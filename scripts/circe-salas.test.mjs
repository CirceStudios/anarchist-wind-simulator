import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, server: { middlewareMode: true, ws: false }, appType: 'custom' });
after(() => server.close());

const load = (name) => server.ssrLoadModule(`/src/play/${name}.ts`);
const estado = await load('galaxia/estado');
const flotas = await load('galaxia/flotas');
const eco = await load('galaxia/economia');
const { dip, propose, RIVALS } = await load('galaxia/diplomacia');
const { pol } = await load('galaxia/politica');
const { hablarAsamblea } = await load('galaxia/cuento');
const { interpretarOrden, ejecutarOrden, ejecutarOrdenEnSala, traducirLote, soloEnSala } = await load('galaxia/ordenesChat');
const { recordCirceAudience, resetCirceAudience, circeOrderDialogue } = await load('consejo');

function fixture(t, reply = {}) {
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    requests.push(JSON.parse(init.body));
    return Response.json({ content: JSON.stringify(typeof reply === 'function' ? reply(requests.at(-1)) : reply) });
  });
  const g = estado.startGalaxy(42), gal = estado.galaxy(g), home = gal.byId[gal.home];
  for (const k of estado.GRES) g.res[k] = 1000000;
  eco.eco(g).labor = 100000;
  const lane = gal.adj[home.id][0];
  const neighbour = gal.byId[lane.a === home.id ? lane.b : lane.a];
  if (!g.explored.includes(neighbour.id)) g.explored.push(neighbour.id);
  return { g, home, neighbour, requests };
}

test('a condition from the King never becomes an unconditional order, directly or through the translator', async (t) => {
  const { g, neighbour, requests } = fixture(t, { ordenes: [], pendientes: [] });
  const plain = interpretarOrden(g, `lanza una sonda a ${neighbour.name}`);
  assert.ok(plain.proposal);
  const conditional = interpretarOrden(g, `lanza una sonda a ${neighbour.name} solo si la Asamblea lo aprueba`);
  assert.equal(conditional.proposal, undefined);
  assert.ok(conditional.message);

  const mixed = await traducirLote(g, `Lanza una sonda a ${neighbour.name} solo si la Asamblea lo aprueba. Para el plan.`);
  assert.equal(JSON.parse(requests.at(-1).user).lo_que_pide_el_jugador, 'Para el plan.');
  assert.equal(mixed.blocked.length, 1);
  const calls = requests.length;
  const only = await traducirLote(g, [{ who: 'rey', text: `Manda la sonda a ${neighbour.name} siempre que ella lo apruebe` }, { who: 'circe', text: 'Entendido.' }]);
  assert.equal(requests.length, calls, 'nothing unconditional remains, so the translator is not asked');
  assert.deepEqual(only.orders, []);
  assert.equal(only.blocked.length, 1);
});

test('probes, intelligence and diplomatic replies are confirmed only from their own room', async (t) => {
  const { g, neighbour } = fixture(t);
  const { proposal } = interpretarOrden(g, `lanza una sonda a ${neighbour.name}`);
  assert.ok(soloEnSala(proposal.order));
  const before = JSON.stringify([g.res, g.probes]);
  ejecutarOrden(g, proposal);
  assert.equal(JSON.stringify([g.res, g.probes]), before, 'the Throne path changes nothing');
  assert.ok(soloEnSala({ kind: 'respuesta_diplomatica' }) && soloEnSala({ kind: 'inteligencia' }));
  await ejecutarOrdenEnSala(g, proposal);
  assert.equal(g.probes.length, 1);
});

test('a late Assembly answer cannot change another day, campaign or second speech', async (t) => {
  const { g } = fixture(t, { texto: 'La sala responde.', respeto: 4 });
  const respect = pol(g).respect;
  assert.equal((await hablarAsamblea(g, 'Compañeros')).delta, 4);
  assert.equal(pol(g).respect, respect + 4);
  assert.equal((await hablarAsamblea(g, 'Otra vez')).delta, 0, 'only the first speech of the day moves Respect');

  const day = g.turn;
  t.mock.method(globalThis, 'fetch', async () => {
    g.turn++;
    return Response.json({ content: JSON.stringify({ texto: 'Tarde.', respeto: 4 }) });
  });
  const late = await hablarAsamblea(g, 'Mañana');
  assert.equal(late.delta, 0);
  assert.equal(pol(g).respect, respect + 4);
  assert.equal(g.turn, day + 1);

  const other = estado.startGalaxy(43);
  t.mock.method(globalThis, 'fetch', async () => {
    estado.startGalaxy(44);
    return Response.json({ content: JSON.stringify({ texto: 'Otra partida.', respeto: 4 }) });
  });
  const before = pol(other).respect;
  await hablarAsamblea(other, 'Hola');
  assert.equal(pol(other).respect, before);
});

test('an interrupted proposal resumes once and a changed proposal expressly replaces it', async (t) => {
  const { g } = fixture(t, { acepta: false, mensaje: 'No.' });
  const fac = RIVALS[0];
  dip(g).rel[fac].contact = true;
  const orphan = { id: 'm1-orphan', fac, turn: g.turn, mine: true, p: { kind: 'intercambio', give: {}, take: {} }, msgs: [{ who: 'tu', text: 'Propongo', turn: g.turn }], state: 'pendiente', replies: 0 };
  dip(g).calls.push(orphan);
  const result = await propose(fac, 'intercambio', {}, {}, '');
  assert.equal(dip(g).calls.filter((c) => c.mine && c.fac === fac).length, 1, 'no duplicate call');
  assert.equal(orphan.state, 'rechazada');
  assert.ok(result.text);

  const stale = { ...orphan, id: 'm2-orphan', state: 'pendiente', msgs: [{ who: 'tu', text: 'Propongo', turn: g.turn }] };
  dip(g).calls.push(stale);
  await propose(fac, 'intercambio', { oro: 1 }, {}, '');
  assert.equal(stale.state, 'expirada');
});

test('the forecast discounts movement already spent today', (t) => {
  const { g } = fixture(t);
  const f = flotas.fl(g).fleets[0];
  const gal = estado.galaxy(g);
  const lane = gal.adj[f.at][0];
  const path = [lane.a === f.at ? lane.b : lane.a];
  const fresh = flotas.etaFrom(g, f, path);
  f.mv = { t: g.turn, b: 0 };
  assert.equal(flotas.etaFrom(g, f, path), flotas.etaTurns(g, f, path, 0));
  assert.ok(flotas.etaFrom(g, f, path) >= fresh);
});

test('a repeated audience starts a fresh attempt and cannot inherit an earlier answer', (t) => {
  const { g } = fixture(t);
  recordCirceAudience(g, 'aud-1', [{ who: 'circe', text: '¿Qué hacemos?' }, { who: 'rey', text: 'Lanza una sonda' }]);
  assert.equal(circeOrderDialogue(g, 'aud-1').length, 2);
  resetCirceAudience(g, 'aud-1');
  assert.deepEqual(circeOrderDialogue(g, 'aud-1'), []);
});
