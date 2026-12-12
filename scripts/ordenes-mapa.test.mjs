import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, server: { middlewareMode: true, ws: false }, appType: 'custom' });
after(() => server.close());

const load = (name) => server.ssrLoadModule(`/src/play/galaxia/${name}.ts`);
const estado = await load('estado');
const flotas = await load('flotas');
const tech = await load('tecnologia');
const { emp } = await load('empireo');
const { eco } = await load('economia');
const { gateWait } = await load('puerta');
const { interpretarOrden, ejecutarOrden, traducirLote } = await load('ordenesChat');
const { operationRoom, operationSystems, publishCirceDossier, circeDossier } = await load('operacionesCirce');

function fixture() {
  const g = estado.startGalaxy(42);
  const gal = estado.galaxy(g);
  const home = gal.byId[gal.home];
  const adjacent = gal.adj[home.id].map((lane) => gal.byId[lane.a === home.id ? lane.b : lane.a]);
  return { g, gal, home, adjacent };
}

function proposal(g, text, room) {
  const result = interpretarOrden(g, text);
  assert.ok(result.proposal, result.message || text);
  const item = { kind: 'orden', t: text, p: result.proposal };
  assert.equal(operationRoom(item), room);
  return item;
}

test('policies use Assembly, enforce research, take effect after the assembly delay and can be repealed', (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ ok: true }));
  const { g, home } = fixture();
  const policy = 'autogestion_distrito';
  const text = `aprueba política ${policy} en ${home.name}`;
  assert.match(interpretarOrden(g, text).message, /not unlocked/);
  emp(g).techs.push('asamblea_barrio');
  const item = proposal(g, text, 'asamblea');
  assert.deepEqual(operationSystems(g, item), [home.id]);
  assert.match(item.p.description, new RegExp(`start of day ${g.turn + tech.POLICY_DELAY}`));
  publishCirceDossier(g, [item]);
  assert.equal(tech.policiesAt(g, home.id).length, 0);
  assert.match(ejecutarOrden(g, circeDossier(g).items[0].p), /In assembly/);
  const slot = tech.policiesAt(g, home.id)[0];
  g.turn += tech.POLICY_DELAY - 1;
  assert.equal(tech.policyActive(g, slot), false);
  g.turn++;
  assert.equal(tech.policyActive(g, slot), true);
  const repeal = proposal(g, `repeal policy ${policy} at ${home.name}`, 'asamblea');
  assert.equal(ejecutarOrden(g, repeal.p), 'Policy repealed.');
  assert.equal(tech.policiesAt(g, home.id).length, 0);
});

test('a circular convoy rechecks research, escort, and the reviewed stops without moving or delivering on confirmation', (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ ok: true }));
  const { g, gal, home, adjacent: [b, c] } = fixture();
  for (const { id } of [b, c]) {
    g.owner[id] = 'anarquia';
    if (!g.explored.includes(id)) g.explored.push(id);
  }
  const f = flotas.fl(g).fleets.find((fleet) => fleet.ships.carguero);
  assert.equal(flotas.setConvoy(f.id, home.id, b.id), null);
  const text = `Añade parada ${c.name} al convoy ${f.name}.`;
  assert.equal(interpretarOrden(g, text).proposal, undefined);
  emp(g).techs.push('bodegas_reforzadas');
  const item = proposal(g, text, 'cuartel');
  assert.deepEqual(operationSystems(g, item), [home.id, b.id, c.id]);
  assert.match(item.p.description, /Travel per leg: \d+ \/ \d+ \/ \d+/);
  const course = [...f.path];
  const blocked = gal.adj[c.id].map((l) => [l, l.danger]);
  for (const [lane] of blocked) lane.danger = 99;
  assert.match(ejecutarOrden(g, item.p), /escort strength/);
  assert.equal(f.convoy.c, undefined);
  for (const [lane, danger] of blocked) lane.danger = danger;
  f.convoy.a = b.id;
  f.convoy.b = home.id;
  assert.match(ejecutarOrden(g, item.p), /situation has changed/);
  assert.deepEqual(operationSystems(g, item), [home.id, b.id, c.id]);
  f.convoy.a = home.id;
  f.convoy.b = b.id;
  assert.match(ejecutarOrden(g, item.p), /No delivery has been made yet/);
  assert.equal(f.convoy.c, c.id);
  assert.deepEqual(f.path, course);
  f.at = b.id;
  f.path = [];
  const seen = [];
  const at0 = Object.getOwnPropertyDescriptor(f, 'at');
  let here = f.at;
  Object.defineProperty(f, 'at', { configurable: true, enumerable: true, get: () => here, set: (v) => { here = v; seen.push(v); } });
  flotas.fleetsTurn(g);
  Object.defineProperty(f, 'at', { ...at0, value: here });
  // a 2 saltos por turno el convoy puede pasar por c y seguir su vuelta en el mismo turno: lo que importa es que va a c tras b
  assert.ok(seen.includes(c.id) || f.path.at(-1) === c.id, `recorrido ${seen.join(' → ')}`);
});

test('fleet composition preserves exact quantities, detects stale reviews and runs native merge and split', (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ ok: true }));
  const { g } = fixture();
  const [a, b] = flotas.fl(g).fleets;
  a.ships.corbeta = 20;
  const merge = proposal(g, `une flota ${b.name} a ${a.name}`, 'cuartel');
  b.cargo.oro = 7;
  assert.match(ejecutarOrden(g, merge.p), /situation has changed/);
  const reviewed = proposal(g, `merge fleet ${b.name} into ${a.name}`, 'cuartel');
  assert.equal(ejecutarOrden(g, reviewed.p), 'Fleets merged.');
  assert.equal(flotas.fleetById(g, b.id), undefined);
  assert.equal(a.cargo.oro, 7);
  assert.equal(interpretarOrden(g, `separa 1,5 corbeta de flota ${a.name}`).proposal, undefined);
  assert.equal(interpretarOrden(g, `separa 2 carguero de flota ${a.name}`).proposal, undefined);
  const split = proposal(g, `separa 1 corbeta; 1 carguero de flota ${a.name}`, 'cuartel');
  assert.equal(ejecutarOrden(g, split.p), 'Fleet split.');
  assert.deepEqual(flotas.fl(g).fleets.at(-1).ships, { corbeta: 1, carguero: 1 });
  const mode = proposal(g, `pon rumbo rápido a flota ${a.name}`, 'cuartel');
  assert.equal(ejecutarOrden(g, mode.p), 'Course mode updated.');
  assert.equal(a.mode, 'rapido');
});

test('refits spend the native cost; the Veil transfers and warp jumps share a cooldown', (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ ok: true }));
  const { g, home, adjacent: [dest] } = fixture();
  const [a, b] = flotas.fl(g).fleets;
  g.owner[dest.id] = 'anarquia';
  if (!g.explored.includes(dest.id)) g.explored.push(dest.id);
  for (const sys of [home, dest]) eco(g).inst[`${sys.id}:${sys.bodies[0].id}`] = [{ k: 'laboratorio', lvl: 1 }];
  for (const k of Object.keys(g.res)) g.res[k] = 10000000;
  const mod = proposal(g, `instala módulo reactor en flota ${a.name}`, 'cuartel');
  const cost = flotas.modCost(a, 'reactor');
  const before = { ...g.res };
  assert.equal(ejecutarOrden(g, mod.p), 'Module installed.');
  for (const [k, amount] of Object.entries(cost)) assert.equal(g.res[k], before[k] - amount);
  assert.equal(a.mods.reactor, 1);
  emp(g).techs.push('velo_del_rey', 'puerta_disforme');
  assert.equal(ejecutarOrden(g, proposal(g, `activa velo de flota ${b.name}`, 'cuartel').p), 'Veil enabled.');
  const veil = proposal(g, `activa velo de flota ${a.name}`, 'cuartel');
  assert.ok(veil.p.description.includes(b.name));
  assert.equal(ejecutarOrden(g, veil.p), 'Veil enabled.');
  assert.ok(a.velo && !b.velo);
  const jump = proposal(g, `salta con flota ${a.name} por puerta disforme a ${dest.name}`, 'cuartel');
  assert.deepEqual(operationSystems(g, jump), [home.id, dest.id]);
  assert.equal(ejecutarOrden(g, jump.p), 'Jump completed.');
  assert.equal(a.at, dest.id);
  assert.equal(gateWait(g), 5);
  assert.match(interpretarOrden(g, `salta con flota ${b.name} por puerta disforme a ${dest.name}`).message, /recharging/);
});

test('Circe receives the new command forms and campaign context when interpreting an audience', async (t) => {
  let request;
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    if (url !== '/api/cogitador') return Response.json({ ok: true });
    request = JSON.parse(opts.body);
    return Response.json({ content: JSON.stringify({ ordenes: [`aprueba politica autogestion_distrito en ${home.name}`], pendientes: [] }) });
  });
  const { g, home } = fixture();
  emp(g).techs.push('asamblea_barrio');
  const reply = [{ who: 'rey', text: `Apruebo la autogestión en ${home.name}.` }];
  const batch = await traducirLote(g, reply);
  assert.match(request.system, /anade parada .* al convoy/);
  const context = JSON.parse(request.user);
  assert.deepEqual(context.conversacion, [{ quien: 'rey', texto: reply[0].text }]);
  assert.ok(context.datos.politicas_desbloqueadas.some((policy) => policy.clave === 'autogestion_distrito'));
  proposal(g, batch.orders[0], 'asamblea');
  assert.equal(tech.policiesAt(g, home.id).length, 0);
});
