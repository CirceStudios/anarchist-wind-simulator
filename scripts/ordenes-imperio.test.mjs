import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, server: { middlewareMode: true, ws: false }, appType: 'custom' });
after(() => server.close());

const load = (name) => server.ssrLoadModule(`/src/play/galaxia/${name}.ts`);
const estado = await load('estado');
const flotas = await load('flotas');
const mega = await load('megaproyectos');
const { emp } = await load('empireo');
const { eco } = await load('economia');
const { pol } = await load('politica');
const { dip } = await load('diplomacia');
const { interpretarOrden, ejecutarOrden, ejecutarOrdenEnSala } = await load('ordenesChat');
const { beginBriefExecution, circeDossier, operationRoom, operationSystems, publishCirceDossier } = await load('operacionesCirce');

const offline = (t) => t.mock.method(globalThis, 'fetch', async () => Response.json({ ok: true }));

function fixture() {
  const g = estado.startGalaxy(42), gal = estado.galaxy(g);
  const home = gal.byId[gal.home];
  const lane = gal.adj[home.id][0];
  const neighbour = gal.byId[lane.a === home.id ? lane.b : lane.a];
  if (!g.explored.includes(neighbour.id)) g.explored.push(neighbour.id);
  return { g, home, neighbour };
}

function review(g, text, room) {
  const r = interpretarOrden(g, text);
  assert.ok(r.proposal, r.message || text);
  const item = { kind: 'orden', t: text, p: r.proposal };
  assert.equal(operationRoom(item), room);
  return item;
}

test('megaprojects can wait for supplies and a builder; relays resolve travel on turn processing', async (t) => {
  offline(t);
  const { g, home, neighbour } = fixture();
  const text = `construye relé de transporte en ${neighbour.name}`;
  g.owner[neighbour.id] = 'anarquia';
  assert.match(interpretarOrden(g, text).message, /Research/);
  emp(g).techs.push('reles_transporte', 'proyecto_dyson_oscura', 'estabilizacion_tectonica');
  const relay = review(g, text, 'gabinete');
  assert.match(relay.p.description, /No construction ship in orbit/);
  assert.match(relay.p.description, /Currently missing/);
  assert.match(ejecutarOrden(g, relay.p), /decision room/);
  assert.equal(mega.mega(g).relays[neighbour.id], undefined);
  assert.match(await ejecutarOrdenEnSala(g, relay.p), /under construction/);
  mega.megaTurn(g);
  assert.equal(mega.mega(g).relays[neighbour.id].left, mega.RELAY_TURNS);
  const builder = flotas.fl(g).fleets.find((f) => f.ships.constructora);
  builder.at = neighbour.id;
  mega.megaTurn(g);
  assert.equal(mega.mega(g).relays[neighbour.id].left, mega.RELAY_TURNS);
  eco(g).stock[neighbour.id] = { ...mega.RELAY_COST };
  for (let i = 0; i < mega.RELAY_TURNS; i++) mega.megaTurn(g);
  assert.equal(mega.relayReady(g, neighbour.id), true);
  mega.mega(g).relays[home.id] = { left: 0 };
  g.res.materia = mega.JUMP_COST.materia;
  const f = flotas.fl(g).fleets.find((f) => f.ships.corbeta);
  const jump = review(g, `salta por rele con flota ${f.name} a ${neighbour.name}`, 'cuartel');
  assert.match(await ejecutarOrdenEnSala(g, jump.p), /has not arrived/);
  assert.equal(f.at, home.id);
  assert.equal(g.res.materia, 0);
  mega.megaTurn(g);
  assert.equal(f.at, neighbour.id);
  const dyson = review(g, `inicia esfera de dyson en ${home.name}`, 'gabinete');
  assert.match(dyson.p.description, /25 uninterrupted work turns/);
  assert.match(await ejecutarOrdenEnSala(g, dyson.p), /no stages completed/);
  const planet = home.bodies.find((b) => b.kind === 'planeta');
  const terra = review(g, `terraformar ${planet.name} en ${home.name} con tectonica`, 'gabinete');
  assert.match(await ejecutarOrdenEnSala(g, terra.p), /Terraforming started/);
  assert.equal(mega.mega(g).terra[`${home.id}:${planet.id}`].kind, 'tectonica');
});

test('Embassies opens allied trade without implying delivery or accepting the deal', async (t) => {
  offline(t);
  const { g, home, neighbour } = fixture();
  g.owner[neighbour.id] = 'tau';
  const rel = dip(g).rel.tau;
  const f = flotas.fl(g).fleets.find((f) => f.ships.carguero);
  const text = `asigna convoy aliado ${f.name} entre ${home.name} y ${neighbour.name}`;
  assert.match(interpretarOrden(g, text).message, /does not belong to an ally/);
  rel.treaty = 'comercio';
  rel.att = 0;
  const item = review(g, text, 'embajadas');
  assert.deepEqual(operationSystems(g, item), [home.id, neighbour.id]);
  assert.match(await ejecutarOrdenEnSala(g, item.p), /awaiting a trade deal/);
  assert.equal(f.convoy.deal.ok, false);
  const counter = review(g, `negocia convoy aliado ${f.name} con pedir`, 'embajadas');
  assert.match(await ejecutarOrdenEnSala(g, counter.p), /rejects the counteroffer/);
  assert.equal(f.convoy.deal.ok, false);
  const deal = review(g, `negotiate allied convoy ${f.name} with propose`, 'embajadas');
  assert.match(await ejecutarOrdenEnSala(g, deal.p), /approves the deal/);
  assert.equal(f.convoy.deal.ok, true);
  assert.equal(f.convoy.deal.trips, undefined);
});

test('diplomatic results wait for the real reply and do not claim acceptance if the treasury changes', async (t) => {
  let respond;
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url !== '/api/cogitador') return Response.json({ ok: true });
    return new Promise((resolve) => { respond = resolve; });
  });
  const { g } = fixture();
  const rel = dip(g).rel.tau;
  rel.contact = true;
  rel.att = 80;
  g.res.oro = 500;
  const item = review(g, 'propone intercambio a tau dando 400 oro por 200 diamantes', 'embajadas');
  publishCirceDossier(g, [item]);
  const original = circeDossier(g);
  const release = beginBriefExecution(g);
  assert.equal(beginBriefExecution(g), undefined);
  publishCirceDossier(g, [{ kind: 'fallo', t: '', msg: 'Another brief' }]);
  assert.equal(circeDossier(g), original);
  const execution = ejecutarOrdenEnSala(g, item.p);
  assert.equal(dip(g).calls.at(-1).state, 'pendiente');
  assert.equal(g.res.oro, 500);
  g.res.oro = 200;
  respond(Response.json({ content: JSON.stringify({ acepta: true, mensaje: 'Agreed.' }) }));
  assert.match(await execution, /agreement was not closed/);
  assert.equal(dip(g).calls.at(-1).state, 'expirada');
  assert.equal(g.res.oro, 200);
  release();
  const offer = review(g, 'ofrece tratado comercio a tau', 'embajadas');
  const result = ejecutarOrdenEnSala(g, offer.p);
  respond(Response.json({ content: JSON.stringify({ acepta: true, mensaje: 'Agreed.' }) }));
  assert.match(await result, /Trade with .*Agreed/);
  assert.equal(rel.treaty, 'comercio');
  rel.att = -100;
  const alliance = review(g, 'ofrece tratado alianza a tau', 'embajadas');
  const refusal = ejecutarOrdenEnSala(g, alliance.p);
  respond(Response.json({ content: JSON.stringify({ acepta: true, mensaje: 'I accept the alliance.' }) }));
  assert.match(await refusal, /rejects your proposal/);
  assert.equal(dip(g).calls.at(-1).state, 'rechazada');
  assert.equal(dip(g).calls.at(-1).msgs.at(-1).text, 'No.');
  assert.equal(rel.treaty, 'comercio');
});

test('Assembly reviews union payments and does not report a partially appeased rebellion as over', async (t) => {
  offline(t);
  const { g, home } = fixture();
  const p = pol(g);
  p.gov[home.id] = { name: 'Aria', agenda: 'pan', loyalty: 0, since: g.turn, rebel: g.turn };
  g.res.oro = 100000;
  const appease = review(g, `aplaca rebelión en ${home.name}`, 'asamblea');
  assert.match(await ejecutarOrdenEnSala(g, appease.p), /rebellion remains active/);
  assert.equal(p.gov[home.id].loyalty, 15);
  assert.match(await ejecutarOrdenEnSala(g, appease.p), /situation has changed/);
  p.synd = [{ id: 'test-demand', synd: 'Guild', kind: 'pago', text: 'Pay', pay: { oro: 500 }, reward: 100, until: g.turn }];
  const labor = eco(g).labor, gold = g.res.oro;
  const payment = review(g, 'paga exigencia test-demand', 'asamblea');
  assert.match(await ejecutarOrdenEnSala(g, payment.p), /Reward received/);
  assert.equal(eco(g).labor, labor + 100);
  assert.equal(g.res.oro, gold - 500);
  assert.equal(p.synd.length, 0);
  eco(g).labor = 100000;
  const edict = review(g, 'celebra pacto cimientos', 'asamblea');
  assert.match(await ejecutarOrdenEnSala(g, edict.p), /Foundations of Blood/);
  assert.match(interpretarOrden(g, 'celebra pacto cimientos').message, /12 turns left/);
});
