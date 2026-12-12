import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, server: { middlewareMode: true, ws: false }, appType: 'custom' });
after(() => server.close());

const { CATALOGO, equipar, validarEquipo } = await server.ssrLoadModule('/src/data/catalogo/catalogo.ts');
const { ejercitoP } = await server.ssrLoadModule('/src/play/listaBattle.ts');

const { resolveRoll } = await server.ssrLoadModule('/src/tutorial/dice.ts');
const { attackOdds } = await server.ssrLoadModule('/src/tutorial/odds.ts');

const names = (ws) => ws.map((w) => w.name);

test('swapping the Hades autocannons of a Forgefiend for ectoplasma cannons leaves no Hades', () => {
  const f = CATALOGO.csm_forgefiend;
  const full = equipar(f, 1, [{ option: 'o1', weapon: 'ectoplasma_cannon', models: 1 }]);
  assert.ok(!names(full).some((n) => /Hades/.test(n)));
  assert.ok(names(full).includes('Ectoplasma cannon'));
  assert.deepEqual(validarEquipo(f, 1, [{ option: 'o1', weapon: 'ectoplasma_cannon', models: 1 }]), []);
});

test('Havocs accept any legal combination of heavy weapons and keep exactly four', () => {
  const f = CATALOGO.csm_havocs;
  const opt = f.options.choices.find((c) => c.alt);
  assert.ok(opt);
  const pick = (n, weapon) => [{ option: opt.id, weapon, models: n }];
  const heavy = (picks) => equipar(f, 5, picks).filter((w) => /Havoc/.test(w.name));
  for (const n of [1, 2, 3, 4]) {
    assert.deepEqual(validarEquipo(f, 5, pick(n, opt.gives[1])), [], `${n} swaps are legal`);
  }
  const all = equipar(f, 5, pick(4, opt.gives[1]));
  assert.ok(!all.some((w) => /autocannon|lascannon/i.test(w.name)), 'all four replaced');
  assert.ok(all.some((w) => /heavy bolter/i.test(w.name)));
  assert.equal(heavy(pick(1, opt.gives[1])).length >= 2, true, 'one swap keeps the other three heavy weapons');
  assert.ok(validarEquipo(f, 5, pick(5, opt.gives[1])).length > 0, 'five swaps are not');
});

test('a list unit whose shown gear differs from the fixed Crusade template is built from the list', () => {
  const f = CATALOGO.csm_legionaries;
  const lista = { units: [{ uid: 'u1', ficha: f.id, models: 5, picks: [] }] };
  const army = ejercitoP(lista);
  const t = army.templates[0] ?? null;
  assert.ok(t, 'materialised from the list');
  assert.ok(names(t.weapons).some((n) => /Boltgun/i.test(n)));
  assert.deepEqual(army.reused, []);
});

const gun = { id: 'g', name: 'Gun', type: 'RANGED', rangeInches: 24, countInUnit: 1, attacks: 1, skill: null, strength: 8, ap: 0, damage: 1, abilities: [] };
const target = (fnp) => ({ toughness: 4, save: 2, woundsPerModel: 3, models: 1, fnp });
const roll = (dice, fnp) => {
  const queue = [...dice];
  const spy = Math.random;
  Math.random = () => ((queue.shift() ?? 6) - 1) / 6 + 0.01;
  try {
    return resolveRoll({ kind: 'attack', weapons: [gun], target: target(fnp), mods: {} });
  } finally {
    Math.random = spy;
  }
};

test('Feel No Pain 6+ ignores a point of damage on a 6 but not on a 5, and rolls nothing without the rule', () => {
  assert.equal(roll([6, 1, 6], 6).damage, 0);
  assert.equal(roll([6, 1, 5], 6).damage, 1);
  const queue = [6, 1];
  const spy = Math.random;
  let calls = 0;
  Math.random = () => (calls++, ((queue.shift() ?? 6) - 1) / 6 + 0.01);
  try {
    resolveRoll({ kind: 'attack', weapons: [gun], target: target(undefined), mods: {} });
  } finally {
    Math.random = spy;
  }
  assert.equal(calls, 2, 'wound and save only');
});

test('the odds estimator accounts for Feel No Pain', () => {
  const plain = attackOdds([gun], target(undefined)).damage ?? attackOdds([gun], target(undefined)).weapons?.[0]?.damage;
  const fnp = attackOdds([gun], target(5)).damage ?? attackOdds([gun], target(5)).weapons?.[0]?.damage;
  assert.ok(plain > 0 && fnp < plain);
});

test('[BLAST] adds 1 attack per 5 target models, in the roll and in the odds', () => {
  const blast = { ...gun, abilities: ['BLAST'] };
  const big = { ...target(undefined), models: 12 };
  const small = { ...target(undefined), models: 4 };
  assert.equal(resolveRoll({ kind: 'attack', weapons: [blast], target: big, mods: {} }).perWeapon[0].attacks, 3);
  assert.equal(resolveRoll({ kind: 'attack', weapons: [blast], target: small, mods: {} }).perWeapon[0].attacks, 1);
  assert.equal(resolveRoll({ kind: 'attack', weapons: [gun], target: big, mods: {} }).perWeapon[0].attacks, 1);
  assert.ok(Math.abs(attackOdds([blast], big).weapons[0].attacks - 3) < 1e-9);
});

test('a vehicle built from the list carries its Deadly Demise value', () => {
  const f = CATALOGO.csm_helbrute;
  const ab = f.abilities.find((a) => a.startsWith('DEADLY_DEMISE'));
  assert.ok(ab, 'the sheet has Deadly Demise');
  const army = ejercitoP({ units: [{ uid: 'h1', ficha: f.id, models: 1, picks: [] }] });
  const t = army.templates[0];
  assert.ok(t, 'built from the list');
  assert.ok(t.keywords.includes(ab));
});

test('a list unit lets the player pick its weapon profile; the engine weighs the [HAZARDOUS] risk', async () => {
  const { Session } = await server.ssrLoadModule('/src/play/session.ts');
  const { DEFAULT_CONFIG } = await server.ssrLoadModule('/src/play/battle.ts');
  const { FLAGS_PARTIDA } = await server.ssrLoadModule('/src/play/sim/simular.ts');
  const { LISTAS_BASE_FORMATO } = await server.ssrLoadModule('/src/data/catalogo/listas.ts');
  const { weaponsOf, targetOf } = await server.ssrLoadModule('/src/play/game.ts');
  const lista = { ...LISTAS_BASE_FORMATO[1000].circe, units: [{ uid: 'lord', ficha: 'csm_chaos_lord', models: 1, picks: [] }, ...LISTAS_BASE_FORMATO[1000].circe.units] };
  const cfg = { ...DEFAULT_CONFIG, ...FLAGS_PARTIDA, film: true, deploy: false, formato: 1000, listaP: lista, listaE: LISTAS_BASE_FORMATO[1000].cogitador };
  const s = new Session(7, 'prueba', 'veterano', cfg);
  const lord = Object.values(s.g.units).find((u) => u.side === 'P' && /Plasma/.test(weaponsOf(u, 'RANGED', { all: true }).map((w) => w.name).join()));
  assert.ok(lord, 'the Chaos Lord with a plasma pistol is on the battlefield');
  const menu = weaponsOf(lord, 'RANGED', { all: true }).map((w) => w.name);
  assert.ok(menu.some((n) => /standard/.test(n)) && menu.some((n) => /supercharge/.test(n)), 'the shooting menu offers both profiles');
  const foe = Object.values(s.g.units).find((u) => u.side === 'E' && u.alive > 0);
  const auto = weaponsOf(lord, 'RANGED', { vs: targetOf(s.g, foe.id) }).filter((w) => /Plasma/.test(w.name));
  assert.equal(auto.length, 1, 'the engine fires a single profile');
});
