import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, server: { middlewareMode: true, ws: false }, appType: 'custom' });
after(() => server.close());

const load = (name) => server.ssrLoadModule(`/src/play/galaxia/${name}.ts`);
const estado = await load('estado');
const flotas = await load('flotas');
const eco = await load('economia');
const emp = await load('empireo');
const tech = await load('tecnologia');
const lg = await load('logistica');
const colonos = await load('colonos');
const intel = await load('espionaje');
const { mega } = await load('megaproyectos');
const { promiseProbe, promisedProbe } = await load('intercom');
const { interpretarOrden, ejecutarOrden, ejecutarOrdenEnSala } = await load('ordenesChat');
const { captureOperation, operationProgress } = await load('seguimientoCirce');
const { circeDossier, operationRoom, publishCirceDossier, recheckBriefOrder, reviewableOperation } = await load('operacionesCirce');

function fixture(t) {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ ok: true }));
  const g = estado.startGalaxy(42), gal = estado.galaxy(g), home = gal.byId[gal.home];
  for (const k of estado.GRES) g.res[k] = 1000000;
  eco.eco(g).labor = 100000;
  const lane = gal.adj[home.id][0];
  const neighbour = gal.byId[lane.a === home.id ? lane.b : lane.a];
  if (!g.explored.includes(neighbour.id)) g.explored.push(neighbour.id);
  return { g, home, neighbour };
}

async function confirm(g, t) {
  const { proposal: p, message } = interpretarOrden(g, t);
  assert.ok(p, message ?? t);
  const item = { kind: 'orden', t, p };
  const capture = captureOperation(g, item);
  const done = await ejecutarOrdenEnSala(g, p);
  const tracking = capture();
  assert.ok(tracking, done);
  return { ...item, done, tracking };
}

test('a ship stays tied to its own job through reordering, a later brief, and a save round-trip', async (t) => {
  const { g, home } = fixture(t);
  const yard = flotas.fl(g).yards[home.id];
  yard.queue = [{ cls: 'carguero', left: 3 }];
  const item = await confirm(g, `encarga nave carguero en ${home.name}`);
  publishCirceDossier(g, [item]);
  assert.match(operationProgress(g, item.tracking), /Position 2 · waiting 3 turns/);
  flotas.moveYard(home.id, 1, -1);
  assert.match(operationProgress(g, item.tracking), /Position 1 · on the slipway/);
  const { finish } = flotas.yardSchedule(g, home.id).jobs[0];
  for (let i = 0; i < finish; i++) {
    flotas.fleetsTurn(g);
    g.turn++;
  }
  assert.ok(yard.queue.length, 'the other freighter remains queued');
  publishCirceDossier(g, [{ kind: 'fallo', t: '', msg: 'New brief' }]);
  const copied = JSON.parse(JSON.stringify(g));
  assert.match(operationProgress(copied, circeDossier(copied).history[0].tracking), new RegExp(`Completed on day ${g.turn - 1}`));
});

test('an unfunded build has no date, then shares the real construction scheduler and cannot finish after cancellation', async (t) => {
  const { g, home } = fixture(t);
  const body = home.bodies.find((b) => eco.hasColony(g, home.id) && eco.instOf(g, home.id, b.id).some((i) => i.k === 'colonia'));
  const kind = Object.keys(eco.INST).find((k) => !eco.buildBlock(g, home.id, body, k, undefined, true));
  assert.ok(kind);
  const costs = eco.levelCost(eco.INST[kind], 1);
  for (const k of Object.keys(costs)) g.res[k] = 0;
  const t1 = `construye ${eco.INST[kind].name} en ${body.name}`;
  const item = await confirm(g, t1);
  const work = eco.queueOf(g)[0];
  assert.match(operationProgress(g, item.tracking), /Awaiting supplies.*No date/);
  for (const k of Object.keys(costs)) g.res[k] = costs[k];
  eco.fundJobs(g, []);
  const { finish } = eco.jobTiming(g, work);
  assert.match(operationProgress(g, item.tracking), new RegExp(`start of day ${g.turn + finish}`));
  eco.cancelJob(work.id);
  assert.match(operationProgress(g, item.tracking), /no completion was recorded/);
  const next = await confirm(g, t1);
  const replacement = eco.queueOf(g)[0];
  eco.finishJobs(g, [replacement], []);
  assert.match(operationProgress(g, next.tracking), /Completed on day/);
  assert.match(operationProgress(g, item.tracking), /no completion was recorded/);
});

test('research shows the real predecessor and becomes complete only when the technology is earned', async (t) => {
  const { g } = fixture(t);
  const candidates = tech.allTechs(g).filter((d) => !emp.researchBlock(g, d.id));
  const [first, second] = candidates;
  const ongoing = await confirm(g, `investiga ${first.name}`);
  const queued = await confirm(g, `encola ${second.name}`);
  assert.ok(operationProgress(g, queued.tracking).includes(first.name));
  assert.match(operationProgress(g, ongoing.tracking), /Researching:/);
  emp.emp(g).prog = emp.techCost(first, g);
  emp.emp(g).since = g.turn - first.coste.turnos;
  emp.empireoTurn(g);
  assert.match(operationProgress(g, ongoing.tracking), /Completed on day/);
  assert.match(operationProgress(g, queued.tracking), /Researching:/);
});

test('probe launch keeps the Lady’s promise, but the survey is only complete after scanning', async (t) => {
  const { g, neighbour } = fixture(t);
  promiseProbe(g, neighbour.id);
  const item = await confirm(g, `lanza una sonda a ${neighbour.name}`);
  assert.equal(promisedProbe(g).launched, g.turn);
  assert.match(operationProgress(g, item.tracking), /results estimated/);
  g.turn = g.probes[0].arrive + estado.probeScanTurns() - 1;
  lg.logisticsTurn(g);
  assert.match(operationProgress(g, item.tracking), /Completed on day/);
});

test('a convoy reaching a stop with empty holds does not fulfill the delivery', async (t) => {
  const { g, home, neighbour } = fixture(t);
  g.owner[neighbour.id] = 'anarquia';
  const f = flotas.fl(g).fleets.find((f) => f.ships.carguero);
  const item = await confirm(g, `asigna convoy flota ${f.name} entre ${home.name} y ${neighbour.name}`);
  f.at = neighbour.id;
  f.path = [];
  f.cargo = {};
  flotas.fleetsTurn(g);
  assert.match(operationProgress(g, item.tracking), /No confirmed delivery yet/);
  f.at = neighbour.id;
  f.prog = 0;
  f.path = [];
  f.cargo = { oro: 30 };
  flotas.fleetsTurn(g);
  assert.ok(operationProgress(g, item.tracking).includes(`First actual delivery at ${neighbour.name}`));
});

test('a colony order follows its own ship from the queue to actual settlement on the chosen world', async (t) => {
  const { g, home, neighbour } = fixture(t);
  g.owner[neighbour.id] = 'libre';
  g.garrison[neighbour.id] = 0;
  const body = neighbour.bodies.find((b) => b.kind === 'planeta');
  mega(g).body[`${neighbour.id}:${body.id}`] = { habit: 100 - body.habit };
  eco.surveyedList(g).push(neighbour.id);
  const yard = flotas.fl(g).yards[home.id];
  yard.queue.push({ cls: 'carguero', left: 3 });
  const other = flotas.newFleet(g, neighbour.id, { colonia: 1 });
  const item = await confirm(g, `coloniza ${body.name} en ${neighbour.name}`);
  assert.equal(operationRoom(item), 'asamblea');
  assert.match(operationProgress(g, item.tracking), /Colony ship at position 2/);
  yard.queue[1].left = 0;
  flotas.launchReady(g, home.id, []);
  const fleet = flotas.fl(g).fleets.find((f) => f.colon?.operation === item.tracking.id);
  assert.ok(fleet);
  assert.match(operationProgress(g, item.tracking), /Settlers in transit/);
  fleet.at = neighbour.id;
  fleet.path = [];
  g.garrison[neighbour.id] = 1; // piratas en el sistema: la nave espera (fundar ya no cuesta recursos ni mano de obra)
  colonos.colonosTurn(g);
  assert.match(operationProgress(g, item.tracking), /arrived.*No founding date/);
  assert.equal(eco.hasColony(g, neighbour.id), false);
  g.garrison[neighbour.id] = 0;
  g.turn++;
  colonos.colonosTurn(g);
  assert.equal(eco.instOf(g, neighbour.id, body.id)[0].k, 'colonia');
  assert.equal(other.ships.colonia, 1, 'settlement consumes the ship whose mission was confirmed');
  assert.equal(fleet.ships.colonia, undefined);
  assert.match(operationProgress(JSON.parse(JSON.stringify(g)), item.tracking), /Completed on day 2/);
});

test('frontier progress pauses without a builder and closes only if the work actually finishes', async (t) => {
  const { g, home, neighbour } = fixture(t);
  g.owner[neighbour.id] = 'libre';
  g.garrison[neighbour.id] = 0;
  const builder = flotas.fl(g).fleets.find((f) => f.ships.constructora);
  builder.at = neighbour.id;
  const item = await confirm(g, `levanta atalaya en ${neighbour.name}`);
  const work = lg.lg(g).works[0];
  builder.at = home.id;
  lg.logisticsTurn(g);
  assert.equal(work.left, lg.WORK_TURNS);
  assert.match(operationProgress(g, item.tracking), /without a builder or a date/);
  builder.at = neighbour.id;
  lg.logisticsTurn(g);
  assert.match(operationProgress(g, item.tracking), new RegExp(`start of day ${g.turn + work.left}`));
  g.owner[neighbour.id] = 'tau';
  work.left = 1;
  lg.logisticsTurn(g);
  assert.equal(lg.lg(g).watch[neighbour.id], undefined);
  assert.match(operationProgress(g, item.tracking), /Aborted on day/);
  g.owner[neighbour.id] = 'libre';
  const retry = await confirm(g, `levanta atalaya en ${neighbour.name}`);
  for (let i = 0; i < lg.WORK_TURNS; i++, g.turn++) lg.logisticsTurn(g);
  assert.ok(lg.lg(g).watch[neighbour.id]);
  assert.match(operationProgress(g, retry.tracking), /Completed on day/);
});

test('an interrupted excavation never inherits completion from another attempt on the same site', async (t) => {
  const { g, home, neighbour } = fixture(t);
  lg.lg(g).found.push(neighbour.id);
  lg.lg(g).sites[neighbour.id] = { kind: 'ruinas' };
  const fleet = flotas.fl(g).fleets.find((f) => f.ships.cientifica);
  fleet.at = neighbour.id;
  const first = await confirm(g, `excava ruinas en ${neighbour.name}`);
  fleet.at = home.id;
  lg.logisticsTurn(g);
  assert.match(operationProgress(g, first.tracking), /Aborted on day/);
  assert.equal(lg.lg(g).sites[neighbour.id].done, undefined);
  fleet.at = neighbour.id;
  const second = await confirm(g, `excava ruinas en ${neighbour.name}`);
  for (let i = 0; i < lg.DIG_TURNS; i++, g.turn++) lg.logisticsTurn(g);
  assert.match(operationProgress(g, second.tracking), /Completed on day/);
  assert.match(operationProgress(g, first.tracking), /Aborted on day/);
});

test('intelligence distinguishes reaching a destination from resolving a mission against its reviewed target', async (t) => {
  const { g, home, neighbour } = fixture(t);
  g.owner[neighbour.id] = 'tau';
  const spy = { id: 'phase5', name: 'Sombra', at: home.id, path: [], xp: 0 };
  intel.esp(g).spies.push(spy);
  const trip = await confirm(g, `envia espia Sombra a ${neighbour.name}`);
  assert.equal(operationRoom(trip), 'inteligencia');
  assert.match(operationProgress(g, trip.tracking), /in transit/);
  while (spy.path.length) intel.espTurn(g);
  assert.match(operationProgress(g, trip.tracking), /Completed on day/);
  const mission = await confirm(g, 'asigna mision fondos a espia Sombra');
  assert.match(operationProgress(g, mission.tracking), /chance of success/);
  g.owner[neighbour.id] = 'orkos';
  const gold = g.res.oro;
  for (let i = 0; i < intel.MISSION.fondos.turns; i++, g.turn++) intel.espTurn(g);
  assert.equal(g.res.oro, gold);
  assert.match(operationProgress(g, mission.tracking), /Aborted on day/);
  const retry = await confirm(g, 'asigna mision fondos a espia Sombra');
  for (let i = 0; i < intel.MISSION.fondos.turns; i++, g.turn++) intel.espTurn(g);
  const success = g.res.oro > gold;
  const escaped = intel.esp(g).spies.includes(spy);
  assert.match(operationProgress(g, retry.tracking), success ? /Mission succeeded/ : escaped ? /Mission failed/ : /Agent captured/);
  assert.match(operationProgress(g, mission.tracking), /Aborted on day/);
});

test('only the Assembly cancels the exact reviewed supply request, leaving its works queued', async (t) => {
  const { g, home } = fixture(t);
  const body = home.bodies.find((b) => eco.instOf(g, home.id, b.id).some((i) => i.k === 'colonia'));
  const kind = Object.keys(eco.INST).find((k) => !eco.buildBlock(g, home.id, body, k, undefined, true));
  assert.ok(kind);
  assert.equal(eco.build(home.id, body.id, kind), null);
  const entry = eco.queueOf(g)[0];
  assert.equal(eco.requestBuild(home.id, body.id, kind), null);
  const command = `cancela pedido de suministros en ${home.name}`;
  const { proposal } = interpretarOrden(g, command);
  assert.ok(proposal);
  assert.equal(operationRoom({ kind: 'orden', p: proposal }), 'asamblea');
  assert.match(ejecutarOrden(g, proposal), /decision room/);
  const request = eco.ordersAt(g, home.id);
  const key = Object.keys(request)[0];
  request[key]++;
  assert.match(await ejecutarOrdenEnSala(g, proposal), /situation has changed/);
  const fresh = interpretarOrden(g, command).proposal;
  assert.match(await ejecutarOrdenEnSala(g, fresh), /Construction remains queued/);
  assert.deepEqual(eco.ordersAt(g, home.id), {});
  assert.equal(eco.queueOf(g)[0], entry);
});

test('re-review unlocks a blocked draft without commissioning anything or renewing other orders', (t) => {
  const { g, home } = fixture(t);
  const code = `construye rele de transporte en ${home.name}`;
  const stale = interpretarOrden(g, `encarga nave carguero en ${home.name}`).proposal;
  publishCirceDossier(g, [{ kind: 'fallo', t: code, msg: 'No technology' }, { kind: 'orden', t: '', p: stale }]);
  g.turn++;
  emp.emp(g).techs.push('reles_transporte');
  recheckBriefOrder(g, circeDossier(g), 0);
  const brief = circeDossier(g);
  assert.equal(reviewableOperation(g, brief, brief.items[0]), true);
  assert.equal(reviewableOperation(g, brief, brief.items[1]), false);
  assert.equal(g.mega?.relays[home.id], undefined);
});
