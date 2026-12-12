import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, server: { middlewareMode: true, ws: false }, appType: 'custom' });
after(() => server.close());

const load = (name) => server.ssrLoadModule(`/src/play/${name}.ts`);
const estado = await load('galaxia/estado');
const flotas = await load('galaxia/flotas');
const eco = await load('galaxia/economia');
const mega = await load('galaxia/megaproyectos');
const { dip, answer, RIVALS } = await load('galaxia/diplomacia');

function fixture() {
  const g = estado.startGalaxy(42), gal = estado.galaxy(g), home = gal.byId[gal.home];
  for (const k of estado.GRES) g.res[k] = 1000000;
  eco.eco(g).labor = 100000;
  const lane = gal.adj[home.id][0];
  const neighbour = gal.byId[lane.a === home.id ? lane.b : lane.a];
  return { g, gal, home, neighbour };
}

test('a queued upgrade follows its building when a colony is founded or lost, and is cancelled with a refund when its target goes', () => {
  const { g, home } = fixture();
  const body = home.bodies[0].id;
  const k = `${home.id}:${body}`;
  eco.eco(g).inst[k] = [{ k: 'mina', lvl: 1 }, { k: 'mina', lvl: 2 }];
  const queue = eco.queueOf(g);
  queue.length = 0;
  const job = { id: 'j1', sys: home.id, body, k: 'mina', lvl: 3, left: 5, total: 5, slot: 1 };
  queue.push(job);
  eco.foundInstall(g, home.id, body, { k: 'colonia', lvl: 1 });
  assert.equal(job.slot, 2);
  assert.equal(eco.eco(g).inst[k][job.slot].lvl, 2, 'still points at the same building');
  const notes = [];
  eco.removeInstall(g, home.id, body, eco.eco(g).inst[k][0], notes);
  assert.equal(job.slot, 1);
  assert.equal(eco.eco(g).inst[k][job.slot].lvl, 2);
  eco.removeInstall(g, home.id, body, eco.eco(g).inst[k][1], notes);
  assert.equal(eco.queueOf(g).length, 0, 'the orphaned upgrade is cancelled');
  assert.equal(notes.length, 1);
});

test('an old treaty offer cannot replace a later alliance or charge anything', () => {
  const { g } = fixture();
  const fac = RIVALS[0];
  dip(g).rel[fac].treaty = 'alianza';
  const call = { id: 'old', fac, turn: g.turn, mine: false, p: { kind: 'tregua', give: {}, take: { oro: 500 } }, msgs: [], state: 'pendiente', replies: 0 };
  dip(g).calls.push(call);
  const before = JSON.stringify(g.res);
  answer('old', true);
  assert.equal(dip(g).rel[fac].treaty, 'alianza');
  assert.equal(call.state, 'expirada');
  assert.equal(JSON.stringify(g.res), before);
});

test('a scheduled relay jump is charged once and refunded when it can no longer happen', () => {
  const { g, home, neighbour } = fixture();
  g.owner[neighbour.id] = 'anarquia';
  mega.mega(g).relays[home.id] = { left: 0 };
  mega.mega(g).relays[neighbour.id] = { left: 0 };
  const f = flotas.newFleet(g, home.id, { carguero: 1 }, 'Salto');
  const start = g.res.materia;
  assert.equal(mega.relayJump(f.id, neighbour.id), null);
  const charged = start - g.res.materia;
  assert.ok(charged > 0);
  assert.ok(mega.relayJump(f.id, neighbour.id), 'the duplicate is refused');
  assert.equal(start - g.res.materia, charged, 'no second charge');
  delete mega.mega(g).relays[neighbour.id];
  const notes = mega.megaTurn(g);
  assert.equal(g.res.materia, start, 'the blocked jump returns what was reserved');
  assert.ok(notes.some((n) => /cancel/i.test(n)));
});

test('a convoy keeps its cargo and settles no delivery at a stop that has been lost', () => {
  const { g, home, neighbour } = fixture();
  g.owner[neighbour.id] = 'anarquia';
  const f = flotas.newFleet(g, neighbour.id, { carguero: 1 }, 'Convoy');
  f.convoy = { a: neighbour.id, b: home.id };
  f.cargo = { ceramita: 40 };
  f.path = [];
  g.owner[neighbour.id] = 'imperio';
  const stockBefore = JSON.stringify(eco.eco(g).stock[neighbour.id] ?? {});
  flotas.fleetsTurn(g);
  assert.equal(f.cargo.ceramita, 40);
  assert.equal(JSON.stringify(eco.eco(g).stock[neighbour.id] ?? {}), stockBefore);
  assert.ok(f.wait);
});
