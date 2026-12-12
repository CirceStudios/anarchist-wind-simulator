// Probabilidades EXACTAS de una tirada de ataque, sin tirar dados.
// Sigue paso a paso las mismas reglas que resolveAttack (dice.ts): impactar (con repeticiones,
// críticos, Sustained y Lethal), herir (Anti, Lance, Devastating), salvar (FP, cobertura,
// invulnerable) y el reparto del daño miniatura a miniatura (el sobrante se pierde; las mortales pasan).
// No usa Math.random: los números no bailan y no alteran la partida.
import { requiredWoundRoll } from '../engine/combatEngine';
import { L } from '../i18n';
import { DiceExpr, WeaponProfile } from '../types/warhammer';
import { AttackMods, TargetProfile, blastBonus, hitModOf } from './dice';

/** Distribución discreta: índice = valor, contenido = probabilidad. */
type Dist = number[];

const EPS = 1e-12;

function diceDist(e: DiceExpr): Dist {
  if (typeof e === 'number') return Array.from({ length: e + 1 }, (_, i) => (i === e ? 1 : 0));
  if (e === '2D6') {
    const d: Dist = new Array(13).fill(0);
    for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) d[a + b] += 1 / 36;
    return d;
  }
  const sides = e === 'D3' || e === 'D3+3' || e === 'D3+2' ? 3 : 6;
  const plus = e === 'D6+1' ? 1 : e === 'D6+2' || e === 'D3+2' ? 2 : e === 'D6+3' || e === 'D3+3' ? 3 : e === 'D6+6' ? 6 : 0;
  const d: Dist = new Array(sides + plus + 1).fill(0);
  for (let v = 1; v <= sides; v++) d[v + plus] += 1 / sides;
  return d;
}

function conv(a: Dist, b: Dist): Dist {
  const out: Dist = new Array(a.length + b.length - 1).fill(0);
  for (let i = 0; i < a.length; i++) {
    if (a[i] < EPS) continue;
    for (let j = 0; j < b.length; j++) out[i + j] += a[i] * b[j];
  }
  return out;
}

const mean = (d: Dist) => d.reduce((s, p, i) => s + p * i, 0);

/** Probabilidad de cada valor final del dado (1..6) tras una posible repetición. */
function finalDie(ok: (v: number) => boolean, reroll: (v: number) => boolean): number[] {
  const p = new Array(7).fill(0);
  for (let r = 1; r <= 6; r++) {
    if (ok(r) || !reroll(r)) p[r] += 1 / 6;
    else for (let s = 1; s <= 6; s++) p[s] += 1 / 36;
  }
  return p;
}

const antiThreshold = (w: WeaponProfile, t: TargetProfile): number | null =>
  t.isVehicle && w.abilities.includes('ANTI_VEHICLE_2')
    ? 2
    : t.isVehicle && w.abilities.includes('ANTI_VEHICLE_3')
      ? 3
      : t.isInfantry && w.abilities.includes('ANTI_INFANTRY_4')
        ? 4
        : null;

export interface WeaponOdds {
  weapon: WeaponProfile;
  /** Lo que necesita cada fase, en texto (p. ej. "3+", "auto"). */
  need: { hit: string; wound: string; save: string };
  pHit: number; // por ataque (sin contar los extra de Sustained)
  pCritHit: number;
  pWound: number; // por impacto normal
  pCritWound: number;
  pUnsaved: number; // por herida normal
  attacks: number; // esperados
  hits: number; // esperados (con los extra de Sustained)
  wounds: number; // esperadas (normales + Lethal + Devastating)
  mortalPackets: number; // heridas que se vuelven mortales (Devastating)
  unsaved: number; // heridas normales que pasan la salvación
  rawDamage: number; // daño antes de perder el sobrante
  damage: number; // daño que de verdad hace (en el orden real de la tirada)
  kills: number; // bajas que se le atribuyen
  mortalDamage: number; // parte del daño que entra como mortal
}

export interface AttackOdds {
  weapons: WeaponOdds[];
  damage: number;
  kills: number;
  killDist: number[]; // P(bajas = k)
  damageDist: number[]; // P(daño total = d)
  pAnyDamage: number;
  pWipe: number; // P(destruir todas las miniaturas del perfil)
  wasted: number; // daño perdido por sobrante
  mortalDamage: number;
  maxKills: number;
  totalWounds: number;
}

interface WeaponModel {
  w: WeaponProfile;
  joint: Map<number, number>; // clave u * K + d → prob (u = heridas normales sin salvar, d = paquetes mortales)
  dmg: Dist;
  odds: Omit<WeaponOdds, 'damage' | 'kills' | 'mortalDamage'>;
}

const K = 1000;

function weaponModel(w: WeaponProfile, t: TargetProfile, m: AttackMods): WeaponModel {
  // ── impactar ──
  const torrent = w.skill === null;
  const hm = hitModOf(w, m);
  const hits = (v: number) => v === 6 || (v !== 1 && v + hm >= (w.skill ?? 7));
  const hitFace = torrent ? [] : finalDie(hits, (v) => !!m.rerollHits || (!!m.rerollHitOnes && v === 1));
  let pHit = 0;
  let pCritHit = 0;
  if (torrent) pHit = 1;
  else
    for (let v = 1; v <= 6; v++) {
      if (!hits(v)) continue;
      pHit += hitFace[v];
      if (v === 6) pCritHit += hitFace[v];
    }
  const sustained = !torrent && (!!m.sustained || w.abilities.includes('SUSTAINED_HITS_1'));
  const lethal = !torrent && (!!m.lethal || w.abilities.includes('LETHAL_HITS'));

  // ── herir ──
  const need = requiredWoundRoll(w.strength, t.toughness);
  const anti = antiThreshold(w, t);
  const lance = (w.abilities.includes('LANCE') ? 1 : 0) - (m.woundPenaltyStrGtT && w.strength > t.toughness ? 1 : 0);
  const isCrit = (v: number) => v === 6 || (anti !== null && v >= anti);
  const woundOk = (v: number) => isCrit(v) || v + lance >= need;
  const woundFace = finalDie(woundOk, (v) => !!m.rerollWounds || (!!m.rerollWoundOnes && v === 1));
  const devastating = !!m.devastating || w.abilities.includes('DEVASTATING_WOUNDS');
  let pWound = 0;
  let pCritWound = 0;
  for (let v = 1; v <= 6; v++) {
    if (!woundOk(v)) continue;
    pWound += woundFace[v];
    if (isCrit(v)) pCritWound += woundFace[v];
  }

  // ── salvar ──
  const ap = w.ap - (m.apBonus ?? 0) + (m.apPenalty ?? 0);
  const effAp = Math.min(0, ap);
  const coverOk = !!m.cover && !w.abilities.includes('IGNORES_COVER') && !(t.save <= 3 && effAp === 0);
  const armour = t.save - effAp - (coverOk ? 1 : 0);
  const saveNeed = Math.min(armour, t.invuln ?? 99);
  const pSaved = saveNeed > 6 ? 0 : (7 - Math.max(2, saveNeed)) / 6;
  const pUnsaved = 1 - pSaved;

  // Resultado de UN impacto: [nada, herida normal sin salvar, mortal]
  const normalHit = devastating
    ? [1 - pWound + (pWound - pCritWound) * pSaved, (pWound - pCritWound) * pUnsaved, pCritWound]
    : [1 - pWound + pWound * pSaved, pWound * pUnsaved, 0];
  const autoHit = [pSaved, pUnsaved, 0]; // Lethal: hiere solo (nunca Devastating)

  // Resultado de UN ataque, como mapa (u, d) → prob
  const perAttack = new Map<number, number>();
  const add = (map: Map<number, number>, key: number, p: number) => p > EPS && map.set(key, (map.get(key) ?? 0) + p);
  const hitOutcome = (h: number[]) => [
    [0, h[0]],
    [K, h[1]],
    [1, h[2]],
  ];
  add(perAttack, 0, 1 - pHit);
  const nonCrit = pHit - pCritHit;
  for (const [key, p] of hitOutcome(normalHit)) add(perAttack, key, nonCrit * p);
  if (pCritHit > 0) {
    const first = hitOutcome(lethal ? autoHit : normalHit);
    if (sustained) {
      for (const [k1, p1] of first) for (const [k2, p2] of hitOutcome(normalHit)) add(perAttack, k1 + k2, pCritHit * p1 * p2);
    } else for (const [k1, p1] of first) add(perAttack, k1, pCritHit * p1);
  }

  // Número de ataques: suma de countInUnit tiradas de la expresión
  let attacksDist: Dist = [1];
  const bonus = blastBonus(w, t);
  const one = bonus ? [...new Array(bonus).fill(0), ...diceDist(w.attacks)] : diceDist(w.attacks);
  for (let i = 0; i < w.countInUnit; i++) attacksDist = conv(attacksDist, one);

  // Conjunta (u, d) sumando A ataques, ponderada por P(A)
  const joint = new Map<number, number>();
  let power = new Map<number, number>([[0, 1]]);
  for (let a = 0; a < attacksDist.length; a++) {
    if (a > 0) {
      const next = new Map<number, number>();
      for (const [k1, p1] of power) for (const [k2, p2] of perAttack) add(next, k1 + k2, p1 * p2);
      power = next;
    }
    const pa = attacksDist[a];
    if (pa < EPS) continue;
    for (const [k, p] of power) add(joint, k, pa * p);
  }

  const dmg0 = diceDist(w.damage);
  // Tactical Dreadnought Fortitude: −1 al daño (mínimo 1)
  const dmgBase: Dist = m.damageMinus ? dmg0.reduce<Dist>((acc, p, d) => {
    if (!p) return acc;
    const nd = Math.max(1, d - m.damageMinus!);
    acc[nd] = (acc[nd] ?? 0) + p;
    return acc;
  }, new Array(dmg0.length).fill(0)) : dmg0;
  // No Hay Dolor: cada punto de daño se pasa con probabilidad (fnp-1)/6; con 0 puntos ya no hay nada que aplicar
  const pass = t.fnp ? (t.fnp - 1) / 6 : 1;
  const dmg: Dist = t.fnp
    ? dmgBase.reduce<Dist>((acc, p, d) => {
        let c = 1;
        for (let x = 0; x <= d; x++) {
          acc[x] += p * c * pass ** x * (1 - pass) ** (d - x);
          c = (c * (d - x)) / (x + 1);
        }
        return acc;
      }, new Array(dmgBase.length).fill(0))
    : dmgBase;
  const attacks = mean(attacksDist);
  const hitsPerAttack = nonCrit + pCritHit * (sustained ? 2 : 1);
  const expU = [...joint].reduce((s, [k, p]) => s + Math.floor(k / K) * p, 0);
  const expD = [...joint].reduce((s, [k, p]) => s + (k % K) * p, 0);
  const critHitsPerAttack = pCritHit; // los que hieren solos si hay Lethal
  const woundsPerAttack = lethal
    ? nonCrit * pWound + critHitsPerAttack * (1 + (sustained ? pWound : 0))
    : hitsPerAttack * pWound;
  const dash = (n: number) => (n > 6 ? L('imposible', 'impossible') : n <= 1 ? 'auto' : `${n}+`);
  return {
    w,
    joint,
    dmg,
    odds: {
      weapon: w,
      need: {
        hit: torrent ? 'auto' : dash(Math.max(2, Math.min(6, (w.skill ?? 7) - hm))),
        wound: `${need}+${anti ? ` (${L('crítico', 'crit')} ${anti}+)` : ''}`,
        save: saveNeed > 6 ? L('sin salvación', 'no save') : `${Math.max(2, saveNeed)}+${t.invuln && t.invuln <= armour ? ' inv' : coverOk ? ` ${L('cob', 'cov')}` : ''}`,
      },
      pHit,
      pCritHit,
      pWound,
      pCritWound,
      pUnsaved,
      attacks,
      hits: attacks * hitsPerAttack,
      wounds: attacks * woundsPerAttack,
      mortalPackets: expD,
      unsaved: expU,
      rawDamage: (expU + expD) * mean(dmg),
    },
  };
}

/** Estado del reparto: bajas, heridas de la miniatura actual y mortales pendientes de cada arma. */
type State = { k: number; c: number; mv: number[] };
type States = Map<string, { s: State; p: number }>;
const skey = (s: State) => `${s.k}|${s.c}|${s.mv.join(',')}`;

/** Probabilidades exactas de una tirada de ataque (mismas entradas que resolveRoll). */
export function attackOdds(weapons: WeaponProfile[], t: TargetProfile, mods: AttackMods = {}): AttackOdds {
  const W = t.woundsPerModel;
  const start = t.currentWounds ?? W;
  const models = Math.max(0, t.models);
  const totalWounds = models > 0 ? start + (models - 1) * W : 0;
  const dealt = (k: number, c: number) => (models === 0 ? 0 : k === 0 ? start - c : start + (k - 1) * W + (W - c));
  const put = (map: States, s: State, p: number) => {
    if (p < EPS) return;
    const key = skey(s);
    const e = map.get(key);
    if (e) e.p += p;
    else map.set(key, { s, p });
  };
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

  const zero = weapons.map(() => 0);
  let states: States = new Map();
  put(states, { k: 0, c: start, mv: zero }, 1);
  const expKills = (map: States) => [...map.values()].reduce((a, { s, p }) => a + p * s.k, 0);
  const expDealt = (map: States) => [...map.values()].reduce((a, { s, p }) => a + p * dealt(s.k, s.c), 0);

  const models_ = models;
  const out: WeaponOdds[] = [];
  for (const [wi, w] of weapons.entries()) {
    const wm = weaponModel(w, t, mods);
    const beforeK = expKills(states);
    const beforeD = expDealt(states);
    // distribución tras u paquetes normales, para cada u
    const maxU = Math.max(0, ...[...wm.joint.keys()].map((k) => Math.floor(k / K)));
    const afterU: States[] = [states];
    for (let u = 1; u <= maxU; u++) {
      const next: States = new Map();
      for (const { s, p } of afterU[u - 1].values()) {
        if (s.k >= models_) {
          put(next, s, p);
          continue;
        }
        for (let d = 0; d < wm.dmg.length; d++) {
          const pd = wm.dmg[d];
          if (pd < EPS) continue;
          let c = s.c - Math.min(s.c, d);
          let k = s.k;
          if (c <= 0 && d > 0) {
            k++;
            c = W;
          }
          put(next, { k, c, mv: s.mv }, p * pd);
        }
      }
      afterU.push(next);
    }
    // suma de daño de d paquetes mortales
    const maxD = Math.max(0, ...[...wm.joint.keys()].map((k) => k % K));
    const mortalSum: Dist[] = [[1]];
    for (let d = 1; d <= maxD; d++) mortalSum.push(conv(mortalSum[d - 1], wm.dmg));
    const next: States = new Map();
    for (const [key, pj] of wm.joint) {
      const u = Math.floor(key / K);
      const d = key % K;
      for (const { s, p } of afterU[u].values()) {
        const ms = mortalSum[d];
        for (let x = 0; x < ms.length; x++) {
          if (ms[x] < EPS) continue;
          let mv = s.mv;
          if (x > 0) {
            // más mortales que heridas totales no cambian nada: se recortan
            const room = Math.max(0, totalWounds - sum(s.mv));
            mv = [...s.mv];
            mv[wi] += Math.min(room, x);
          }
          put(next, { k: s.k, c: s.c, mv }, p * pj * ms[x]);
        }
      }
    }
    states = next;
    out.push({ ...wm.odds, damage: expDealt(states) - beforeD, kills: expKills(states) - beforeK, mortalDamage: 0 });
  }

  // las mortales se aplican al final, arma por arma en su orden, y sí pasan de una miniatura a otra
  const killDist: number[] = new Array(models + 1).fill(0);
  const damageDist: number[] = new Array(totalWounds + 1).fill(0);
  const mortalApplied = weapons.map(() => 0);
  const mortalKills = weapons.map(() => 0);
  for (const { s, p } of states.values()) {
    let { k, c } = s;
    for (let j = 0; j < s.mv.length; j++) {
      for (let i = 0; i < s.mv[j] && k < models; i++) {
        c -= 1;
        mortalApplied[j] += p;
        if (c <= 0) {
          k++;
          mortalKills[j] += p;
          c = W;
        }
      }
    }
    const kk = Math.min(models, k);
    killDist[kk] += p;
    damageDist[Math.min(totalWounds, dealt(kk, c))] += p;
  }
  out.forEach((o, j) => {
    o.damage += mortalApplied[j];
    o.kills += mortalKills[j];
    o.mortalDamage = mortalApplied[j];
  });
  const damage = damageDist.reduce((a, p, i) => a + p * i, 0);
  const raw = out.reduce((a, o) => a + o.rawDamage, 0);
  return {
    weapons: out,
    damage,
    kills: killDist.reduce((a, p, i) => a + p * i, 0),
    killDist,
    damageDist,
    pAnyDamage: 1 - (damageDist[0] ?? 0),
    pWipe: models > 0 ? killDist[models] : 0,
    wasted: Math.max(0, raw - damage),
    mortalDamage: sum(mortalApplied),
    maxKills: models,
    totalWounds,
  };
}
