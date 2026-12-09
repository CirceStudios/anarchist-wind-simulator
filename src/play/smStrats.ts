// Estratagemas de destacamento de los Space Marines (11ª) que el simulador sabe aplicar con este ejército.
// El Cogitador solo tiene las de los destacamentos que eligió (más Command Re-roll), y las decide con DeepSeek en
// el paso de estratagemas de cada fase. Se PREPARAN sobre una unidad (u objetivo) y el PM se paga cuando de verdad
// hacen efecto: si la unidad no llega a disparar, no se gasta nada.
// Las que piden reglas que el motor no tiene (movimientos de reacción, combatir al morir, Battle-shock…) no están.
import { RENEGADE_STRATAGEMS } from '../data/anarchistWindArmy';
import { isGravis, isTacticus } from '../data/codex11';
import { L } from '../i18n';
import type { WeaponProfile } from '../types/warhammer';
import type { AttackMods } from '../tutorial/dice';
import { battle } from './battle';
import { canUse, doctrineOn, Game, hasDet, isEngaged, keywordsOf, objectiveOf, Phase, Side, squads, unitName, useStrat } from './game';

type When = 'mine' | 'theirs' | 'any';
export interface SmStrat {
  key: string;
  name: string;
  cp: number;
  dets: string[];
  phase: Phase;
  when: When;
  target: 'unit' | 'objective' | 'none';
  timing: string;
  effect: string;
  eligible: (g: Game, id: string) => boolean;
}

const kw = (id: string, k: string) => (keywordsOf(id) as string[]).includes(k);
const tacticus = (g: Game, id: string) => isTacticus(id, g.units[id].name);
const gravis = (g: Game, id: string) => isGravis(id, g.units[id].name);
const bigTarget = (id: string) => kw(id, 'MONSTER') || kw(id, 'VEHICLE');
const AOC_DETS = ['gladius', 'assault_b', 'tactical_b', 'devastator_b'];

export const SM_STRATS: SmStrat[] = [
  {
    key: 'sm_gunship',
    name: 'Gunship Extraction',
    cp: 1,
    dets: ['terminator_sf'],
    phase: 'COMBATE',
    when: 'theirs',
    target: 'unit',
    get timing() { return L('Al final de la fase de Combate del rival, sobre una unidad TERMINATOR que no esté trabada', 'At the end of your opponent’s Fight phase, on a TERMINATOR unit not in Engagement Range'); },
    get effect() { return L('Una cañonera la recoge: vuelve a la Reserva estratégica y puede caer de nuevo por Deep Strike (a más de 9" de todo enemigo) en su próximo Movimiento.', 'Extracted by gunship: returns to Strategic Reserves and can Deep Strike (>9" from enemies) in your next Movement phase.'); },
    eligible: (g, id) => g.cfg.tsfFull === true && (kw(id, 'TERMINATOR') || /terminator/i.test(g.units[id].name)),
  },
  {
    key: 'sm_storm_dev',
    name: 'Storm of Devastation',
    cp: 1,
    dets: ['gladius'],
    phase: 'DISPARO',
    when: 'mine',
    target: 'unit',
    get timing() { return L('Tu fase de Disparo, al elegir la unidad para disparar', 'Your Shooting phase, when selecting a unit to shoot'); },
    get effect() { return L('Sus armas a distancia ganan [IGNORES COVER]: el objetivo no recibe el +1 a la salvación por cobertura.', 'Ranged weapons gain [IGNORES COVER]: targets do not gain +1 save from cover.'); },
    eligible: () => true,
  },
  {
    key: 'sm_storm_fire',
    name: 'Storm of Fire',
    cp: 1,
    dets: ['devastator_b'],
    phase: 'DISPARO',
    when: 'mine',
    target: 'unit',
    get timing() { return L('Tu fase de Disparo, al elegir la unidad para disparar', 'Your Shooting phase, when selecting a unit to shoot'); },
    get effect() { return L('Sus armas a distancia ganan [IGNORES COVER]; con la Devastator Doctrine activa, además +1 FP.', 'Ranged weapons gain [IGNORES COVER]; while Devastator Doctrine is active, also improve AP by 1.'); },
    eligible: () => true,
  },
  {
    key: 'sm_might_angels',
    name: 'Might of Angels',
    cp: 1,
    dets: ['gladius'],
    phase: 'COMBATE',
    when: 'any',
    target: 'unit',
    get timing() { return L('Fase de Combate, al elegir la unidad para combatir', 'Fight phase, when selecting a unit to fight'); },
    get effect() { return L('Sus armas cuerpo a cuerpo ganan [LANCE]: +1 para herir si ha cargado este turno.', 'Melee weapons gain [LANCE]: +1 to Wound if it charged this turn.'); },
    eligible: (g, id) => isEngaged(g, id),
  },
  {
    key: 'sm_gene_might',
    name: 'Gene-Wrought Might',
    cp: 1,
    dets: ['assault_b'],
    phase: 'COMBATE',
    when: 'any',
    target: 'unit',
    get timing() { return L('Fase de Combate, al elegir la unidad para combatir', 'Fight phase, when selecting a unit to fight'); },
    get effect() { return L('Sus armas cuerpo a cuerpo ganan [LANCE] (+1 para herir si ha cargado); con la Assault Doctrine activa, además +1 FP.', 'Melee weapons gain [LANCE] (+1 to Wound if it charged); while Assault Doctrine is active, also improve AP by 1.'); },
    eligible: (g, id) => isEngaged(g, id),
  },
  {
    key: 'sm_merciless',
    name: 'Merciless Veterans',
    cp: 1,
    dets: ['terminator_sf'],
    phase: 'DISPARO',
    when: 'mine',
    target: 'unit',
    get timing() { return L('Tu fase de Disparo, al elegir una unidad TERMINATOR para disparar', 'Your Shooting phase, when selecting a TERMINATOR unit to shoot'); },
    get effect() { return L('Sus armas a distancia ganan [LETHAL HITS] y [SUSTAINED HITS 1]: cada 6 al impactar hiere solo y además genera un impacto extra.', 'Ranged weapons gain [LETHAL HITS] and [SUSTAINED HITS 1].'); },
    eligible: (g, id) => kw(id, 'TERMINATOR') || /terminator/i.test(g.units[id].name),
  },
  {
    key: 'sm_fortitude',
    name: 'Tactical Dreadnought Fortitude',
    cp: 2,
    dets: ['terminator_sf'],
    phase: 'DISPARO',
    when: 'theirs',
    target: 'unit',
    get timing() { return L('Fase de Disparo o de Combate del rival, cuando una unidad TERMINATOR es elegida como blanco', 'Opponent Shooting or Fight phase, when a TERMINATOR unit is targeted'); },
    get effect() { return L('Los ataques contra esa unidad tienen −1 al daño (mínimo 1) hasta el final de la fase.', 'Attacks against that unit suffer -1 Damage (to a minimum of 1) until the end of the phase.'); },
    eligible: (g, id) => kw(id, 'TERMINATOR') || /terminator/i.test(g.units[id].name),
  },
  {
    key: 'sm_fortitude',
    name: 'Tactical Dreadnought Fortitude',
    cp: 2,
    dets: ['terminator_sf'],
    phase: 'COMBATE',
    when: 'any',
    target: 'unit',
    get timing() { return L('Fase de Disparo o de Combate del rival, cuando una unidad TERMINATOR es elegida como blanco', 'Opponent Shooting or Fight phase, when a TERMINATOR unit is targeted'); },
    get effect() { return L('Los ataques contra esa unidad tienen −1 al daño (mínimo 1) hasta el final de la fase.', 'Attacks against that unit suffer -1 Damage (to a minimum of 1) until the end of the phase.'); },
    eligible: (g, id) => (kw(id, 'TERMINATOR') || /terminator/i.test(g.units[id].name)) && isEngaged(g, id),
  },
  ...(['DISPARO', 'COMBATE'] as Phase[]).map(
    (phase): SmStrat => ({
      key: 'sm_relentless',
      name: 'Relentless Assault',
      cp: 1,
      dets: ['tacticus_af', 'tacticus_ff'],
      phase,
      when: phase === 'DISPARO' ? 'mine' : 'any',
      target: 'unit',
      get timing() { return L('Tu fase de Disparo, o la de Combate, al elegir una unidad TACTICUS', 'Your Shooting phase or the Fight phase, when selecting a TACTICUS unit'); },
      get effect() { return L('Sus ataques ganan [SUSTAINED HITS 1] (cada 6 al impactar da un impacto extra), o [LETHAL HITS] si el blanco es un MONSTER o VEHICLE.', 'Attacks gain [SUSTAINED HITS 1], or [LETHAL HITS] against MONSTER or VEHICLE targets.'); },
      eligible: (g, id) => tacticus(g, id) && (phase === 'DISPARO' || isEngaged(g, id)),
    }),
  ),
  ...(['DISPARO', 'COMBATE'] as Phase[]).map(
    (phase): SmStrat => ({
      key: 'sm_annihilating',
      name: 'Annihilating Force',
      cp: 1,
      dets: ['gravis_lb', 'gravis_sf'],
      phase,
      when: phase === 'DISPARO' ? 'mine' : 'any',
      target: 'unit',
      get timing() { return L('Tu fase de Disparo, o la de Combate, al elegir una unidad GRAVIS', 'Your Shooting phase or the Fight phase, when selecting a GRAVIS unit'); },
      get effect() { return L('Sus ataques ganan [LETHAL HITS]: cada 6 al impactar hiere automáticamente.', 'Attacks gain [LETHAL HITS]: unmodified Hit rolls of 6 automatically wound.'); },
      eligible: (g, id) => gravis(g, id) && (phase === 'DISPARO' || isEngaged(g, id)),
    }),
  ),
  {
    key: 'sm_headhunter',
    name: 'Headhunter Doctrine',
    cp: 1,
    dets: ['ironstorm'],
    phase: 'DISPARO',
    when: 'mine',
    target: 'unit',
    get timing() { return L('Tu fase de Disparo, al elegir un VEHICLE para disparar', 'Your Shooting phase, when selecting a VEHICLE to shoot'); },
    get effect() { return L('Contra MONSTER o VEHICLE, sus armas a distancia ganan [LETHAL HITS].', 'Ranged weapons gain [LETHAL HITS] against MONSTER or VEHICLE targets.'); },
    eligible: (g, id) => kw(id, 'VEHICLE') && Object.values(g.units).some((u) => u.side === 'P' && u.alive > 0 && !u.reserve && bigTarget(u.id)),
  },
  {
    key: 'sm_domination',
    name: 'Domination Fire',
    cp: 1,
    dets: ['tactical_b'],
    phase: 'DISPARO',
    when: 'mine',
    target: 'unit',
    get timing() { return L('Tu fase de Disparo, justo después de que la unidad dispare', 'Your Shooting phase, right after the unit shoots'); },
    get effect() { return L('La unidad enemiga a la que ha impactado queda SUPRIMIDA: −1 al impactar en sus ataques hasta tu siguiente turno.', 'The hit enemy unit is SUPPRESSED: -1 to Hit until your next turn.'); },
    eligible: () => true,
  },
  {
    key: 'sm_for_emperor',
    name: 'For the Emperor!',
    cp: 1,
    dets: ['tacticus_ff'],
    phase: 'MANDO',
    when: 'mine',
    target: 'unit',
    get timing() { return L('Tu fase de Mando, sobre una unidad TACTICUS que esté en un objetivo', 'Your Command phase, on a TACTICUS unit within range of an objective'); },
    get effect() { return L('+1 OC a cada miniatura de la unidad hasta tu siguiente fase de Mando: le cuesta mucho más al rival quitarle el objetivo.', '+1 OC per model until your next Command phase.'); },
    eligible: (g, id) => tacticus(g, id) && !!objectiveOf(g, id),
  },
  {
    key: 'sm_stand',
    name: 'Stand Unyielding',
    cp: 1,
    dets: ['gravis_sf'],
    phase: 'MOVIMIENTO',
    when: 'mine',
    target: 'objective',
    get timing() { return L('Al final de tu fase de Movimiento, sobre un objetivo que controles', 'End of your Movement phase, on an objective you control'); },
    get effect() { return L('El objetivo queda ASEGURADO: sigue siendo tuyo aunque tus unidades se vayan, hasta que el rival lo controle.', 'The objective is SECURED (sticky): remains yours even if your units leave, until the opponent takes it.'); },
    eligible: () => true,
  },
  {
    key: 'sm_armoured_impact',
    name: 'Armoured Impact',
    cp: 1,
    dets: ['gravis_lb'],
    phase: 'CARGA',
    when: 'mine',
    target: 'none',
    get timing() { return L('Tu fase de Carga, cuando una unidad termina una carga', 'Your Charge phase, when a unit finishes a charge'); },
    get effect() { return L('Tira 1D6 por cada miniatura de la unidad que carga: con 3+, la unidad cargada sufre 1 herida mortal.', 'Roll 1D6 per charging model: on 3+, the charged unit suffers 1 mortal wound.'); },
    eligible: () => true,
  },
];

/** ¿Tiene el Cogitador Armour of Contempt? Solo si algún destacamento suyo la da (partidas antiguas: siempre). */
export const hasContempt = (g: Game) => !g.cfg.smStrats || !g.detachments || AOC_DETS.some((d) => hasDet(g, d));

/** Estratagemas de destacamento disponibles ahora para el Cogitador (ya filtradas por PM y unidades válidas). */
export function smOptions(g: Game, active: Side) {
  if (!g.cfg.smStrats) return [];
  const mine = active === 'E';
  const seen = new Set<string>();
  const out: { strat: SmStrat; units: string[]; objs: string[] }[] = [];
  for (const s of SM_STRATS) {
    if (s.phase !== g.phase || seen.has(s.key) || !s.dets.some((d) => hasDet(g, d)) || !canUse(g, 'E', s.key, s.cp)) continue;
    if ((s.when === 'mine' && !mine) || (s.when === 'theirs' && mine)) continue;
    const units = s.target === 'unit' ? squads(g, 'E').filter((id) => g.units[id].alive > 0 && !g.units[id].reserve && s.eligible(g, id)) : [];
    const objs = s.target === 'objective' ? g.objs.map((o) => o.id) : [];
    if (s.target === 'unit' && !units.length) continue;
    seen.add(s.key);
    out.push({ strat: s, units, objs });
  }
  return out;
}

const stratKey = (g: Game) => `${g.round}|${g.turn}|${g.phase}`;
/** Preparada por el Cogitador para esta fase (sobre esa unidad u objetivo, si hace falta). */
function armedFor(g: Game, key: string, unit?: string) {
  return g.smArmed?.find((a) => a.key === key && a.phase === stratKey(g) && (unit === undefined || a.unit === unit));
}
/** Activa (ya pagada) en esta fase. */
const activeOn = (g: Game, key: string, unit: string) => !!g.smActive?.some((a) => a.key === key && a.unit === unit && a.phase === stratKey(g));

/** Si estaba preparada y se puede pagar, se paga y queda activa toda la fase. */
export function fire(g: Game, key: string, unit: string): boolean {
  if (activeOn(g, key, unit)) return true;
  const s = SM_STRATS.find((x) => x.key === key)!;
  const a = armedFor(g, key, unit);
  if (!a || !canUse(g, 'E', key, s.cp)) return false;
  g.smArmed = g.smArmed!.filter((x) => x !== a);
  useStrat(g, 'E', key, s.cp, unit);
  g.smActive = [...(g.smActive ?? []).filter((x) => x.phase === stratKey(g)), { key, unit, phase: stratKey(g) }];
  return true;
}

/** Efectos en un ataque: las del Cogitador al atacar y las que protegen a sus unidades al defender. */
export function smAttack(g: Game, id: string, target: string, type: 'RANGED' | 'MELEE', weapons: WeaponProfile[], mods: AttackMods, notes: string[], commit = true): WeaponProfile[] {
  if (!g.cfg.smStrats) return weapons;
  const trigger = (gg: Game, key: string, unit: string) => (commit ? fire(gg, key, unit) : activeOn(gg, key, unit) || (!!armedFor(gg, key, unit) && canUse(gg, 'E', key, SM_STRATS.find((x) => x.key === key)!.cp)));
  const att = g.units[id];
  let ws = weapons;
  const add = (ab: WeaponProfile['abilities'][number]) => (ws = ws.map((w) => (w.abilities.includes(ab) ? w : { ...w, abilities: [...w.abilities, ab] })));
  if (att.side === 'E') {
    if (type === 'RANGED' && (trigger(g, 'sm_storm_dev', id) || trigger(g, 'sm_storm_fire', id))) {
      add('IGNORES_COVER');
      const f = activeOn(g, 'sm_storm_fire', id);
      if (f && doctrineOn(g, 'devastator')) mods.apBonus = (mods.apBonus ?? 0) + 1;
      notes.push(`${f ? 'Storm of Fire' : 'Storm of Devastation'}: ${L('ignora la cobertura', 'Ignores Cover')}${f && doctrineOn(g, 'devastator') ? L(' y +1 FP (Devastator Doctrine)', ' and +1 AP (Devastator Doctrine)') : ''}`);
    }
    if (type === 'MELEE' && (trigger(g, 'sm_might_angels', id) || trigger(g, 'sm_gene_might', id))) {
      const charged = g.units[id].charged;
      if (charged) add('LANCE');
      const gwm = activeOn(g, 'sm_gene_might', id);
      if (gwm && doctrineOn(g, 'assault')) mods.apBonus = (mods.apBonus ?? 0) + 1;
      notes.push(`${gwm ? 'Gene-Wrought Might' : 'Might of Angels'}: [LANCE]${charged ? L(' (+1 para herir: ha cargado)', ' (+1 to Wound: charged)') : L(' (sin efecto: no ha cargado)', ' (no effect: did not charge)')}${gwm && doctrineOn(g, 'assault') ? L(' y +1 FP (Assault Doctrine)', ' and +1 AP (Assault Doctrine)') : ''}`);
    }
    if (type === 'MELEE' && g.enhancement === 'champion' && (kw(id, 'TERMINATOR') || /terminator/i.test(att.name))) {
      mods.lethal = true;
      notes.push(L('Champion of the First Company: Lethal Hits en cuerpo a cuerpo', 'Champion of the First Company: Lethal Hits in melee'));
    }
    if (type === 'RANGED' && trigger(g, 'sm_merciless', id)) {
      mods.lethal = true;
      mods.sustained = true;
      notes.push(L('Merciless Veterans: Lethal Hits y Sustained Hits 1', 'Merciless Veterans: Lethal Hits & Sustained Hits 1'));
    }
    if (trigger(g, 'sm_relentless', id)) {
      if (bigTarget(target)) mods.lethal = true;
      else mods.sustained = true;
      notes.push(`Relentless Assault: ${bigTarget(target) ? L('Lethal Hits contra un MONSTER/VEHICLE', 'Lethal Hits vs MONSTER/VEHICLE') : 'Sustained Hits 1'}`);
    }
    if (trigger(g, 'sm_annihilating', id)) {
      mods.lethal = true;
      notes.push('Annihilating Force: Lethal Hits');
    }
    if (type === 'RANGED' && bigTarget(target) && trigger(g, 'sm_headhunter', id)) {
      mods.lethal = true;
      notes.push(L('Headhunter Doctrine: Lethal Hits contra un MONSTER/VEHICLE', 'Headhunter Doctrine: Lethal Hits vs MONSTER/VEHICLE'));
    }
  } else {
    if (trigger(g, 'sm_fortitude', target)) {
      mods.damageMinus = 1;
      notes.push(L('Tactical Dreadnought Fortitude: −1 al daño de cada ataque (mínimo 1)', 'Tactical Dreadnought Fortitude: -1 Damage per attack (min 1)'));
    }
    if (g.suppressed?.includes(id)) {
      mods.hitMod = (mods.hitMod ?? 0) - 1;
      notes.push(L('Domination Fire: está suprimida, −1 al impactar', 'Domination Fire: suppressed, -1 to Hit'));
    }
  }
  return ws;
}

/** Tras disparar una unidad del Cogitador: Domination Fire suprime a su blanco si lo ha impactado. */
export function afterEnemyShot(g: Game, id: string, target: string, hits: number): string | null {
  if (!g.cfg.smStrats || hits <= 0 || g.units[target]?.alive <= 0) return null;
  if (!armedFor(g, 'sm_domination', id) || !fire(g, 'sm_domination', id)) return null;
  g.suppressed = [...new Set([...(g.suppressed ?? []), target])];
  return L(`DOMINATION FIRE: ${unitName(target)} queda suprimida (−1 al impactar hasta el siguiente turno del Imperio).`, `DOMINATION FIRE: ${unitName(target)} is suppressed (-1 to Hit until the next Imperium turn).`);
}

/** Final del movimiento del Cogitador: Stand Unyielding asegura el objetivo elegido, si lo controla. */
export function afterEnemyMove(g: Game): string | null {
  if (!g.cfg.smStrats) return null;
  const a = g.smArmed?.find((x) => x.key === 'sm_stand' && x.phase === stratKey(g));
  if (!a?.obj || g.control[a.obj] !== 'E' || !canUse(g, 'E', 'sm_stand')) return null;
  g.smArmed = g.smArmed!.filter((x) => x !== a);
  useStrat(g, 'E', 'sm_stand', 1);
  g.sticky = { ...(g.sticky ?? {}), [a.obj]: 'E' };
  return L('STAND UNYIELDING: el objetivo queda asegurado para el Imperio aunque sus unidades se marchen.', 'STAND UNYIELDING: objective secured for the Imperium even if its units leave.');
}

/** Gunship Extraction: al final del Combate de Circe, si estaba preparada y la unidad no está trabada. Devuelve la unidad (ya pagada). */
export function gunshipExtraction(g: Game): string | null {
  if (!g.cfg.smStrats || !g.cfg.tsfFull) return null;
  const a = g.smArmed?.find((x) => x.key === 'sm_gunship' && x.phase === stratKey(g));
  if (!a?.unit || g.units[a.unit]?.alive <= 0 || g.units[a.unit].reserve || isEngaged(g, a.unit)) return null;
  return fire(g, 'sm_gunship', a.unit) ? a.unit : null;
}

/** For the Emperor!: +1 OC por miniatura mientras dure (hasta la siguiente fase de Mando del Cogitador). */
export const ocBonus = (g: Game, id: string) => (g.cfg.smStrats && g.forEmperor === id ? 1 : 0);

/** Fase de Mando del Cogitador: se aplica For the Emperor! si lo preparó. */
export function commandStrats(g: Game): string | null {
  g.forEmperor = undefined;
  g.suppressed = [];
  if (!g.cfg.smStrats) return null;
  const a = g.smArmed?.find((x) => x.key === 'sm_for_emperor' && x.phase === stratKey(g));
  if (!a?.unit || !fire(g, 'sm_for_emperor', a.unit)) return null;
  g.forEmperor = a.unit;
  return L(`FOR THE EMPEROR!: ${unitName(a.unit)} tiene +1 OC por miniatura hasta la próxima fase de Mando del Imperio.`, `FOR THE EMPEROR!: ${unitName(a.unit)} gains +1 OC per model until the next Imperium Command phase.`);
}

/** Armoured Impact: al terminar una carga con éxito, si estaba preparada. Devuelve cuántas mortales hace (tira dados). */
export function armouredImpact(g: Game, id: string, roll: () => number): number | null {
  if (!g.cfg.smStrats) return null;
  const a = g.smArmed?.find((x) => x.key === 'sm_armoured_impact' && x.phase === stratKey(g));
  if (!a || !canUse(g, 'E', 'sm_armoured_impact')) return null;
  g.smArmed = g.smArmed!.filter((x) => x !== a);
  useStrat(g, 'E', 'sm_armoured_impact', 1, id);
  let n = 0;
  for (let i = 0; i < Math.max(1, g.units[id].alive); i++) if (roll() >= 3) n++;
  return n;
}

// ───────── pantalla explicativa ─────────

/** Ficha de cualquier estratagema (de los dos bandos) para la pantalla que aparece al usarla. */
export function stratCard(key: string, side: Side): { name: string; cp: number; timing: string; effect: string } {
  const sm = SM_STRATS.find((s) => s.key === key);
  if (sm) return { name: sm.name, cp: sm.cp, timing: sm.timing, effect: sm.effect };
  if (key === 'contempt')
    return {
      name: 'Armour of Contempt',
      cp: 1,
      timing: L('Fase de Disparo o de Combate del rival, cuando una unidad suya es elegida como blanco', 'Opponent Shooting or Fight phase, when a unit is targeted'),
      effect: L(`Los ataques contra esa unidad empeoran su FP en 1 hasta que la unidad atacante termine. ${battle().commander.defense}.`, `Incoming attacks worsen their AP by 1 until the attacking unit finishes. ${battle().commander.defense}.`),
    };
  if (key === 'reroll' && side === 'E')
    return {
      name: 'Command Re-roll',
      cp: 1,
      timing: L('Justo después de una tirada', 'Right after a roll'),
      effect: L('Repite la tirada: aquí, la carga fallada.', 'Re-roll the dice: here, the failed charge.'),
    };
  const ID: Record<string, string> = { warpcharged: 'warpcharged_engines', ingress: 'rapid_ingress', grenades: 'grenades', reavers: 'reavers_haste', scour: 'scour_and_seize', epic: 'epic_challenge', raiders: 'opportunistic_raiders', obdurate: 'unfailingly_obdurate', counter: 'counter_offensive', reroll: 'command_reroll' };
  const r = RENEGADE_STRATAGEMS.find((s) => s.id === ID[key]);
  return { name: r?.name ?? key, cp: r?.cpCost ?? 1, timing: r?.whenText ?? '', effect: r?.summary ?? '' };
}
