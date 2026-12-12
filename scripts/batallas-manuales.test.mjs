import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, ws: false }, appType: 'custom' });
after(() => vite.close());
const load = (name) => vite.ssrLoadModule(`/src/play/${name}.ts`);
const { Session, loadCurrent, saveCurrent } = await load('session');
const { battle, DEFAULT_CONFIG } = await load('battle');
const { tap } = await load('tap');
const { extract } = await load('archivo');
const { temple } = await load('templo');
const { legion } = await load('veteranos');
const { armyPool, prepareBattle, pendingCfg, pendingBattle, cancelBattle, resolveBattle, declineNavalBoarding } = await load('galaxia/batallas');
const { fl } = await load('galaxia/flotas');
const { dip } = await load('galaxia/diplomacia');
const { simulate } = await load('galaxia/naval');
const { gstate, galaxy, startGalaxy, endTurn, ownerOf } = await load('galaxia/estado');

function setup(t) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const store = new Map();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true, value: {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => store.set(key, value),
      removeItem: (key) => store.delete(key),
    },
  });
  t.after(() => previous ? Object.defineProperty(globalThis, 'localStorage', previous) : delete globalThis.localStorage);
  const g = startGalaxy(42);
  temple().slot = 'fixture-a';
  temple().warp = 0;
  delete temple().units;
  const gal = galaxy(g);
  const f = fl(g).fleets[0];
  const path = gal.adj[gal.home][0];
  const target = path.a === gal.home ? path.b : path.a;
  f.at = target;
  f.troops = 4;
  g.owner[target] = 'imperio';
  g.garrison[target] = 3;
  (fl(g).orbit ??= {})[target] = g.turn;
  const unit = armyPool()[0];
  const prepare = () => {
    const r = prepareBattle('asalto', f.id, [unit], 'jugar');
    assert.ok(r.cfg, r.error);
    return { ...DEFAULT_CONFIG, ...r.cfg, deploy: false };
  };
  return { g, f, target, unit, prepare };
}

function next(s) {
  const step = s.step;
  if (!step || s.done) return false;
  const decision = !!(step.choice || step.pickUnit || step.pickPoint || step.free);
  s.next(step.choice?.[0]?.id ?? step.pickUnit?.candidates[0] ?? (step.pickPoint ? null : undefined), decision);
  return decision;
}

test('a Crusade checkpoint retains seed and decisions without replacing a skirmish', (t) => {
  const { g, prepare } = setup(t);
  const skirmish = new Session(123, 'Skirmish fixture', 'veterano', DEFAULT_CONFIG);
  saveCurrent(skirmish);
  const cfg = prepare();
  const manual = new Session(456, 'Crusade fixture', 'veterano', cfg);
  let decisions = 0;
  for (let i = 0; i < 100 && decisions < 2; i++) if (next(manual)) decisions++;
  assert.equal(decisions, 2);
  saveCurrent(manual);
  temple().crusade = JSON.parse(JSON.stringify(g));
  const saved = loadCurrent(pendingCfg());
  const restored = Session.replay(saved);
  assert.equal(restored.seed, manual.seed);
  assert.deepEqual(restored.log, manual.log);
  assert.deepEqual(restored.g, manual.g);
  assert.deepEqual(restored.step, manual.step);
  assert.equal(loadCurrent({ ...cfg, crusadeSlot: 'other-slot' }), null);
  cancelBattle();
  assert.equal(pendingCfg(), null);
  assert.equal(loadCurrent(cfg), null);
  assert.equal(loadCurrent().seed, skirmish.seed);
});

test('only the current eligible manual battle can apply casualties or rewards, once', (t) => {
  const { g, f, target, unit, prepare } = setup(t);
  const abandoned = new Session(4, 'Abandoned fixture', 'veterano', prepare());
  abandoned.surrender('E');
  cancelBattle();
  const current = new Session(5, 'Live fixture', 'veterano', prepare());
  const v = legion()[unit];
  Object.assign(v, { gear: ['fixture'], xp: 2 });
  assert.equal(resolveBattle(abandoned.g), null);
  assert.equal(resolveBattle(current.g), null, 'unfinished battle');
  current.surrender('E');
  current.g.units[unit].alive = 0;
  const owner = ownerOf(g, target);
  const threat = g.threat;
  const checkNoResult = () => {
    assert.equal(resolveBattle(current.g), null);
    assert.equal(ownerOf(g, target), owner);
    assert.equal(g.threat, threat);
    assert.deepEqual([v.xp, v.fallen, v.gear, temple().warp], [2, false, ['fixture'], 0]);
  };
  const index = fl(g).fleets.indexOf(f);
  fl(g).fleets.splice(index, 1);
  checkNoResult();
  fl(g).fleets.splice(index, 0, f);
  f.at = galaxy(g).home;
  checkNoResult();
  f.at = target;
  g.garrison[target]++;
  checkNoResult();
  g.garrison[target]--;
  dip(g).rel.imperio.treaty = 'tregua';
  checkNoResult();
  dip(g).rel.imperio.treaty = 'guerra';
  temple().slot = 'fixture-b';
  checkNoResult();
  temple().slot = 'fixture-a';
  assert.ok(resolveBattle(current.g));
  assert.equal(ownerOf(g, target), 'anarquia');
  assert.ok(v.fallen && !v.gear.length && v.xp > 2 && temple().warp > 0);
  const after = JSON.stringify(temple());
  assert.equal(resolveBattle(current.g), null);
  assert.equal(JSON.stringify(temple()), after);
});

test('a saved bridge assault blocks turn advance until explicitly declined', (t) => {
  const { g, f } = setup(t);
  const rec = {
    id: 'fixture-naval', v: 3, seed: 33, turn: g.turn, where: 'Ficticia',
    ours: { fid: f.id, name: 'Ficticia', ships: { crucero: 1 }, mods: { lanchas: 3 }, rank: 4, orden: 'abordar', troops: 60, masivo: true, legion: true },
    theirs: { name: 'Rival', fac: 'imperio', hulls: [1] },
  };
  rec.pausa = simulate(rec, false, { pause: true }).pausa;
  assert.ok(rec.pausa);
  assert.equal(simulate(rec).result.captured, 1, 'forcing instant resolution would capture the ship');
  fl(g).naval = [rec];
  fl(g).circeAborda = false;
  temple().crusade = JSON.parse(JSON.stringify(g));
  const restored = gstate();
  const before = JSON.stringify(restored);
  assert.equal(endTurn().length, 1);
  assert.equal(JSON.stringify(restored), before);
  assert.ok(declineNavalBoarding(rec.id).length);
  assert.equal(fl(restored).naval[0].pausa, undefined);
  assert.deepEqual(fl(restored).naval[0].asaltos, [{ e: rec.pausa.e, r: 'retirada' }]);
  assert.ok(fl(restored).naval[0].result);
  assert.equal(fl(restored).naval[0].result.captured ?? 0, 0);
  assert.equal(pendingBattle(restored), undefined);
});

test('archive reconstruction restores the live battle and telemetry after success and failure', () => {
  const foreign = new Session(60, 'Foreign recording', 'veterano', { ...DEFAULT_CONFIG, scenario: 0, deploy: false });
  next(foreign);
  const control = new Session(61, 'Live match', 'veterano', { ...DEFAULT_CONFIG, scenario: 1, deploy: false });
  const live = Session.replay(control.save());
  const context = battle();
  next(control);
  const before = tap.on;
  const handler = () => {};
  tap.on = handler;
  try {
    assert.ok(extract(foreign.save()));
    assert.equal(battle(), context);
    assert.equal(tap.on, handler);
    assert.equal(extract({ ...foreign.save(), log: [null] }), null);
    assert.equal(battle(), context);
    assert.equal(tap.on, handler);
    next(live);
    assert.deepEqual(live.g, control.g);
    assert.deepEqual(live.step, control.step);
  } finally { tap.on = before; }
});
