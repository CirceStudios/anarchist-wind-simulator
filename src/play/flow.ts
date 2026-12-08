import { CRUSADE_MAPS, isCrusadeMap } from '../data/crusadeMaps';
// Desarrollo de la partida libre como generadores: cada `yield` es un momento que la
// interfaz enseña (una tirada, una pregunta, un clic en el tablero...). Así el turno
// rival, las decisiones a mitad de acción y los combates se leen como una secuencia.
import type { Lista } from '../data/catalogo/listas';
import { resumenLista } from './formarEjercito';
import { rollD6 } from '../engine/combatEngine';
import { WeaponProfile } from '../types/warhammer';
import { resolveRoll, RollResult } from '../tutorial/dice';
import { attackOdds } from '../tutorial/odds';
import { Arrow, Mood, Pos, Ring } from '../tutorial/scenes';
import { battle, boon, FRIENDLY_TEMPLATES } from './battle';

/** Puntos de cada unidad tuya (las plantillas del creador de ejércitos se crean al empezar la batalla). */
const FRIENDLY_POINTS: Record<string, number> = new Proxy({} as Record<string, number>, { get: (_, id) => (typeof id === 'string' ? FRIENDLY_TEMPLATES[id]?.points : undefined) });
import * as Mi from './missions';
import { afterEnemyMove, afterEnemyShot, armouredImpact, commandStrats, gunshipExtraction, hasContempt, smOptions, SM_STRATS } from './smStrats';
import { emit, tap } from './tap';
import { DEFAULT_SM_DETACHMENTS, Doctrine, DOCTRINE_NAME, DOCTRINE_TEXT, detachmentDoc, doctrineUses, DP_BUDGET, isTacticus, legalDetachments, PLAYABLE_SM } from '../data/codex11';
import {
  applyMortals,
  attack,
  bodyguards,
  canSee,
  canUse,
  chargeBonus,
  chargeNeeded,
  checkDestination,
  checkWipe,
  DIFFICULTY,
  edge,
  engageRange,
  engagedWith,
  expected,
  codex11,
  doctrineOn,
  hasDet,
  fleshmetalChoices,
  smArmy,
  Game,
  hasChaosIcon,
  hasLeader,
  hazard,
  planAttack,
  isEngaged,
  bigGuns,
  isVehicle,
  keywordsOf,
  leaderName,
  members,
  MoveMode,
  moveSquad,
  objectiveOf,
  objectivesHeld,
  other,
  Outcome,
  p2d6,
  Phase,
  PHASE_NAME,
  placeInContact,
  contactSpot,
  pileIn,
  type FormStyle,
  consolidate,
  consolOptions,
  fightersOf,
  chargeLayout,
  resetTurnFlags,
  rollD3,
  ROUNDS,
  Side,
  squadEdge,
  squadModels,
  squadOf,
  inZone,
  terrainPolys,
  unitModels,
  squads,
  statsOf,
  targetOf,
  unitName,
  unitValue,
  updateControl,
  takeArmed,
  useStrat,
  weaponsInRange,
  weaponsOf,
  woundsLeft,
  kindOf,
} from './game';

export type Answer = string | Pos | null | undefined;

export interface Choice {
  id: string;
  label: string;
  hint?: string;
  tone?: 'red' | 'gold' | 'purple' | 'gray';
}

/** Lo que el motor ofrece al comandante DeepSeek en una fase: opciones legales por unidad. */
export interface AiAsk {
  phase: 'MANDO' | 'MOVIMIENTO' | 'DISPARO' | 'CARGA' | 'COMBATE' | 'DESTACAMENTO' | 'DESPLIEGUE';
  strat?: boolean; // paso de estratagemas de la fase: cada "unidad" es una estratagema con opciones usar / guardar
  side?: Side; // 'P' = Circe al mando del Caos (modo película); por defecto, el rival
  note?: string; // instrucciones para esta decisión concreta (cartas de misión, combate, reparto de fuego…)
  units: { id: string; name: string; options: { id: string; label: string }[] }[];
}

export interface Step {
  title?: string;
  aiAsk?: AiAsk; // el rival DeepSeek decide: la interfaz responde con su plan (JSON) y queda en el registro
  vox?: { who: 'circe' | 'cogitador'; text: string }; // película: una de ellas explica su plan por el vox
  say?: string;
  mood?: Mood;
  radio?: string;
  arrows?: Arrow[];
  rings?: Ring[];
  focus?: string[];
  guide?: string | Pos;
  roll?: { result: RollResult; enemy?: boolean; cinematic?: boolean };
  boom?: string;
  choice?: Choice[];
  pickPoint?: { unit: string; max: number; mode: MoveMode };
  pickUnit?: { candidates: string[] };
  free?: boolean; // fase libre: el jugador mueve sus unidades
  sound?: 'pact' | 'scream' | 'victory' | 'defeat';
  intensity?: number; // música: 0 calma · 1 combate
}

export type Flow = Generator<Step, void, Answer>;

// ───────────── el comandante rival (personalidad) ─────────────

function line(k: string): string {
  const c = battle().commander;
  const l = c.lines[k] ?? c.lines.start;
  return `${c.name}: «${l[Math.floor(Math.random() * l.length)]}»`;
}

const boss = () => battle().commander.name;
/** La IA juega sus secundarias (en partidas guardadas con versiones anteriores, no: así no cambia lo ya jugado). */
const aiSec = () => !!battle().cfg.aiSecondaries;

// ───────────── twists que tocan las cargas y el movimiento ─────────────

/** Bloodlust: se carga desde 18" y con 3D6. */
const chargeRange = (g: Game) => (g.ms.twist === 'bloodlust' ? 18 : 12);
const chargeDice = (g: Game) => (g.ms.twist === 'bloodlust' ? 3 : 2);

function p3d6(n: number): number {
  if (n <= 3) return 1;
  if (n > 18) return 0;
  let c = 0;
  for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) for (let d = 1; d <= 6; d++) if (a + b + d >= n) c++;
  return c / 216;
}

export const chargeP = (g: Game, n: number) => (g.ms.twist === 'bloodlust' ? p3d6(n) : p2d6(n));

/** A quién puede disparar una unidad trabada (Point Blank) o null si no está trabada. */
function engagedShooting(g: Game, id: string): string[] | null {
  if (!isEngaged(g, id) || bigGuns(g, id)) return null;
  return g.ms.twist === 'blank' ? engagedWith(g, id) : [];
}

/** Trabada y sin poder disparar (los vehículos y monstruos sí pueden: Big Guns Never Tire). */
const lockedOut = (g: Game, id: string) => isEngaged(g, id) && g.ms.twist !== 'blank' && !bigGuns(g, id);

const busyWithAction = (g: Game, id: string) => g.ms.actions.some((a) => a.unit === id && a.round === g.round);

// ───────────── utilidades ─────────────

const ENGAGE_RINGS = (g: Game, side: Side, r: number, color: Ring['color']): Ring[] => squads(g, side).map((id) => ({ at: id, r, color, dashed: true }));

function damageText(name: string, r: RollResult, o: Outcome, target: string): string {
  if (o.destroyed) return `¡${unitName(target)} DESTRUIDA! ${r.headline}`;
  if (o.leaderKilled) return `¡${leaderName(target)} ELIMINADO! ${r.headline}`;
  if (r.damage === 0) return `${r.headline}. ${name} no consigue nada.`;
  return r.headline;
}

const cinematicFor = (g: Game, target: string, maxDamageGuess: number) => isVehicle(target) || target === 'lord_discordant' || woundsLeft(g, target) <= maxDamageGuess;

function* reactToLoss(g: Game, target: string, o: Outcome): Generator<Step, void, Answer> {
  if (!o.destroyed && !o.leaderKilled) return;
  if (g.units[target].side === 'E') {
    if (o.warlordKilled) {
      g.mood = 'furioso';
      yield { radio: line('leader'), say: `¡Has matado a su señor de la guerra (${leaderName(target)})! Ahora están furiosos: van a lanzarse a por ti.`, mood: 'emocionado' };
    } else if (o.leaderKilled && !o.destroyed) {
      yield { radio: line('leader'), say: `${leaderName(target)} cae, pero su escuadra sigue luchando.`, mood: 'emocionado' };
    } else if (isVehicle(target)) {
      yield { radio: line('vehicle'), mood: 'emocionado', say: 'Era una de sus piezas más duras. ¡Gran golpe!' };
    } else if (Math.random() < 0.6) {
      yield { radio: line('lost'), mood: 'malvado' };
    }
  } else if (o.destroyed) {
    yield { radio: line('kill'), mood: 'preocupado', say: `Hemos perdido a ${unitName(target)}. Su nombre quedará en la crónica.`, sound: 'scream' };
  }
}

/** Pregunta el Pacto Oscuro (solo HERETIC ASTARTES). */
function* askPact(g: Game, id: string): Generator<Step, { pact: 'LETHAL' | 'SUSTAINED' | null; bloodshed: boolean; harbored?: boolean }, Answer> {
  const harbor = members(g, id).find((m) => m.harbored)?.harbored;
  if (harbor) return { pact: harbor, bloodshed: false, harbored: true }; // Harbored Power: sin tirada de pacto
  if (!keywordsOf(id).includes('HERETIC_ASTARTES')) return { pact: null, bloodshed: false };
  const opts: Choice[] = [
    { id: 'none', label: 'Sin pacto', hint: 'seguro, sin bonus', tone: 'gray' },
    { id: 'LETHAL', label: 'Lethal Hits', hint: 'los 6 al impactar hieren solos: contra blindados', tone: 'purple' },
    { id: 'SUSTAINED', label: 'Sustained Hits', hint: 'los 6 al impactar dan otro impacto: contra infantería', tone: 'purple' },
  ];
  const possessed = members(g, id).some((m) => kindOf(m.id) === 'possessed');
  if (possessed && !g.bloodshedUsed) {
    opts.push({ id: 'BLOOD', label: 'Sustained + Unholy Bloodshed', hint: '1 vez por batalla: además, Devastating Wounds (los críticos al herir son mortales)', tone: 'red' });
    // el Bloodshed va con cualquier pacto (partidas antiguas: solo con Sustained)
    if (battle().cfg.bloodAny) opts.push({ id: 'BLOODL', label: 'Lethal + Unholy Bloodshed', hint: '1 vez por batalla: Lethal Hits y además Devastating Wounds', tone: 'red' });
  }
  const ld = statsOf(g.units[id]).leadership;
  const a = yield {
    say: `¿Pacto Oscuro? Ganas un bonus, pero ${codex11() ? 'ANTES de atacar (11ª)' : 'luego'} tiras 2D6 y necesitas ${ld}+ (${Math.round(p2d6(ld) * 100)}%${hasChaosIcon(id) ? ', y el Chaos Icon permite repetir' : ''}). Si fallas: D3 heridas mortales a tu unidad.`,
    mood: 'pensando',
    choice: opts,
    focus: [id],
  };
  if (a === 'BLOOD' || a === 'BLOODL') {
    g.bloodshedUsed = true;
    return { pact: a === 'BLOODL' ? 'LETHAL' : 'SUSTAINED', bloodshed: true };
  }
  return { pact: a === 'LETHAL' || a === 'SUSTAINED' ? a : null, bloodshed: false };
}

function* pactTest(g: Game, id: string): Generator<Step, void, Answer> {
  // Slaanesh: su bendición facilita el test del pacto en 1; su maldición lo dificulta
  const ld = statsOf(g.units[id]).leadership + (g.units[id].side === 'P' ? (boon('s-') ? 1 : 0) - (boon('s+') ? 1 : 0) : 0);
  let r = resolveRoll({ kind: 'pact', needed: ld, rerollWithIcon: hasChaosIcon(id) });
  r.ctx = { kind: 'other', label: 'Pacto Oscuro', unit: id };
  g.stats.pacts.made++;
  emit(g, { k: 'pact', side: g.units[id].side, unit: id });
  // Command Re-roll preparado: repite el test fallado (si no se repitió ya con el Icono)
  if (!r.success && g.cmdArmed && canUse(g, 'P', 'reroll') && !r.rows.some((row) => row.dice.some((d) => d.rerolled))) {
    useStrat(g, 'P', 'reroll');
    g.cmdArmed = false;
    yield { roll: { result: r }, say: 'El pacto falla… pero tenías preparado el COMMAND RE-ROLL (1 PM). ¡Repites el test!', mood: 'emocionado' };
    r = resolveRoll({ kind: 'pact', needed: ld, rerollWithIcon: false });
    r.ctx = { kind: 'other', label: 'Pacto Oscuro · Command Re-roll', unit: id };
  }
  if (r.success) {
    yield { roll: { result: r }, say: 'Los dioses aceptan el pacto. Sin coste.', mood: 'malvado', sound: 'pact' };
    return;
  }
  const n = rollD3();
  g.stats.pacts.failed++;
  g.stats.pacts.selfDamage += n;
  const o = applyMortals(g, id, n);
  yield {
    roll: { result: r, cinematic: true },
    say: `El pacto se cobra su precio: ${n} herida${n > 1 ? 's' : ''} mortal${n > 1 ? 'es' : ''} a ${unitName(id)}.${o.destroyed ? ' ¡Y la unidad no lo soporta!' : ''}`,
    mood: 'preocupado',
    sound: 'pact',
    boom: o.destroyed ? id : undefined,
  };
}

// ───────────── acciones del jugador ─────────────

export interface Action {
  id: string;
  label: string;
  hint?: string;
  tone?: 'red' | 'gold' | 'purple' | 'gray';
}

export function rangedTargets(g: Game, id: string): string[] {
  const all = members(g, id).flatMap((m) => weaponsOf(m, 'RANGED', { all: true }));
  if (!all.length) return [];
  const only = engagedShooting(g, id);
  return squads(g, 'E').filter((t) => (!only || only.includes(t)) && canSee(g, id, t) && weaponsInRange(g, id, t, 'RANGED', { all: true, fleshmetal: 'oblit_hail' }).length > 0);
}

/** Por qué una unidad no puede disparar ahora (para explicárselo al jugador). */
export function whyNoShot(g: Game, id: string): string | null {
  const u = g.units[squadOf(g, id)];
  if (!u || g.phase !== 'DISPARO' || u.side !== 'P') return null;
  if (u.reserve) return 'Está en la Reserva: no puede disparar.';
  if (u.shot) return 'Ya ha disparado en esta fase.';
  if (u.fellBack && !u.pivotal) return 'Se ha retirado del combate este turno: no puede disparar.';
  const sid = squadOf(g, id);
  const ws = members(g, sid).flatMap((m) => weaponsOf(m, 'RANGED', { all: true }));
  if (!ws.length) return 'No tiene armas de disparo.';
  if (rangedTargets(g, sid).length) return null;
  if (engagedShooting(g, sid) !== null) return 'Está trabada en combate y no puede disparar a quien la traba.';
  const foes = squads(g, 'E');
  const inRange = foes.filter((t) => weaponsInRange(g, sid, t, 'RANGED', { all: true, fleshmetal: 'oblit_hail' }).length > 0);
  if (inRange.length)
    return g.cfg.coverLOS
      ? `Tiene a alcance a ${inRange.map(unitName).join(', ')}, pero sin LÍNEA DE VISIÓN: hay una cobertura en medio y nadie tiene la peana en ella. Muévela en tu próxima fase de Movimiento para verlos, o pégala a esa cobertura (encima o tocándola): desde ahí se asoma y dispara… y también la ven.`
      : `Tiene a alcance a ${inRange.map(unitName).join(', ')}, pero sin LÍNEA DE VISIÓN: las ruinas los tapan. Muévela en tu próxima fase de Movimiento para verlos (o mete a la infantería DENTRO de una ruina: desde dentro se ve y dispara).`;
  const max = Math.max(...ws.map((w) => w.rangeInches));
  // se mide desde quien lleva el arma de más alcance (p. ej. el líder unido, que puede ir detrás)
  const bearer = members(g, sid).find((m) => weaponsOf(m, 'RANGED', { all: true }).some((w) => w.rangeInches === max)) ?? u;
  const near = foes.map((t) => ({ t, d: edge(unitModels(bearer), squadModels(g, t)) })).sort((a, b) => a.d - b.d)[0];
  return near
    ? `Ningún enemigo a alcance: su arma de más alcance llega a ${max}"${bearer.id !== sid ? ` (la lleva ${bearer.name})` : ''} y el enemigo más cercano (${unitName(near.t)}) está a ${near.d.toFixed(1)}".`
    : 'No hay enemigos sobre la mesa.';
}

/** Puntos de una unidad (Rapid Escalation: máximo 400). */
function unitPoints(g: Game, id: string): number {
  return members(g, id).reduce((s, m) => s + (FRIENDLY_POINTS[m.id] ?? 100), 0);
}
function escalationLeft(g: Game): number {
  const used = Object.values(g.units)
    .filter((u) => u.side === 'P' && u.escalated)
    .reduce((s, u) => s + (FRIENDLY_POINTS[u.id] ?? 100), 0);
  return 400 - used;
}

function opstrikeTargets(g: Game, id: string): string[] {
  return squads(g, 'E').filter((t) => !isEngaged(g, t) && canSee(g, id, t) && squadEdge(g, id, t) <= 6);
}

export function actionsFor(g: Game, sel: string): Action[] {
  if (g.turn !== 'P') return [];
  const id = squadOf(g, sel);
  const u = g.units[id];
  if (!u || u.side !== 'P' || u.alive <= 0) return [];
  // 2 contra 2: en tus fases, las unidades de Circe solo las mueve ella
  if (duoOwns(id) && !circeActing && (g.phase === 'MOVIMIENTO' || g.phase === 'DISPARO' || g.phase === 'CARGA')) return [];
  const out: Action[] = [];
  const M = statsOf(u).movement;
  const deepStriker = keywordsOf(id).includes('DEEP_STRIKE');
  if (g.phase === 'DESPLIEGUE') {
    if (u.reserve) {
      out.push({ id: 'deploy', label: '📍 Desplegar en la mesa', hint: 'colócala en tu zona' });
    } else {
      out.push({ id: 'deploy', label: '📍 Recolocar', hint: 'en cualquier sitio de tu zona de despliegue' });
      if (deepStriker) out.push({ id: 'reserve', label: '☄ Dejar en Reserva', hint: 'llegará por Deep Strike desde la ronda 2', tone: 'purple' });
    }
    return out;
  }
  const chStrat = g.ms.challenger.P && g.ms.chUse.P === 'strat' && !g.ms.chStratUsed.P ? Mi.CHALLENGERS[g.ms.challenger.P].stratKey : undefined;
  if (g.phase === 'MOVIMIENTO') {
    if (u.reserve) {
      const escalation = g.round === 1 && g.ms.twist === 'escalation' && escalationLeft(g) >= unitPoints(g, id);
      if (g.round >= 2 && deepStriker) out.push({ id: 'deep', label: '☄ Deep Strike', hint: 'cae a más de 9" de cualquier enemigo', tone: 'purple' });
      if ((g.round >= 2 && !deepStriker) || escalation) {
        out.push({
          id: 'edge',
          label: '🚩 Entrar por un borde',
          hint: `Reserva Estratégica: entera a 6" de un borde, fuera de la zona rival y a más de 9" de enemigos${escalation ? ' (Rapid Escalation)' : ''}`,
          tone: 'purple',
        });
      }
      return out;
    }
    if (chStrat === 'pivotal' && !u.pivotal)
      out.push({ id: 'ch:pivotal', label: '🃏 Pivotal Moment (0 PM)', hint: 'carta Challenger: esta unidad podrá disparar y cargar aunque avance o retroceda', tone: 'gold' });
    if (u.moved) return out;
    if (chStrat === 'haste' && !isEngaged(g, id)) out.push({ id: 'ch:haste', label: `🃏 Great Haste (0 PM): ${M}" + D6`, hint: 'carta Challenger: movimiento normal con D6" extra', tone: 'gold' });
    if (isEngaged(g, id)) {
      out.push({ id: 'fallback', label: `↩ Retroceder (${M}")`, hint: 'sales del combate, pero ya no podrás disparar ni cargar', tone: 'gray' });
      return out;
    }
    out.push({ id: 'move', label: `➜ Mover (${M}")`, hint: 'podrás disparar y cargar' });
    out.push({
      id: 'advance',
      label: g.ms.twist === 'octane' ? `⇶ Avanzar (${M + 6}" fijos, High Octane)` : id === 'lord_discordant' ? `⇶ Avanzar (${M}" + D6 o +6" con PM)` : `⇶ Avanzar (${M}" + D6)`,
      hint: u.pivotal ? 'más lejos; con Pivotal Moment aún podrá disparar y cargar' : "más lejos, pero no podrás cargar (salvo Reavers' Haste)",
      tone: 'gold',
    });
  }
  if (g.phase === 'DISPARO' && !u.reserve) {
    if (id === 'lord_discordant' && !g.usedTurn.includes('spirits')) {
      const veh = squads(g, 'E').filter((t) => keywordsOf(t).includes('VEHICLE') && squadEdge(g, id, t) <= 12);
      if (veh.length) out.push({ id: 'spirits', label: '⚡ Corrupt Machine Spirits', hint: 'mortales a un vehículo a 12" y lo marca (Spirit Thief)', tone: 'purple' });
    }
    const trabada = engagedShooting(g, id);
    if (!u.shot && (!u.fellBack || u.pivotal) && (trabada === null || trabada.length > 0)) {
      if (rangedTargets(g, id).length)
        out.push({ id: 'shoot', label: '🎯 Disparar', hint: trabada ? 'Point Blank: solo contra quien te traba, sin armas [BLAST]' : bigGuns(g, id) && isEngaged(g, id) ? 'Big Guns Never Tire: dispara aunque esté trabado, con −1 al impactar' : 'arma por arma, cada una a su blanco' });
    }
    if (!u.shot && !u.fellBack && !isEngaged(g, id)) {
      const gren = members(g, id).some((m) => keywordsOf(m.id).includes('GRENADES'));
      if (gren && canUse(g, 'P', 'grenades') && squads(g, 'E').some((t) => canSee(g, id, t) && squadEdge(g, id, t) <= 8)) {
        out.push({ id: 'grenades', label: '💣 Granadas (1 PM)', hint: '6D6: cada 4+ es una herida mortal', tone: 'red' });
      }
      if (chStrat === 'focus' && !u.focus) out.push({ id: 'ch:focus', label: '🃏 Renewed Focus (0 PM)', hint: 'carta Challenger: repite los 1 al impactar y al herir en esta fase', tone: 'gold' });
      if (chStrat === 'harbored' && !u.harbored)
        out.push({ id: 'ch:harbored', label: '🃏 Harbored Power (0 PM)', hint: 'carta Challenger: Lethal o Sustained sin pacto, pero todas sus armas son Hazardous', tone: 'gold' });
      if (chStrat === 'opstrike' && opstrikeTargets(g, id).length)
        out.push({ id: 'ch:opstrike', label: '🃏 Opportunistic Strike (0 PM)', hint: 'carta Challenger: 6D6 contra un enemigo a 6", cada 4+ es una mortal', tone: 'gold' });
      for (const off of Mi.actionOffers(g, id, 'P')) out.push({ id: `mis:${off.key}:${off.obj ?? ''}:${off.area ?? ''}`, label: off.label, hint: off.hint, tone: 'purple' });
    }
    if (!isEngaged(g, id) && chStrat === 'burst')
      out.push({ id: 'ch:burst', label: '🃏 Burst of Speed (0 PM): mover D6"', hint: 'carta Challenger: al final del disparo; luego ya no dispara', tone: 'gold' });
    if (!isEngaged(g, id) && chStrat === 'retreat' && !isVehicle(id))
      out.push({ id: 'ch:retreat', label: '🃏 Strategic Retreat (0 PM)', hint: 'carta Challenger: vuelve a la Reserva y entra luego por un borde', tone: 'gold' });
  }
  if (g.phase === 'CARGA' && !u.reserve && !u.charged && (!u.fellBack || u.pivotal) && !isEngaged(g, id) && !busyWithAction(g, id)) {
    const near = squads(g, 'E').filter((t) => squadEdge(g, id, t) <= chargeRange(g));
    if (near.length) {
      if (!u.advanced || u.pivotal) out.push({ id: 'charge', label: `⚔ Cargar (${chargeDice(g)}D6)`, tone: 'red' });
      else if (canUse(g, 'P', 'reavers')) out.push({ id: 'charge', label: "⚔ Cargar con Reavers' Haste (1 PM)", hint: 'permite cargar tras avanzar', tone: 'red' });
    }
  }
  return out;
}

export function runAction(g: Game, sel: string, action: string): Flow {
  const id = squadOf(g, sel);
  switch (action) {
    case 'move':
    case 'advance':
    case 'fallback':
      return moveFlow(g, id, action);
    case 'deep':
      return deepFlow(g, id);
    case 'deploy':
      return deployFlow(g, id);
    case 'reserve':
      return (function* (): Flow {
        g.units[id].reserve = true;
        updateControl(g);
      })();
    case 'shoot':
      return shootFlow(g, id);
    case 'grenades':
      return grenadesFlow(g, id);
    case 'spirits':
      return spiritsFlow(g, id);
    case 'charge':
      return chargeFlow(g, id);
    case 'edge':
      return deepFlow(g, id, 'edge');
  }
  if (action.startsWith('mis:')) return missionActionFlow(g, id, action);
  if (action.startsWith('ch:')) return challengerStratFlow(g, id, action.slice(3));
  return (function* () {})();
}

function* pickDestination(g: Game, id: string, max: number, mode: MoveMode, say: string, extra: Partial<Step> = {}): Generator<Step, boolean, Answer> {
  let msg = say;
  for (;;) {
    const ans = yield { ...extra, say: msg, pickPoint: { unit: id, max, mode }, focus: [id], guide: id, mood: 'pensando' };
    if (!ans || typeof ans === 'string') return false;
    const err = checkDestination(g, id, ans, max, mode);
    if (!err) {
      moveSquad(g, id, ans, mode);
      return true;
    }
    msg = `✋ ${err} Prueba otro sitio.`;
  }
}

/** Mark of the Hound (Master of Executions): su unidad hace Scouts 6" antes de la ronda 1. */
function* scoutMoves(g: Game): Flow {
  const moe = g.units.master_of_executions;
  if (!moe || moe.alive <= 0 || moe.reserve) return;
  const id = squadOf(g, moe.id);
  const head = g.units[id];
  if (!head || head.reserve || head.x < 0) return;
  g.phase = 'DESPLIEGUE';
  const a = yield {
    title: 'Pre-batalla · Scouts 6"',
    say: `MARK OF THE HOUND: el Master of Executions olfatea la presa. ${unitName(id)} puede hacer un movimiento Scouts de hasta 6" antes de la ronda 1 (tiene que acabar a más de 9" de cualquier enemigo). Ideal para plantarse en Tierra de Nadie o tras una ruina.`,
    choice: [
      { id: 'yes', label: 'Mover 6" (Scouts)', tone: 'red' },
      { id: 'no', label: 'Quedarse donde está', tone: 'gray' },
    ],
    focus: [id],
    rings: [{ at: id, r: 6, color: 'green', label: '6"', dashed: true }],
    mood: 'malvado',
  };
  if (a !== 'yes') return;
  const ok = yield* pickDestination(g, id, 6, 'scout', `Scouts: haz clic donde quieras dejar a ${unitName(id)} (hasta 6", a más de 9" del enemigo). Escape para cancelar.`);
  if (ok) {
    updateControl(g);
    yield { say: `${unitName(id)} se adelanta entre las ruinas antes de que suene el primer disparo.`, focus: [id], mood: 'emocionado' };
  }
}

function* deployFlow(g: Game, id: string): Flow {
  const u = g.units[id];
  const wasReserve = u.reserve;
  if (wasReserve) {
    // fuera de la mesa no tiene posición: se coloca primero en un punto neutro de su zona
    u.reserve = false;
    u.x = -50;
    u.y = -50;
  }
  const ok = yield* pickDestination(g, id, 99, 'deploy', `¿Dónde despliegas a ${unitName(id)}? Haz clic dentro de tu zona (la franja roja).`);
  if (!ok && wasReserve) u.reserve = true;
  updateControl(g);
}

function* moveFlow(g: Game, id: string, mode: 'move' | 'advance' | 'fallback'): Flow {
  const u = g.units[id];
  const M = statsOf(u).movement;
  let max = M;
  let roll: RollResult | undefined;
  if (mode === 'advance') {
    let fixed = false;
    if (g.ms.twist === 'octane') {
      max = M + 6;
      fixed = true;
    }
    if (!fixed && id === 'lord_discordant' && canUse(g, 'P', 'warpcharged')) {
      const a = takeArmed(g, 'warpcharged')
        ? 'yes'
        : yield {
            say: 'Vas a avanzar con el Lord Discordant. ¿Usas WARPCHARGED ENGINES (1 PM) para sumar +6" seguros en vez de tirar el dado?',
            choice: [
              { id: 'yes', label: `Warpcharged Engines (1 PM): ${M + 6}" fijos`, tone: 'purple' },
              { id: 'no', label: 'Tirar 1D6 (gratis)', tone: 'gray' },
            ],
            focus: [id],
          };
      if (a === 'yes') {
        useStrat(g, 'P', 'warpcharged');
        max = M + 6;
        fixed = true;
      }
    }
    if (!fixed) {
      const bonus = members(g, id).some((m) => kindOf(m.id) === 'master_of_possession') ? 1 : 0;
      roll = resolveRoll({ kind: 'advance', baseMove: M, bonus });
      max = roll.total ?? M;
    }
    for (const m of members(g, id)) m.advanced = true;
  }
  const verb = mode === 'fallback' ? 'Retrocede' : mode === 'advance' ? 'Avanza' : 'Mueve';
  const ok = yield* pickDestination(
    g,
    id,
    max,
    mode,
    `${verb} hasta ${max}": haz clic en el tablero donde quieras dejar a ${unitName(id)} (el círculo marca el alcance). ${mode === 'advance' ? 'Si cancelas, se queda quieta pero cuenta como que ha avanzado.' : ''}`,
    roll ? { roll: { result: roll } } : {},
  );
  if (!ok && mode !== 'advance') return;
  for (const m of members(g, id)) {
    m.moved = true;
    if (mode === 'fallback') m.fellBack = true;
  }
}

function* deepFlow(g: Game, id: string, mode: 'deep' | 'edge' = 'deep'): Flow {
  const wasRound1 = g.round === 1;
  for (const m of members(g, id)) {
    // fuera de la mesa no tiene posición útil: parte de un punto neutro
    if (m.reserve) {
      m.x = -50;
      m.y = -50;
    }
  }
  const ok = yield* pickDestination(
    g,
    id,
    99,
    mode,
    mode === 'deep'
      ? `¿Dónde caen los ${unitName(id)}? En cualquier sitio a MÁS de 9" de todos los enemigos (los círculos rojos son zona prohibida).`
      : `¿Por dónde entran los ${unitName(id)}? Haz clic ENTERA a 6" o menos de un borde, fuera de la zona rival y a más de 9" de los enemigos.`,
    { rings: ENGAGE_RINGS(g, 'E', 9, 'red') },
  );
  if (!ok) return;
  for (const m of members(g, id)) {
    m.reserve = false;
    m.moved = true;
    if (wasRound1) m.escalated = true;
  }
  updateControl(g);
}

/** Acción de misión (primaria, secundaria o Challenger). */
function* missionActionFlow(g: Game, id: string, action: string): Flow {
  const [, key, obj, area] = action.split(':');
  const off = Mi.actionOffers(g, id, 'P').find((o) => o.key === key && (o.obj ?? '') === obj && (o.area ?? '') === area);
  if (!off) return;
  const txt = Mi.startAction(g, 'P', id, off);
  yield { title: 'Acción', say: txt, focus: [id], guide: obj || id, mood: 'malvado' };
}

/** Estratagemas de las cartas Challenger. */
function* challengerStratFlow(g: Game, id: string, key: string): Flow {
  const used = () => {
    g.ms.chStratUsed.P = true;
  };
  const u = g.units[id];
  switch (key) {
    case 'pivotal':
      used();
      for (const m of members(g, id)) m.pivotal = true;
      yield { title: 'Pivotal Moment', say: `${unitName(id)} podrá disparar y cargar este turno aunque avance o retroceda.`, focus: [id], mood: 'malvado' };
      return;
    case 'haste': {
      const d = rollD6();
      used();
      const max = statsOf(u).movement + d;
      const ok = yield* pickDestination(g, id, max, 'move', `GREAT HASTE: sacas un ${d}. Mueve hasta ${max}" (es un movimiento normal: luego puede disparar y cargar).`);
      for (const m of members(g, id)) m.moved = ok || m.moved;
      return;
    }
    case 'focus':
      used();
      for (const m of members(g, id)) m.focus = true;
      yield { title: 'Renewed Focus', say: `${unitName(id)} repite los 1 al impactar y al herir en esta fase. ¡Ahora dispara!`, focus: [id], mood: 'malvado' };
      return;
    case 'harbored': {
      const a = yield {
        title: 'Harbored Power',
        say: 'HARBORED POWER: tus armas ganan Lethal o Sustained Hits SIN tirada de pacto, pero todas son [HAZARDOUS]: tras disparar, cada 1 en un D6 por arma te cuesta una miniatura.',
        choice: [
          { id: 'LETHAL', label: 'Lethal Hits', tone: 'purple' },
          { id: 'SUSTAINED', label: 'Sustained Hits', tone: 'purple' },
          { id: 'no', label: 'Mejor no', tone: 'gray' },
        ],
      };
      if (a !== 'LETHAL' && a !== 'SUSTAINED') return;
      used();
      for (const m of members(g, id)) m.harbored = a;
      return;
    }
    case 'opstrike': {
      const cands = opstrikeTargets(g, id);
      const t = yield { say: 'OPPORTUNISTIC STRIKE: ¿contra quién? (a 6" y visible)', pickUnit: { candidates: cands }, focus: [id, ...cands] };
      if (typeof t !== 'string' || !cands.includes(t)) return;
      used();
      const result = resolveRoll({ kind: 'grenades', target: targetOf(g, t) });
      result.ctx = { kind: 'other', label: 'Opportunistic Strike', unit: id, target: t };
      const outcome = applyMortals(g, t, result.damage, id);
      yield {
        roll: { result },
        say: `${result.headline}.${outcome.destroyed ? ` ¡${unitName(t)} eliminada!` : ''}`,
        arrows: [{ from: id, to: t, kind: 'shoot' }],
        boom: outcome.destroyed ? t : undefined,
        mood: 'malvado',
      };
      yield* reactToLoss(g, t, outcome);
      checkWipe(g);
      return;
    }
    case 'burst': {
      const d = rollD6();
      used();
      const ok = yield* pickDestination(g, id, d, 'move', `BURST OF SPEED: sacas un ${d}. Mueve hasta ${d}". Después ya no podrá disparar.`);
      if (ok) for (const m of members(g, id)) m.shot = true;
      return;
    }
    case 'retreat':
      used();
      Mi.cancelActionsOf(g, id);
      for (const m of members(g, id)) m.reserve = true;
      updateControl(g);
      yield {
        title: 'Strategic Retreat',
        say: `${unitName(id)} vuelve a la Reserva. En tu próxima Fase de Movimiento podrá entrar por un borde (si no lo hace antes del final de la ronda 3... se pierde).`,
        mood: 'pensando',
      };
      return;
  }
}

function weaponLabel(w: WeaponProfile): string {
  const n = w.countInUnit > 1 ? `${w.countInUnit}× ` : '';
  const name = w.name.replace(/\s*\(×\d+\)/, '');
  return `${n}${name}`;
}

function weaponStats(w: WeaponProfile): string {
  return `${w.rangeInches}" · A${w.attacks} · ${w.skill ? `${w.skill}+` : 'impacta solo'} · F${w.strength} · FP${w.ap} · D${w.damage}${w.abilities.includes('HAZARDOUS') ? ' · ⚠ Hazardous' : ''}${w.abilities.includes('MELTA_2') ? ' · Melta 2' : ''}${w.abilities.includes('PRECISION') ? ' · Precision' : ''}`;
}

/** Tirada de Hazardous: un dado por miniatura que disparó; cada 1 le cuesta caro. */
function* hazardousCheck(g: Game, owner: string, w: WeaponProfile): Generator<Step, void, Answer> {
  const dice = Array.from({ length: w.countInUnit }, () => rollD6());
  const fails = dice.filter((d) => d === 1).length;
  const result: RollResult = {
    rows: [{ label: 'Hazardous', hint: 'un dado por arma: cada 1 mata a quien la dispara (3 mortales si es un personaje)', dice: dice.map((v) => ({ value: v, ok: v !== 1 })) }],
    headline: fails ? `${fails} arma${fails > 1 ? 's' : ''} revienta${fails > 1 ? 'n' : ''} en la cara de quien dispara` : 'El plasma aguanta... esta vez.',
    success: fails === 0,
    damage: 0,
    modelsKilled: fails,
    ctx: { kind: 'other', label: `Hazardous · ${w.name}`, unit: owner },
  };
  const o = fails ? hazard(g, owner, fails) : null;
  yield {
    title: '⚠ Hazardous',
    roll: { result, cinematic: true },
    say: fails
      ? `La sobrecarga se cobra su precio: ${unitName(owner)} pierde ${g.units[owner].max === 1 ? `${3 * fails} heridas` : `${fails} miniatura${fails > 1 ? 's' : ''}`}.`
      : 'Sobrecarga sin consecuencias. ¡Ha merecido la pena!',
    mood: fails ? 'preocupado' : 'emocionado',
    boom: o?.destroyed ? owner : undefined,
  };
}

/** Disparo por tipo de arma: cada perfil elige su propio blanco y se tira por separado. */
function* shootFlow(g: Game, id: string): Flow {
  let fleshmetal: string | undefined;
  if (id === 'obliterators') {
    const a = yield {
      say: 'Los Obliterators eligen qué arma forjan con su carne en este disparo:',
      choice: fleshmetalChoices().map((f) => ({ id: f.id, label: f.label, hint: f.hint, tone: 'purple' as const })),
      focus: [id],
    };
    if (typeof a !== 'string') return;
    fleshmetal = a;
  }
  const entries = members(g, id).flatMap((m) => weaponsOf(m, 'RANGED', { fleshmetal, all: true }).map((w) => ({ w, owner: m.id })));
  const groupOf = (w: WeaponProfile) => w.optionGroup ?? w.id;
  const fired = new Set<string>();
  let pact: PactChoice | null = null;
  let contemptOn: string | null = null; // Armour of Contempt protege solo a esa unidad
  const opts = { fleshmetal, all: true };
  const only = engagedShooting(g, id);
  const targetsFor = (wid: string) => squads(g, 'E').filter((t) => (!only || only.includes(t)) && canSee(g, id, t) && weaponsInRange(g, id, t, 'RANGED', opts).some((w) => w.id === wid));

  for (;;) {
    const ready = entries.filter((e) => !fired.has(groupOf(e.w)) && targetsFor(e.w.id).length > 0);
    if (!ready.length) break;
    // 1 · ¿qué arma?
    let pick: (typeof entries)[number];
    if (ready.length === 1 && fired.size === 0) pick = ready[0];
    else {
      const choice: Choice[] = ready.map(({ w }) => {
        const best = targetsFor(w.id)
          .map((t) => ({ t, e: expected(g, id, t, 'RANGED', { ...opts, only: [w.id], allWeapons: true, ...(pact ?? {}) }, 20) }))
          .sort((x, y) => y.e.dmg - x.e.dmg)[0];
        return {
          id: w.id,
          label: `🎯 ${weaponLabel(w)}`,
          hint: `${weaponStats(w)} · mejor blanco: ${unitName(best.t)} (~${best.e.dmg.toFixed(1)})`,
          tone: w.abilities.includes('HAZARDOUS') ? ('gold' as const) : ('red' as const),
        };
      });
      choice.push({ id: 'stop', label: fired.size ? 'No disparar el resto' : 'Cancelar', tone: 'gray' });
      const a = yield {
        say: fired.size
          ? 'Te quedan armas por disparar. Cada una puede ir a un blanco distinto.'
          : `Cada tipo de arma se dispara por separado y elige su propio blanco.${ready.some((e) => e.w.abilities.includes('HAZARDOUS')) ? ' El plasma puede ir en modo estándar o en SOBRECARGA (más fuerte, pero Hazardous: cada 1 mata a quien dispara).' : ''} ¿Con cuál empiezas?`,
        choice,
        focus: [id],
        mood: 'pensando',
      };
      if (typeof a !== 'string' || a === 'stop') break;
      pick = ready.find((e) => e.w.id === a)!;
    }
    const { w: weapon, owner } = pick;
    const wid = weapon.id;
    // 2 · ¿a quién?
    const cands = targetsFor(wid);
    const hints = cands
      .map((t) => {
        const e = expected(g, id, t, 'RANGED', { ...opts, only: [wid], allWeapons: true, ...(pact ?? {}) });
        return `${unitName(t)} ~${e.dmg.toFixed(1)}${e.killChance > 0.05 ? ` (${Math.round(e.killChance * 100)}% de rematarla)` : ''}`;
      })
      .join(' · ');
    curShot = { unit: id, group: groupOf(weapon) };
    const t = yield { say: `${weaponLabel(weapon)} (${weaponStats(weapon)}). Elige blanco: ${hints}.`, pickUnit: { candidates: cands }, focus: [id, ...cands], mood: 'pensando' };
    curShot = null;
    if (typeof t !== 'string' || !cands.includes(t)) {
      if (ready.length === 1 && fired.size === 0) return;
      continue;
    }
    // 3 · Precision contra líderes
    let precision = false;
    if (weapon.abilities.includes('PRECISION') && hasLeader(g.units[t]) && bodyguards(g.units[t]) > 0) {
      const a = yield {
        say: `${weaponLabel(weapon)} tiene PRECISION: puede apuntar directamente a ${leaderName(t)} saltándose a los guardaespaldas.`,
        choice: [
          { id: 'leader', label: `A por ${leaderName(t)}`, tone: 'red' },
          { id: 'squad', label: 'A la escuadra', tone: 'gray' },
        ],
      };
      precision = a === 'leader';
    }
    // 4 · el Pacto Oscuro se decide una vez, al empezar a disparar
    if (!pact) {
      pact = yield* askPact(g, id);
      // 11ª: el chequeo del pacto va antes de atacar (las mortales pueden quitar tiradores)
      if (codex11() && pact.pact && !pact.harbored) {
        yield* pactTest(g, id);
        if (g.units[id].alive <= 0 || checkWipe(g)) return;
        if (!weaponsInRange(g, id, t, 'RANGED', opts).some((w) => w.id === wid)) continue;
      }
    }
    let newContempt = false;
    const saysC = canUse(g, 'E', 'contempt') ? aiSays(g, 'E', 'contempt') : null;
    if (!contemptOn && hasContempt(g) && canUse(g, 'E', 'contempt') && (saysC === false ? false : expected(g, id, t, 'RANGED', { ...pact, ...opts, only: [wid], allWeapons: true }, 16).dmg >= (saysC ? 1 : Math.min(5, woundsLeft(g, t) * 0.5)))) {
      useStrat(g, 'E', 'contempt');
      contemptOn = t;
      newContempt = true;
    }
    fired.add(groupOf(weapon));
    for (const m of members(g, id)) m.shot = true;
    const before = woundsLeft(g, t);
    const { plan, result, outcome } = attack(g, id, t, 'RANGED', { ...pact, apPenalty: contemptOn === t, fleshmetal, only: [wid], precision, allWeapons: true });
    yield {
      title: `${unitName(id)}: ${weaponLabel(weapon)}`,
      roll: { result, cinematic: cinematicFor(g, t, 0) || outcome.destroyed || outcome.leaderKilled || before <= 6 },
      say: `${damageText(unitName(id), result, outcome, t)}${plan.notes.length ? `\nModificadores: ${plan.notes.join(' · ')}.` : ''}`,
      radio: newContempt ? `${boss()}: «¡${battle().commander.defense}!» (su FP empeora en 1 contra esa unidad)` : undefined,
      arrows: [{ from: id, to: t, kind: 'shoot' }],
      focus: [id, t],
      boom: outcome.destroyed ? t : undefined,
      mood: outcome.destroyed ? 'emocionado' : result.damage > 0 ? 'feliz' : 'preocupado',
    };
    yield* reactToLoss(g, t, outcome);
    if (weapon.abilities.includes('HAZARDOUS') || pact.harbored) yield* hazardousCheck(g, owner, weapon);
    if (checkWipe(g)) return;
  }
  if (!codex11() && pact?.pact && !pact.harbored && g.units[id].alive > 0) yield* pactTest(g, id);
  checkWipe(g);
}

function* grenadesFlow(g: Game, id: string): Flow {
  const cands = squads(g, 'E').filter((t) => canSee(g, id, t) && squadEdge(g, id, t) <= 8);
  const t = yield { say: '¿A quién lanzas las GRANADAS? (a 8" o menos y visible)', pickUnit: { candidates: cands }, focus: [id, ...cands] };
  if (typeof t !== 'string' || !cands.includes(t)) return;
  useStrat(g, 'P', 'grenades');
  const result = resolveRoll({ kind: 'grenades', target: targetOf(g, t) });
  result.ctx = { kind: 'other', label: 'Granadas', unit: id, target: t };
  const outcome = applyMortals(g, t, result.damage, id);
  for (const m of members(g, id)) m.shot = true;
  yield {
    roll: { result },
    say: `${result.headline}.${outcome.destroyed ? ` ¡${unitName(t)} eliminada!` : ' Las mortales se saltan la armadura.'} Esta unidad ya no puede disparar en esta fase.`,
    arrows: [{ from: id, to: t, kind: 'shoot' }],
    boom: outcome.destroyed ? t : undefined,
    mood: 'malvado',
  };
  yield* reactToLoss(g, t, outcome);
  checkWipe(g);
}

function* spiritsFlow(g: Game, id: string): Flow {
  const cands = squads(g, 'E').filter((t) => keywordsOf(t).includes('VEHICLE') && squadEdge(g, id, t) <= 12);
  const t = cands.length === 1 ? cands[0] : yield { say: '¿Qué vehículo corrompes?', pickUnit: { candidates: cands } };
  if (typeof t !== 'string') return;
  g.usedTurn.push('spirits');
  const result = resolveRoll({ kind: 'machineSpirits', target: targetOf(g, t) });
  result.ctx = { kind: 'other', label: 'Machine Spirits', unit: id, target: t };
  const outcome = applyMortals(g, t, result.damage, id);
  g.marked = t;
  yield {
    roll: { result, cinematic: true },
    say: `${result.headline}. Y SPIRIT THIEF lo marca: todo tu ejército repite los 1 al herirlo. Ahora, a por él.`,
    arrows: [{ from: id, to: t, kind: 'shoot' }],
    rings: [{ at: id, r: 12, color: 'purple', label: '12"', dashed: true }],
    boom: outcome.destroyed ? t : undefined,
    mood: 'malvado',
  };
  yield* reactToLoss(g, t, outcome);
  checkWipe(g);
}

function* chargeRoll(g: Game, side: Side, id: string, t: string, haste: boolean): Generator<Step, boolean, Answer> {
  const needed = chargeNeeded(g, id, t);
  const { bonus, why } = chargeBonus(g, id, t, haste);
  const p = chargeP(g, needed - bonus);
  const cinematic = p < 0.8;
  const dice = chargeDice(g);
  const distance = squadEdge(g, id, t);
  const chargeCtx = { kind: 'charge' as const, attacker: id, defender: t, needed, bonus, why, dice, p, distance };
  let r = resolveRoll({ kind: 'charge', bonus, needed, noAutoReroll: true, dice });
  r.ctx = chargeCtx;
  const mine = side === 'P';
  yield {
    title: cinematic ? '¡Tirada decisiva!' : undefined,
    roll: { result: r, enemy: !mine, cinematic },
    say: `${unitName(id)} carga contra ${unitName(t)}: está a ${squadEdge(g, id, t).toFixed(1)}", así que hace falta ${needed}" o más${why.length ? ` (${why.join(', ')})` : ''}. Probabilidad: ${Math.round(p * 100)}%. ${r.headline}`,
    arrows: [{ from: id, to: t, kind: 'charge' }],
    focus: [id, t],
    mood: r.success === mine ? 'emocionado' : 'preocupado',
  };
  if (!r.success) {
    let reroll = false;
    if (mine && g.cmdArmed && canUse(g, 'P', 'reroll')) {
      reroll = true; // lo tenías preparado desde el menú de estratagemas
      g.cmdArmed = false;
    } else if (mine && canUse(g, 'P', 'reroll')) {
      const a = yield {
        say: `Falla con ${r.total}". ¿Gastas COMMAND RE-ROLL (1 PM) para repetir los ${dice}D6? Te quedan ${g.cp.P} PM.`,
        choice: [
          { id: 'yes', label: 'Command Re-roll (1 PM)', tone: 'gold' },
          { id: 'no', label: 'Aceptar el fallo', tone: 'gray' },
        ],
        mood: 'pensando',
      };
      reroll = a === 'yes';
    } else if (!mine && canUse(g, 'E', 'reroll') && (aiSays(g, 'E', 'reroll') ?? needed - bonus <= 9)) {
      reroll = true;
    }
    if (reroll) {
      useStrat(g, side, 'reroll');
      r = resolveRoll({ kind: 'charge', bonus, needed, noAutoReroll: true, dice });
      r.ctx = chargeCtx;
      yield {
        title: '¡Repetición!',
        roll: { result: r, enemy: !mine, cinematic: true },
        say: `${mine ? 'Repites' : `${boss()} repite con Command Re-roll`}: ${r.headline}`,
        arrows: [{ from: id, to: t, kind: 'charge' }],
        mood: r.success === mine ? 'emocionado' : 'preocupado',
      };
    }
  }
  if (r.success && battle().cfg.chargeWrap) {
    // hay que acabar trabado con el blanco: si no queda ningún hueco al alcance, la carga falla y no se mueve
    const spot = contactSpot(g, id, t, r.total ?? Infinity);
    const free = battle().cfg.freeForm && !!chargeLayout(g, id, t, r.total ?? Infinity);
    if (!free && edge(squadModels(g, id, spot), squadModels(g, t)) > engageRange() + 0.05) {
      r = { ...r, success: false };
      yield { say: `${unitName(id)} llega con ${r.total}", pero no queda ningún hueco libre junto a ${unitName(t)} a su alcance: la carga falla y se queda donde estaba.`, focus: [id, t], mood: mine ? 'preocupado' : 'emocionado' };
    }
  }
  g.stats.charges.push({ unit: id, target: t, p, ok: !!r.success, round: g.round, side });
  emit(g, { k: 'charge', side, unit: id, target: t, p, ok: !!r.success });
  if (r.success) {
    Mi.cancelActionsOf(g, id);
    placeInContact(g, id, t, r.total ?? Infinity);
    for (const m of members(g, id)) m.charged = true;
    const n = mine ? null : armouredImpact(g, id, rollD6);
    if (n !== null) {
      const out = n > 0 ? applyMortals(g, t, n, id) : null;
      yield {
        title: `${voice()} · Armoured Impact`,
        say: `ARMOURED IMPACT: ${unitName(id)} embiste al llegar. ${n > 0 ? `${n} herida${n === 1 ? '' : 's'} mortal${n === 1 ? '' : 'es'} a ${unitName(t)}.` : `No hace daño (ningún 3+).`}`,
        focus: [id, t],
        boom: out?.destroyed ? t : undefined,
        mood: n > 0 ? 'preocupado' : 'emocionado',
      };
      if (out) yield* reactToLoss(g, t, out);
    }
  }
  return !!r.success;
}

function* chargeFlow(g: Game, id: string): Flow {
  const u = g.units[id];
  let haste = false;
  if (u.advanced && !u.pivotal) {
    if (!canUse(g, 'P', 'reavers')) return;
    haste = true;
  }
  const cands = squads(g, 'E').filter((t) => squadEdge(g, id, t) <= chargeRange(g));
  const hints = cands
    .map((t) => {
      const n = chargeNeeded(g, id, t);
      const b = chargeBonus(g, id, t, haste).bonus;
      return `${unitName(t)}: ${n}"${b ? ` −${b}` : ''} → ${Math.round(chargeP(g, n - b) * 100)}%`;
    })
    .join(' · ');
  const t = yield {
    say: `¿A quién cargas? ${hints}.${haste ? " (Al elegir, gastas 1 PM en Reavers' Haste.)" : ''}`,
    pickUnit: { candidates: cands },
    focus: [id, ...cands],
    rings: [{ at: id, r: chargeRange(g), color: 'red', label: `${chargeRange(g)}"`, dashed: true }],
    mood: 'pensando',
  };
  if (typeof t !== 'string' || !cands.includes(t)) return;
  if (haste) useStrat(g, 'P', 'reavers');
  const ok = yield* chargeRoll(g, 'P', id, t, haste);
  if (!ok) for (const m of members(g, id)) m.charged = true; // ya lo ha intentado
  if (ok) for (const m of members(g, id)) m.moved = true;
}

// ───────────── combate (los dos bandos) ─────────────

function aiMeleeTarget(g: Game, id: string): string {
  const opts = engagedWith(g, id);
  return opts.sort((a, b) => woundsLeft(g, a) / unitValue(a) - woundsLeft(g, b) / unitValue(b))[0];
}

type PactChoice = { pact: 'LETHAL' | 'SUSTAINED' | null; bloodshed: boolean; harbored?: boolean };

/** Precision en combate: armas propias, Epic Challenge o Scour and Seize. Devuelve las armas que van al líder. */
function* askPrecision(g: Game, id: string, t: string): Generator<Step, string[], Answer> {
  const tu = g.units[t];
  if (!hasLeader(tu) || bodyguards(tu) <= 0) return [];
  const melee = members(g, id).flatMap((m) => weaponsOf(m, 'MELEE').map((w) => ({ w, owner: m.id })));
  const inherent = melee.filter((e) => e.w.abilities.includes('PRECISION'));
  const chars = melee.filter((e) => keywordsOf(e.owner).includes('CHARACTER'));
  const onObj = !!objectiveOf(g, t);
  const opts: Choice[] = [{ id: 'none', label: 'Todo a la escuadra', tone: 'gray' }];
  if (inherent.length) opts.push({ id: 'inherent', label: `${inherent.map((e) => e.w.name).join(', ')} a por ${leaderName(t)}`, hint: 'gratis: esas armas tienen Precision', tone: 'red' });
  if (chars.length && canUse(g, 'P', 'epic')) opts.push({ id: 'epic', label: 'Epic Challenge (1 PM)', hint: `las armas de tu PERSONAJE ganan Precision: todas a por ${leaderName(t)}`, tone: 'gold' });
  if (onObj && canUse(g, 'P', 'scour')) opts.push({ id: 'scour', label: 'Scour and Seize (1 PM)', hint: `el rival pisa un objetivo: TODA la unidad gana Precision`, tone: 'gold' });
  if (opts.length === 1) return [];
  const pre = opts.some((o) => o.id === 'epic') && takeArmed(g, 'epic') ? 'epic' : opts.some((o) => o.id === 'scour') && takeArmed(g, 'scour') ? 'scour' : null;
  const a =
    pre ??
    (yield {
      say: `${unitName(t)} protege a ${leaderName(t)} (${tu.leaderWounds} heridas). Con PRECISION puedes saltarte a los guardaespaldas y atacarle directamente.`,
      choice: opts,
      focus: [id, t],
      mood: 'malvado',
    });
  if (pre)
    yield {
      title: pre === 'epic' ? 'Epic Challenge' : 'Scour and Seize',
      say: `Usas ${pre === 'epic' ? 'EPIC CHALLENGE' : 'SCOUR AND SEIZE'} (1 PM, preparada desde el menú): a por ${leaderName(t)}.`,
      focus: [id, t],
      mood: 'malvado',
    };
  if (a === 'inherent') return inherent.map((e) => e.w.id);
  if (a === 'epic') {
    useStrat(g, 'P', 'epic');
    return [...new Set([...chars, ...inherent].map((e) => e.w.id))];
  }
  if (a === 'scour') {
    useStrat(g, 'P', 'scour');
    return melee.map((e) => e.w.id);
  }
  return [];
}

type MeleeOpts = { pact: PactChoice; penalty: boolean; only?: string[]; precision?: boolean; radio?: string; who?: string };

function* meleeRoll(g: Game, id: string, t: string, opts: MeleeOpts): Generator<Step, void, Answer> {
  const u = g.units[id];
  if (g.units[t].alive <= 0) return;
  const before = woundsLeft(g, t);
  const { plan, result, outcome } = attack(g, id, t, 'MELEE', { ...opts.pact, apPenalty: opts.penalty, only: opts.only, precision: opts.precision, who: opts.who });
  if (!plan.weapons.length) return;
  const name = opts.who && opts.who !== id ? (battle().infos[opts.who]?.label ?? g.units[opts.who].name) : unitName(id);
  yield {
    title: `Combate: ${name} → ${opts.precision ? leaderName(t) : unitName(t)}`,
    roll: { result, enemy: u.side === 'E', cinematic: outcome.destroyed || outcome.leaderKilled || before <= 6 || isVehicle(t) || !!opts.precision },
    say: `${damageText(unitName(id), result, outcome, t)}${plan.notes.length ? `\nModificadores: ${plan.notes.join(' · ')}.` : ''}`,
    radio: opts.radio,
    arrows: [{ from: id, to: t, kind: 'charge' }],
    focus: [id, t],
    boom: outcome.destroyed ? t : undefined,
    intensity: 1,
    mood: (u.side === 'P') === result.damage > 0 ? 'emocionado' : 'preocupado',
  };
  yield* reactToLoss(g, t, outcome);
}

/**
 * Unidad con líder (cfg.splitLeader): cada miniatura resuelve sus ataques por separado, primero el personaje y luego
 * sus guardaespaldas, cada una con sus armas y sus reglas. Sin la bandera, un solo lote como antes.
 */
function* meleeBy(g: Game, id: string, t: string, opts: MeleeOpts): Generator<Step, void, Answer> {
  const crew = members(g, id);
  if (!battle().cfg.splitLeader || crew.length < 2) return yield* meleeRoll(g, id, t, opts);
  const order = [...crew.filter((m) => m.id !== id), ...crew.filter((m) => m.id === id)];
  let radio = opts.radio;
  for (const m of order) {
    if (m.alive <= 0 || g.units[t].alive <= 0) continue;
    const own = weaponsOf(m, 'MELEE', { all: true })
      .map((w) => w.id)
      .filter((w) => !opts.only || opts.only.includes(w));
    if (!own.length) continue;
    yield* meleeRoll(g, id, t, { ...opts, only: own, who: m.id, radio });
    radio = undefined;
  }
}

function* fightOne(g: Game, id: string): Generator<Step, void, Answer> {
  const u = g.units[id];
  if (u.alive <= 0 || u.fought) return;
  const targets = engagedWith(g, id);
  if (!targets.length) return;
  for (const m of members(g, id)) m.fought = true;
  if (battle().cfg.freeForm) {
    const n = pileIn(g, id);
    if (n) {
      const f = fightersOf(g, id, targets[0]);
      yield { say: `${unitName(id)} se reagrupa (pile-in): ${n} miniatura${n === 1 ? '' : 's'} se acerca${n === 1 ? '' : 'n'} hasta 3" sin romper la coherencia. Ahora pegan ${f.n} de ${f.total}.`, focus: [id, ...targets], mood: u.side === 'P' ? 'emocionado' : 'preocupado' };
    }
  }
  let t: string;
  let pact: PactChoice = { pact: null, bloodshed: false };
  let penalty = false;
  let radio: string | undefined;
  let toLeader: string[] = [];
  if (u.side === 'P') {
    const ord = targets.length > 1 && Mi.aiDrives(g, 'P') ? orderOf(g, 'P', id) : undefined;
    if (ord?.startsWith('fight:') && targets.includes(ord.slice(6))) t = ord.slice(6);
    else if (targets.length > 1) {
      const a = yield { say: `${unitName(id)} lucha. ¿Contra quién?`, pickUnit: { candidates: targets }, focus: [id, ...targets] };
      t = typeof a === 'string' && targets.includes(a) ? a : targets[0];
    } else t = targets[0];
    toLeader = yield* askPrecision(g, id, t);
    pact = yield* askPact(g, id);
    if (codex11() && pact.pact && !pact.harbored) {
      yield* pactTest(g, id); // 11ª: antes de pegar
      if (g.units[id].alive <= 0) return;
    }
    const saysM = canUse(g, 'E', 'contempt') ? aiSays(g, 'E', 'contempt') : null;
    if (hasContempt(g) && canUse(g, 'E', 'contempt') && (saysM === false ? false : expected(g, id, t, 'MELEE', pact, 16).dmg >= (saysM ? 1 : Math.min(5, woundsLeft(g, t) * 0.5)))) {
      useStrat(g, 'E', 'contempt');
      penalty = true;
      radio = `${boss()}: «¡${battle().commander.defense}!» (tu FP empeora en 1)`;
    }
  } else {
    t = aiMeleeTarget(g, id);
    const ordE = Mi.aiDrives(g, 'E') ? orderOf(g, 'E', id) : undefined;
    if (ordE?.startsWith('fight:') && targets.includes(ordE.slice(6))) t = ordE.slice(6);
    if (canUse(g, 'P', 'obdurate')) {
      const e = expected(g, id, t, 'MELEE', {}, 20);
      const a = takeArmed(g, 'obdurate')
        ? 'yes'
        : yield {
            title: `${unitName(id)} ataca a ${unitName(t)}`,
            say: `Te van a pegar (~${e.dmg.toFixed(1)} de daño esperado). ¿UNFAILINGLY OBDURATE (1 PM)? Su FP empeora en 1 toda la fase. Te quedan ${g.cp.P} PM.`,
            choice: [
              { id: 'yes', label: 'Unfailingly Obdurate (1 PM)', tone: 'gold' },
              { id: 'no', label: 'Aguantar sin gastar', tone: 'gray' },
            ],
            focus: [id, t],
            arrows: [{ from: id, to: t, kind: 'charge' }],
            mood: 'preocupado',
          };
      if (a === 'yes') {
        useStrat(g, 'P', 'obdurate');
        penalty = true;
      }
    }
  }
  if (toLeader.length) {
    const leaderWas = !!g.units[t].leaderAlive;
    yield* meleeRoll(g, id, t, { pact, penalty, only: toLeader, precision: true, radio });
    if (leaderWas && !g.units[t].leaderAlive && members(g, id).some((m) => kindOf(m.id) === 'master_of_executions')) {
      g.cp.P += 1;
      yield { title: 'Trophy Taker', say: `El Master of Executions se cobra la cabeza de ${leaderName(t)}: TROPHY TAKER te da +1 PM (tienes ${g.cp.P}).`, mood: 'malvado' };
    }
    const rest = members(g, id)
      .flatMap((m) => weaponsOf(m, 'MELEE'))
      .map((w) => w.id)
      .filter((w) => !toLeader.includes(w));
    if (rest.length) yield* meleeBy(g, id, t, { pact, penalty, only: rest });
  } else {
    yield* meleeBy(g, id, t, { pact, penalty, radio });
  }
  if (pact.harbored && g.units[id].alive > 0) {
    for (const m of members(g, id)) for (const w of weaponsOf(m, 'MELEE')) if (g.units[m.id].alive > 0) yield* hazardousCheck(g, m.id, w);
  } else if (!codex11() && pact.pact && g.units[id].alive > 0) yield* pactTest(g, id);
  if (battle().cfg.freeForm && g.units[id].alive > 0) yield* consolStep(g, id);
}

/** Consolidación tras pegar: hasta 3" cada miniatura. La decide DeepSeek (o el jugador, o el motor). */
function* consolStep(g: Game, id: string): Generator<Step, void, Answer> {
  const side = g.units[id].side;
  const opts = consolOptions(g, id);
  let mode = 'pegarse';
  if (Mi.aiDrives(g, side)) mode = orderOf(g, side, `__consol:${id}`) ?? motorConsol(g, id, opts);
  else if (side === 'P' && opts.length > 1) {
    const a = yield {
      say: `${unitName(id)} consolida (hasta 3" cada miniatura). ¿Qué hace?`,
      choice: opts.map((o) => ({ id: o.id, label: o.label.replace(/^si su rival cae: /, ''), tone: o.id === 'pegarse' ? ('gray' as const) : ('gold' as const) })),
      focus: [id],
      mood: 'pensando',
    };
    mode = typeof a === 'string' ? a : 'pegarse';
  } else mode = motorConsol(g, id, opts);
  const r = consolidate(g, id, mode);
  if (r.moved) yield { say: `${unitName(id)} consolida: ${r.moved} miniatura${r.moved === 1 ? '' : 's'} mueve${r.moved === 1 ? '' : 'n'} hasta 3" y ${r.what}.`, focus: [id], mood: side === 'P' ? 'feliz' : 'preocupado' };
}

/** Sin DeepSeek: un objetivo que no es suyo, si no un enemigo al que trabar, si no quedarse. */
function motorConsol(g: Game, id: string, opts: { id: string }[]): string {
  const side = g.units[id].side;
  const obj = opts.find((o) => o.id.startsWith('obj:') && g.control[o.id.slice(4)] !== side);
  return obj?.id ?? opts.find((o) => o.id.startsWith('foe:'))?.id ?? 'pegarse';
}

/** Lo que se le explica a DeepSeek de la colocación libre. */
const CONSOL_NOTE =
  'CONSOLIDACIÓN: las claves "__consol:<unidad>" deciden qué hace cada unidad tras pegar (cada miniatura mueve hasta 3"). Si sigue trabada, siempre se pega más a su rival; si su rival cae, puede tomar un objetivo cercano o trabar a otra unidad enemiga (así le impides disparar).';
const FORMA_NOTE =
  'FORMA: las claves "__forma:<unidad>" deciden cómo se colocan sus miniaturas al mover: "abierta" (línea de cara al enemigo: cubre más terreno y más objetivo), "compacta" (piña: cabe entre ruinas y muros) o "cubierto" (busca huecos donde el enemigo no la vea). Ninguna miniatura puede quedar encima de un muro, y la unidad siempre mantiene la coherencia.';
const formaEntry = (g: Game, id: string): AiAsk['units'][number] => ({
  id: `__forma:${id}`,
  name: `${unitName(id)} · FORMA al mover (ahora: ${g.units[id].style ?? 'abierta'})`,
  options: [
    { id: 'abierta', label: 'abierta: línea de cara al enemigo, cubre más terreno y objetivo' },
    { id: 'compacta', label: 'compacta: piña apretada, cabe en huecos estrechos' },
    { id: 'cubierto', label: 'a cubierto: se coloca donde el enemigo no la vea' },
  ],
});
/** Aplica las formas decididas por DeepSeek. */
function applyFormas(g: Game, o: Record<string, string> | undefined) {
  if (!o || !battle().cfg.freeForm) return;
  for (const [k, v] of Object.entries(o)) if (k.startsWith('__forma:') && g.units[k.slice(8)] && ['abierta', 'compacta', 'cubierto'].includes(v)) g.units[k.slice(8)].style = v as FormStyle;
}

/** Counter-Offensive (2 PM): tras pegar una unidad rival, una tuya interrumpe y pega ya. */
function* offerCounter(g: Game): Generator<Step, void, Answer> {
  if (!canUse(g, 'P', 'counter', 2)) return;
  const ready = squads(g, 'P').filter((id) => isEngaged(g, id) && !g.units[id].fought);
  if (!ready.length) return;
  const a = yield {
    say: `¿COUNTER-OFFENSIVE (2 PM)? Una de tus unidades trabadas interrumpe y lucha AHORA, antes de que el rival siga. Tienes ${g.cp.P} PM.`,
    choice: [...ready.map((id) => ({ id, label: `Contraatacar con ${unitName(id)}`, tone: 'gold' as const })), { id: 'no', label: 'No', tone: 'gray' as const }],
    focus: ready,
    mood: 'pensando',
  };
  if (typeof a !== 'string' || a === 'no') return;
  useStrat(g, 'P', 'counter', 2);
  yield* fightOne(g, a);
}

function* fightPhase(g: Game, side: Side): Flow {
  g.phase = 'COMBATE';
  g.used = [];
  const engaged = (s: Side) => squads(g, s).filter((id) => isEngaged(g, id));
  if (!engaged('P').length && !engaged('E').length) return;
  yield* stratCheck(g, side);
  yield* fightOrders(g);
  yield { title: 'Fase de Combate', say: 'Primero pegan las unidades que han cargado; luego, por turnos, todas las demás que estén trabadas.', intensity: 1, mood: 'malvado' };
  const fight = function* (id: string): Generator<Step, void, Answer> {
    const wasEnemy = g.units[id].side === 'E' && !g.units[id].fought;
    if (duoOwns(id))
      yield* autoPilot(g, fightOne(g, id)); // 2 contra 2: Circe elige sus blancos
    else yield* fightOne(g, id);
    if (wasEnemy && !g.over) yield* offerCounter(g);
  };
  for (const id of engaged(side).filter((i) => g.units[i].charged)) {
    yield* fight(id);
    if (checkWipe(g)) return;
  }
  for (const id of engaged(other(side))) {
    yield* fight(id);
    if (checkWipe(g)) return;
  }
  for (const id of engaged(side)) {
    yield* fight(id);
    if (checkWipe(g)) return;
  }
  // Gunship Extraction (Terminator Storm Force): al final del Combate de Circe, una cañonera recoge a sus Terminators
  if (side === 'P') {
    const gx = gunshipExtraction(g);
    if (gx) {
      offTable(g, gx);
      updateControl(g);
      yield { title: `${voice()} · Gunship Extraction`, say: `GUNSHIP EXTRACTION: una cañonera recoge a ${unitName(gx)}. Vuelve a la Reserva estratégica y puede caer de nuevo por Deep Strike en su próximo Movimiento (a más de 9" de todo enemigo).`, mood: 'preocupado' };
    }
  }
  // Opportunistic Raiders: pega y retírate.
  if (side === 'P') {
    for (const id of squads(g, 'P')) {
      const u = g.units[id];
      if (!u.fought || u.alive <= 0 || !canUse(g, 'P', 'raiders') || duoOwns(id)) continue;
      const max = keywordsOf(id).includes('MOUNTED') ? 12 : 6;
      const a = takeArmed(g, 'raiders')
        ? 'yes'
        : yield {
            say: `¿OPPORTUNISTIC RAIDERS (1 PM) con ${unitName(id)}? Se retira hasta ${max}" y no se queda trabada en el turno rival.`,
            choice: [
              { id: 'yes', label: `Retirarse ${max}" (1 PM)`, tone: 'gold' },
              { id: 'no', label: 'Quedarse luchando', tone: 'gray' },
            ],
            focus: [id],
          };
      if (a !== 'yes') continue;
      useStrat(g, 'P', 'raiders');
      yield* pickDestination(g, id, max, 'raid', `¿A dónde se retira ${unitName(id)}? (hasta ${max}", sin acabar a menos de 1" de un enemigo)`);
    }
  }
}

// ───────────── IA rival ─────────────

type Role = 'guardian' | 'gun' | 'hunter' | 'assault';

const ROLE_CACHE = new Map<string, Role>();
/** Papel de cada unidad rival según sus armas: artillería, cazadora, asalto o guardiana. */
function baseRole(g: Game, id: string): Role {
  const key = `${battle().scenario.id}:${id}`;
  const cached = ROLE_CACHE.get(key);
  if (cached) return cached;
  const u = g.units[id];
  const r = weaponsOf(u, 'RANGED');
  const m = weaponsOf(u, 'MELEE');
  const avg = (d: unknown) => (typeof d === 'number' ? d : d === 'D3' ? 2 : d === 'D6' ? 3.5 : 5);
  const power = (ws: WeaponProfile[]) => ws.reduce((s, w) => s + avg(w.attacks) * w.countInUnit * avg(w.damage) * (w.strength / 4), 0);
  const range = Math.max(0, ...r.map((w) => w.rangeInches));
  let role: Role;
  if (battle().warlord === id) role = 'guardian';
  else if (isVehicle(id) && range >= 36) role = 'gun';
  else if (power(m) > power(r) * 1.2) role = 'assault';
  else if (range >= 30 && power(r) > power(m)) role = 'gun';
  else role = 'hunter';
  ROLE_CACHE.set(key, role);
  return role;
}

function roleOf(g: Game, id: string): Role {
  const r = baseRole(g, id);
  if (g.mood === 'furioso' && r === 'guardian') return 'assault';
  return r;
}

function scoreSpot(g: Game, id: string, p: Pos, role: Role): number {
  const ms = squadModels(g, id, p);
  let s = 0;
  const foes = squads(g, 'P');
  const roleW = role === 'guardian' ? 1.2 : role === 'hunter' ? 1 : role === 'gun' ? 0.3 : 0.8;
  let pull = Infinity;
  for (const o of g.objs) {
    const c = g.control[o.id];
    const d = Math.min(...ms.map((m) => Math.hypot(m.x - o.x, m.y - o.y) - m.r)) - o.radiusInches;
    if (d <= 0) {
      const crowded = squads(g, 'E').some((e) => e !== id && objectiveOf(g, e) === o.id);
      s += (c === 'P' ? 14 : c === null ? 11 : crowded ? 2 : 6) * roleW;
    } else if (c !== 'E') pull = Math.min(pull, d);
  }
  if (role !== 'gun' && pull < Infinity) s -= pull * 0.35 * roleW;
  const head = g.units[id];
  const dx = p.x - head.x;
  const dy = p.y - head.y;
  for (const m of members(g, id)) {
    m.x += dx;
    m.y += dy;
  }
  let bestShot = 0;
  let nearest = Infinity;
  let bestCharge = 0;
  for (const f of foes) {
    const d = edge(ms, squadModels(g, f));
    nearest = Math.min(nearest, d);
    const value = unitValue(f) * (objectiveOf(g, f) ? 1.4 : 1);
    if (role !== 'assault' && d <= 36 && canSee(g, id, f)) {
      const hasRange = weaponsInRange(g, id, f, 'RANGED').length > 0;
      if (hasRange) bestShot = Math.max(bestShot, value * (role === 'hunter' && d <= 9 ? 1.6 : 1));
    }
    if (role === 'assault' && d <= chargeRange(g)) bestCharge = Math.max(bestCharge, value * chargeP(g, Math.ceil(d - 1)));
  }
  // sus secundarias: centro, zona rival, objetivos concretos, ruinas para sabotear...
  const secW = role === 'gun' ? 0.4 : role === 'guardian' ? 0.6 : 1;
  if (aiSec()) s += Mi.aiSecondaryBonus(g, id, 'E') * secW;
  for (const m of members(g, id)) {
    m.x -= dx;
    m.y -= dy;
  }
  if (role === 'assault') s += bestCharge * 10 - Math.max(0, nearest - 8) * 0.6;
  else s += bestShot * 4;
  if (role === 'gun') s -= foes.filter((f) => ['possessed', 'lord_discordant', 'chaos_terminators'].includes(f) && edge(ms, squadModels(g, f)) < 12).length * 3;
  if (role === 'hunter') s -= Math.max(0, nearest - 12) * 0.3;
  return s;
}

function aiMove(g: Game, id: string, maxMove?: number): Pos | null {
  const u = g.units[id];
  const M = maxMove ?? statsOf(u).movement;
  const role = roleOf(g, id);
  const here = { x: u.x, y: u.y };
  let best = here;
  let bestScore = scoreSpot(g, id, here, role) + 0.5; // quedarse quieto tiene un pequeño premio (Heavy, no exponerse)
  for (const f of [1 / 3, 2 / 3, 1]) {
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const p = { x: u.x + Math.cos(a) * M * f, y: u.y + Math.sin(a) * M * f };
      if (checkDestination(g, id, p, M, 'move')) continue;
      const s = scoreSpot(g, id, p, role);
      if (s > bestScore) {
        bestScore = s;
        best = p;
      }
    }
  }
  return best === here ? null : best;
}

function aiShootTarget(g: Game, id: string): string | null {
  let best: string | null = null;
  let bestV = 0;
  const only = engagedShooting(g, id);
  for (const t of squads(g, 'P')) {
    if (only && !only.includes(t)) continue;
    if (!canSee(g, id, t) || !weaponsInRange(g, id, t, 'RANGED').length) continue;
    const e = expected(g, id, t, 'RANGED', {}, 16);
    const v = e.dmg * unitValue(t) + e.killChance * (8 + (aiSec() ? Mi.aiKillBonus(g, 'E', t) * 1.5 : 0)) + (objectiveOf(g, t) ? 1 : 0);
    if (v > bestV) {
      bestV = v;
      best = t;
    }
  }
  return best;
}

/** Rapid Ingress (1 PM): al final del movimiento rival, bajas una unidad de la Reserva. */
function* offerRapidIngress(g: Game): Generator<Step, void, Answer> {
  if (g.round < 2 || !canUse(g, 'P', 'ingress')) return;
  const res = Object.values(g.units).filter((u) => u.side === 'P' && u.reserve && u.alive > 0);
  if (!res.length) return;
  const a = yield {
    title: 'Rapid Ingress',
    say: `El rival ha terminado de moverse. ¿RAPID INGRESS (1 PM)? Bajas una unidad de la Reserva YA (a más de 9" de todos), y en tu turno podrá mover, disparar y cargar con normalidad.`,
    choice: [...res.map((u) => ({ id: u.id, label: `Bajar ${u.name}`, tone: 'purple' as const })), { id: 'no', label: 'Esperar a mi turno', tone: 'gray' as const }],
    mood: 'pensando',
  };
  if (typeof a !== 'string' || a === 'no') return;
  const mode = keywordsOf(a).includes('DEEP_STRIKE') ? 'deep' : 'edge';
  for (const m of members(g, a)) {
    m.x = -50;
    m.y = -50;
  }
  const ok = yield* pickDestination(
    g,
    a,
    99,
    mode,
    mode === 'deep'
      ? `¿Dónde caen los ${unitName(a)}? A más de 9" de cualquier enemigo.`
      : `¿Por dónde entran los ${unitName(a)}? A 6" de un borde, fuera de la zona rival y a más de 9" de los enemigos.`,
    { rings: ENGAGE_RINGS(g, 'E', 9, 'red') },
  );
  if (!ok) return;
  useStrat(g, 'P', 'ingress');
  for (const m of members(g, a)) m.reserve = false;
  updateControl(g);
}

// ───────────── comandante DeepSeek ─────────────

const deepseek = () => battle().cfg.brain === 'deepseek';

interface AiPlan {
  o: Record<string, string>; // unidad → opción elegida
  why: Record<string, string>; // unidad → por qué
  arenga?: string;
  comentario?: string; // película: explicación táctica de la fase, en conversación
}

/** Lee la respuesta del comandante (JSON). Vacía o rota: el motor decide como siempre. */
function parsePlan(a: Answer): AiPlan | null {
  if (typeof a !== 'string' || !a.startsWith('{')) return null;
  try {
    const j = JSON.parse(a) as Partial<AiPlan>;
    return { o: j.o ?? {}, why: j.why ?? {}, arenga: typeof j.arenga === 'string' ? j.arenga : undefined, comentario: typeof j.comentario === 'string' ? j.comentario : undefined };
  } catch {
    return null;
  }
}

/** Una frase de la IA, sin cortarla a medias (máx. ~600 letras, cortando en el último punto). */
const say1 = (x: string | undefined) => {
  const t = x ? x.replace(/\s+/g, ' ').trim() : '';
  if (t.length <= 600) return t;
  const cut = t.slice(0, 600);
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
  return end > 300 ? cut.slice(0, end + 1) : cut.replace(/\s+\S*$/, '') + '…';
};

/** El punto legal más cercano a `target` que la unidad alcanza moviendo. Sin dados. */
function approach(g: Game, id: string, target: Pos, M: number, keep = 0): Pos | null {
  const u = g.units[id];
  let best: Pos | null = null;
  let bestD = Math.hypot(target.x - u.x, target.y - u.y) - 0.3; // tiene que mejorar algo
  const dir = Math.atan2(target.y - u.y, target.x - u.x);
  for (const f of [1, 0.85, 0.7, 0.5, 0.3]) {
    for (let k = -8; k <= 8; k++) {
      const a = dir + (k / 8) * (Math.PI / 2);
      const p = { x: u.x + Math.cos(a) * M * f, y: u.y + Math.sin(a) * M * f };
      if (checkDestination(g, id, p, M, 'move')) continue;
      const d = Math.abs(Math.hypot(target.x - p.x, target.y - p.y) - keep);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
  }
  return best;
}

interface MoveOpt {
  id: string;
  label: string;
  to: Pos | null;
  goal?: Pos; // avance (11ª): se tira el D6 al ejecutarlo y se acerca a este punto
  keep?: number;
}

function moveOptions(g: Game, id: string, foe: Side = 'P', adv = false) {
  const u = g.units[id];
  const me = other(foe);
  const M = statsOf(u).movement;
  const out: MoveOpt[] = [{ id: 'stay', label: 'quedarse quieta (Heavy, no exponerse)', to: null }];
  const engine = foe === 'P' ? aiMove(g, id) : null;
  if (engine) out.push({ id: 'motor', label: `posición que sugiere el motor táctico (${engine.x.toFixed(0)},${engine.y.toFixed(0)})`, to: engine });
  for (const o of g.objs) {
    const p = approach(g, id, o, M);
    if (!p) continue;
    const d = Math.max(0, Math.hypot(o.x - p.x, o.y - p.y) - o.radiusInches);
    out.push({
      id: `obj:${o.id}`,
      label: `hacia ${Mi.objLabel(g, o.id, me)} (${g.control[o.id] === me ? 'vuestro' : g.control[o.id] === foe ? 'del enemigo' : 'libre'}); quedaría ${d < 0.5 ? 'ENCIMA' : `a ${d.toFixed(1)}"`}`,
      to: p,
    });
  }
  for (const f of squads(g, foe)) {
    const F = g.units[f];
    if (Math.hypot(F.x - u.x, F.y - u.y) > M + 24) continue;
    const p = approach(g, id, F, M, 3);
    if (p) out.push({ id: `foe:${f}`, label: `acercarse a ${unitName(f)} (quedaría a ~${Math.max(1, Math.hypot(F.x - p.x, F.y - p.y) - 1.5).toFixed(0)}")`, to: p });
    const back = { x: u.x - (F.x - u.x), y: u.y - (F.y - u.y) };
    const r = approach(g, id, back, M);
    if (r && Math.hypot(F.x - u.x, F.y - u.y) < 14) out.push({ id: `away:${f}`, label: `alejarse de ${unitName(f)}`, to: r });
  }
  if (adv) {
    // Combat Doctrines (11ª): con Assault o Devastator Doctrine activa, avanzar (M + D6) no le quita la carga o el disparo
    const tail = 'M+D6; solo si eliges Assault Doctrine (luego puede cargar) o Devastator Doctrine (luego puede disparar)';
    for (const o of g.objs.filter((o) => g.control[o.id] !== me))
      out.push({ id: `adv:obj:${o.id}`, label: `AVANZAR hacia ${Mi.objLabel(g, o.id, me)} (${tail})`, to: null, goal: { x: o.x, y: o.y }, keep: 0 });
    const near = squads(g, foe)
      .map((f) => ({ f, d: Math.hypot(g.units[f].x - u.x, g.units[f].y - u.y) }))
      .filter((x) => x.d < M + 30)
      .sort((a, b) => a.d - b.d)
      .slice(0, 3);
    for (const { f } of near) out.push({ id: `adv:foe:${f}`, label: `AVANZAR hacia ${unitName(f)} (${tail})`, to: null, goal: { x: g.units[f].x, y: g.units[f].y }, keep: 3 });
  }
  return out;
}

// ───────────── Despliegue alterno: una unidad cada bando, por turnos, como en la mesa ─────────────

/** Unidades rivales con Deep Strike en su ficha (sus datos antiguos no traen la palabra clave). */
const E_DEEP = new Set(['en_sm_terminators', 'en_sm_vanguard', 'en_dw_terms', 'en_dw_assault', 'en_ac_allarus']);
export const canDeepStrike = (id: string) => keywordsOf(id).includes('DEEP_STRIKE') || E_DEEP.has(id);

/** El hueco legal de Deep Strike (a más de 9" de todo enemigo) más cercano a `target`. */
function deepSpot(g: Game, id: string, target: Pos): Pos | null {
  const pts: Pos[] = [];
  for (let x = 1.5; x <= 58.5; x += 1.5) for (let y = 1.5; y <= 42.5; y += 1.5) pts.push({ x, y });
  pts.sort((a, b) => Math.hypot(a.x - target.x, a.y - target.y) - Math.hypot(b.x - target.x, b.y - target.y));
  return pts.find((p) => !checkDestination(g, id, p, 99, 'deep')) ?? null;
}

/** Escuadras rivales esperando en la Reserva. */
const enemyReserves = (g: Game) =>
  Object.values(g.units)
    .filter((u) => u.side === 'E' && u.reserve && u.alive > 0 && !(u.attachedTo && g.units[u.attachedTo]))
    .map((u) => u.id);

/** Cabezas de escuadra (los personajes unidos bajan con su unidad). */
const deployHeads = (g: Game, side: Side) =>
  Object.values(g.units)
    .filter((u) => u.side === side && u.alive > 0 && !(u.attachedTo && g.units[u.attachedTo]))
    .map((u) => u.id);

function offTable(g: Game, id: string) {
  moveSquad(g, id, { x: -50, y: -50 });
  for (const m of members(g, id)) m.reserve = true;
}

const setReserve = (g: Game, id: string, on: boolean) => members(g, id).forEach((m) => (m.reserve = on));

/** Huecos legales de la zona para esa escuadra (rejilla de 1,5"). Sin dados: deterministas. */
export function deploySpots(g: Game, id: string, side: Side): Pos[] {
  const was = g.units[id].reserve;
  setReserve(g, id, false);
  const out: Pos[] = [];
  for (let x = 1.5; x <= 58.5; x += 1.5) for (let y = 1.5; y <= 42.5; y += 1.5) if (inZone({ x, y }, side) && !checkDestination(g, id, { x, y }, 99, 'deploy')) out.push({ x, y });
  setReserve(g, id, was);
  return out;
}

/** El mejor hueco: el más cercano a `near` si se pide; si no, hacia el centro y sin amontonarse. */
function bestSpot(g: Game, id: string, side: Side, near?: Pos): Pos | null {
  const spots = deploySpots(g, id, side);
  if (!spots.length) return null;
  const score = (p: Pos) => {
    if (near) return -Math.hypot(p.x - near.x, p.y - near.y);
    const ms = squadModels(g, id, p);
    const friends = Object.values(g.units).filter((o) => o.side === side && o.alive > 0 && !o.reserve);
    const spread = friends.reduce((s, o) => s + Math.min(6, edge(ms, unitModels(o))), 0);
    return -Math.hypot(p.x - 30, p.y - 22) + spread * 0.6;
  };
  return spots.reduce((a, b) => (score(b) > score(a) ? b : a));
}

function placeAt(g: Game, id: string, p: Pos) {
  setReserve(g, id, false);
  moveSquad(g, id, p, 'deploy');
}

/** Descripción de la zona para la IA (coordenadas en pulgadas: x 0-60 de izquierda a derecha, y 0-44 de arriba abajo). */
export function zoneText(side: Side): string {
  const map = battle().cfg.map;
  const caos = side === 'P';
  if (isCrusadeMap(map)) return `${map}: ${CRUSADE_MAPS[map].zoneText[caos ? 'P' : 'E']} (coordenadas en pulgadas). La unidad entera (todas sus peanas) debe quedar dentro.`;
  const t: Record<string, string> = {
    'Hammer and Anvil': caos ? 'franja OESTE (izquierda): x de 0 a 18' : 'franja ESTE (derecha): x de 42 a 60',
    'Dawn of War': caos ? 'franja NORTE (arriba): y de 0 a 12' : 'franja SUR (abajo): y de 32 a 44',
    'Sweeping Engagement': caos ? 'OESTE (izquierda): x hasta 16 (si y<22) o hasta 20 (si y≥22)' : 'ESTE (derecha): x desde 40 (si y<22) o desde 44 (si y≥22)',
    'Crucible of Battle': caos ? 'triángulo OESTE (0,0)-(30,0)-(0,44): x ≤ 30 − y·30/44' : 'triángulo ESTE (60,0)-(60,44)-(30,44): x ≥ 60 − y·30/44',
  };
  return `${map}: ${t[map] ?? (caos ? 'cuadrante NOROESTE (x ≤ 30, y ≤ 22), fuera del círculo de 9" del centro (30,22)' : 'cuadrante SURESTE (x ≥ 30, y ≥ 22), fuera del círculo de 9" del centro (30,22)')}. La unidad entera (todas sus peanas) debe quedar dentro.`;
}

function* alternateDeploy(g: Game, intro: Step): Flow {
  g.phase = 'DESPLIEGUE';
  g.used = [];
  const pending: Record<Side, string[]> = { P: deployHeads(g, 'P'), E: deployHeads(g, 'E') };
  for (const s of ['P', 'E'] as Side[]) for (const id of pending[s]) offTable(g, id);
  updateControl(g);
  const mark = () => (g.pendingDeploy = { P: pending.P.flatMap((id) => members(g, id).map((m) => m.id)), E: pending.E.flatMap((id) => members(g, id).map((m) => m.id)) });
  mark();
  const maxRes = Math.floor(pending.P.length / 2);
  const res: Record<Side, { n: number; max: number }> = { P: { n: 0, max: maxRes }, E: { n: 0, max: Math.floor(pending.E.length / 2) } };
  const human = !film() && g.cfg.deploy;
  yield {
    ...intro,
    title: 'Despliegue',
    say: `${intro.say}\n\nCAMPO LIMPIO. Primero, cada bando declara qué unidades con Deep Strike deja en la RESERVA (como mucho la mitad de sus unidades): caerán desde la ronda 2 y, si siguen fuera al final de la ronda 3, se pierden. Antes, una tirada enfrentada decide quién es el ATACANTE (despliega primero y juega el primer turno de cada ronda) y quién el DEFENSOR. Después, DESPLIEGUE ALTERNO: una unidad por turno, entera dentro de su zona, empezando por el atacante.${human ? ' Cuando te toque, elige qué unidad colocas y haz clic en tu zona (la franja roja).' : ''}`,
  };
  // Tirada enfrentada: quien gana es el ATACANTE (despliega primero y juega el primer turno de cada ronda)
  const tries: { a: number; b: number }[] = [];
  do tries.push({ a: rollD6(), b: rollD6() });
  while (tries[tries.length - 1].a === tries[tries.length - 1].b);
  const last = tries[tries.length - 1];
  g.attacker = last.a > last.b ? 'P' : 'E';
  const chaos = film() ? 'Circe (Caos)' : 'Tú (Caos)';
  const imp = film() ? 'El Cogitador (Imperio)' : `${boss()} (Imperio)`;
  const attName = g.attacker === 'P' ? chaos : imp;
  const defName = g.attacker === 'P' ? imp : chaos;
  const ties = tries.length - 1;
  yield {
    title: 'Atacante y defensor',
    roll: {
      result: {
        rows: [
          { label: chaos, hint: ties ? `${ties} empate${ties > 1 ? 's' : ''}: se repite` : '', dice: tries.map((t) => ({ value: t.a, ok: t.a > t.b })) },
          { label: imp, hint: '', dice: tries.map((t) => ({ value: t.b, ok: t.b > t.a })) },
        ],
        headline: `Caos ${last.a} – ${last.b} Imperio: ${attName} ATACA`,
        success: g.attacker === 'P',
        damage: 0,
        modelsKilled: 0,
        ctx: { kind: 'other', label: 'Tirada de atacante y defensor' },
      },
    },
    say: `TIRADA DE ATACANTE Y DEFENSOR: cada bando tira 1D6${ties ? ` (${ties} empate${ties > 1 ? 's' : ''}, se repite)` : ''}. Caos ${last.a}, Imperio ${last.b}. ${attName} es el ATACANTE: despliega primero y juega el PRIMER turno de cada ronda. ${defName} es el DEFENSOR y va después.`,
    mood: 'emocionado',
  };
  for (const s of ['P', 'E'] as Side[]) {
    const r = yield* declareReserves(g, s, res[s], human && s === 'P');
    pending[s] = pending[s].filter((id) => !r.includes(id));
    mark();
    res[s].max = res[s].n; // ya no se reserva nada más al desplegar
  }
  let side: Side = g.attacker ?? 'E';
  while (pending.P.length || pending.E.length) {
    if (!pending[side].length) side = other(side);
    const id = yield* deployOne(g, side, pending[side], res, human && side === 'P');
    pending[side] = pending[side].filter((x) => x !== id);
    mark();
    side = other(side);
  }
  g.pendingDeploy = undefined;
  updateControl(g);
  const inRes = Object.values(g.units)
    .filter((u) => u.side === 'P' && u.reserve && u.alive > 0 && !u.attachedTo)
    .map((u) => unitName(u.id));
  const eRes = enemyReserves(g).map(unitName);
  yield {
    title: 'Despliegue completo',
    say: `Los dos ejércitos están sobre la mesa.${inRes.length ? ` En la Reserva del Caos: ${inRes.join(', ')}.` : ''}${eRes.length ? ` En la Reserva del Imperio: ${eRes.join(', ')} (pueden caer por Deep Strike desde la ronda 2${g.enhancement === 'reliquary' ? '; los Terminators, ya en la ronda 1 gracias a la Corporeum Reliquary' : ''}).` : ''}`,
    mood: 'emocionado',
    intensity: 0.3,
  };
}

/** Antes de desplegar: cada bando declara qué unidades con Deep Strike deja en la Reserva. */
function* declareReserves(g: Game, side: Side, res: { n: number; max: number }, human: boolean): Generator<Step, string[], Answer> {
  const ds = deployHeads(g, side).filter(canDeepStrike);
  if (!ds.length || res.max <= 0) return [];
  const chosen: string[] = [];
  const who = side === 'P' ? (film() ? 'Circe' : 'Tú') : film() ? 'El Cogitador' : boss();
  let why = '';
  let talk = '';
  if (human) {
    for (;;) {
      const a = yield {
        title: 'Reservas · antes de desplegar',
        say: `¿Qué unidades con Deep Strike dejas en la RESERVA? (como mucho ${res.max}). Se libran de los disparos de la ronda 1 y caen desde la ronda 2 a más de 9" del enemigo, pero mientras esperan no puntúan. En la Reserva ahora: ${chosen.length ? chosen.map(unitName).join(', ') : 'ninguna'}.`,
        choice: [
          ...ds.map((id): Choice =>
            chosen.includes(id) ? { id: `out:${id}`, label: `📍 ${unitName(id)}: mejor a la mesa`, tone: 'red' } : { id: `in:${id}`, label: `☄ ${unitName(id)} a la Reserva`, tone: 'purple' },
          ),
          { id: 'ok', label: '✔ Listo: a desplegar', tone: 'gold' },
        ],
        mood: 'pensando',
      };
      if (a === 'ok' || typeof a !== 'string') break;
      const [k, id] = a.split(':');
      if (!ds.includes(id)) continue;
      if (k === 'in' && chosen.length < res.max && !chosen.includes(id)) chosen.push(id);
      if (k === 'out') chosen.splice(chosen.indexOf(id), 1);
    }
  } else {
    const ai = side === 'E' ? deepseek() : film();
    if (ai) {
      const a = yield {
        title: `${who} decide sus reservas…`,
        aiAsk: {
          phase: 'DESPLIEGUE',
          side: side === 'P' ? 'P' : undefined,
          units: [{ id: '__reservas', name: `Reservas (como mucho ${res.max})`, options: ds.map((id) => ({ id, label: unitName(id) })) }],
        },
        say: `${who} decide qué deja en la Reserva antes de desplegar.`,
        mood: 'pensando',
      };
      try {
        const j = JSON.parse(typeof a === 'string' ? a : '') as { reserva?: unknown; why?: string; comentario?: string };
        if (Array.isArray(j.reserva)) for (const id of j.reserva) if (typeof id === 'string' && ds.includes(id) && !chosen.includes(id) && chosen.length < res.max) chosen.push(id);
        why = say1(j.why);
        talk = typeof j.comentario === 'string' ? j.comentario.replace(/\s+/g, ' ').trim().slice(0, 1400) : '';
      } catch {
        /* sin respuesta: nada en la Reserva */
      }
    } else if (side === 'P') chosen.push(...ds.slice(0, res.max)); // motor: las de Deep Strike del Caos, a la Reserva (como antes)
  }
  res.n = chosen.length;
  if (film() && talk) why = ''; // lo explica por el vox: sin línea aparte que lo repita
  const list = chosen.length ? chosen.map(unitName).join(', ') : '';
  if (side === 'P' && film()) yield { title: 'Circe · Reservas', say: `Circe ${list ? `deja en la Reserva: ${list}` : 'no deja nada en la Reserva'}${why ? `: «${why}»` : '.'}`, mood: 'malvado' };
  else if (side === 'E')
    yield {
      title: 'Despliegue rival',
      say: `${who} ${list ? `deja en la Reserva: ${list}.` : 'no deja nada en la Reserva: todo irá a la mesa.'}${why ? `\n• Reservas: ${why}` : ''}`,
      mood: 'pensando',
    };
  else yield { title: 'Reservas', say: list ? `Dejas en la Reserva: ${list}.` : 'No dejas nada en la Reserva.', mood: 'pensando' };
  if (film() && talk) yield { title: `${who} · Reservas`, vox: { who: side === 'P' ? 'circe' : 'cogitador', text: talk }, say: `${who} explica sus reservas por el vox.`, mood: 'pensando' };
  return chosen;
}

function* deployOne(g: Game, side: Side, list: string[], resAll: Record<Side, { n: number; max: number }>, human: boolean): Generator<Step, string, Answer> {
  const res = resAll[side];
  const canRes = (id: string) => canDeepStrike(id) && res.n < res.max;
  const who = side === 'P' ? (film() ? 'Circe' : 'Tú') : film() ? 'El Cogitador' : boss();
  if (human) {
    for (;;) {
      const a = yield {
        title: 'Despliegue · te toca',
        say: `Te toca desplegar (${list.length} por colocar). Elige qué unidad bajas a la mesa: pulsa uno de los botones rojos 📍 de abajo, o haz clic en su nombre en la lista «Por desplegar» del tablero.`,
        choice: list.flatMap((id): Choice[] => [
          { id: `put:${id}`, label: `📍 ${unitName(id)}`, tone: 'red' },
          ...(canRes(id) ? [{ id: `res:${id}`, label: `☄ ${unitName(id)} a la Reserva`, tone: 'purple' as const }] : []),
        ]),
        mood: 'pensando',
      };
      const [k, id] = typeof a === 'string' ? a.split(':') : ['', ''];
      if (!list.includes(id)) continue;
      if (k === 'res' && canRes(id)) {
        res.n++;
        return id;
      }
      setReserve(g, id, false);
      const ok = yield* pickDestination(g, id, 99, 'deploy', `¿Dónde despliegas a ${unitName(id)}? Haz clic dentro de tu zona (la franja roja). Escape para elegir otra unidad.`);
      if (ok) {
        updateControl(g);
        return id;
      }
      offTable(g, id);
    }
  }
  const ai = side === 'E' ? deepseek() : film();
  let id = '';
  let why = '';
  let talk = '';
  let goRes = false;
  let near: Pos | undefined;
  if (ai) {
    const a = yield {
      title: `${who} despliega…`,
      aiAsk: {
        phase: 'DESPLIEGUE',
        side: side === 'P' ? 'P' : undefined,
        units: [{ id: '__deploy', name: 'Despliegue', options: list.map((u) => ({ id: u, label: `${unitName(u)}${canRes(u) ? ' (puede quedarse en la Reserva)' : ''}` })) }],
      },
      say: `${who} estudia el tablero para colocar su siguiente unidad.`,
      mood: 'pensando',
    };
    try {
      const j = JSON.parse(typeof a === 'string' ? a : '') as { unidad?: string; x?: number; y?: number; reserva?: boolean; why?: string; comentario?: string };
      if (typeof j.unidad === 'string' && list.includes(j.unidad)) id = j.unidad;
      if (typeof j.x === 'number' && typeof j.y === 'number' && isFinite(j.x) && isFinite(j.y)) near = { x: j.x, y: j.y };
      goRes = j.reserva === true;
      why = say1(j.why);
      talk = typeof j.comentario === 'string' ? j.comentario.replace(/\s+/g, ' ').trim().slice(0, 1400) : '';
    } catch {
      /* sin respuesta: decide el motor */
    }
  }
  if (!id) {
    // motor: primero lo grande (lo que menos cabe); las de Deep Strike del Caos, a la Reserva
    const big = (u: string) => (battle().infos[u]?.ovalMm ? 100 : 0) + g.units[u].max;
    id = [...list].sort((a, b) => big(b) - big(a))[0];
    if (side === 'P' && canRes(id) && !ai) goRes = true;
  }
  if (goRes && canRes(id)) {
    res.n++;
  } else {
    const p = bestSpot(g, id, side, near) ?? bestSpot(g, id, side);
    if (p) placeAt(g, id, p);
    else setReserve(g, id, false); // sin hueco (no debería pasar): queda donde estaba
  }
  updateControl(g);
  const where = goRes && g.units[id].reserve ? `deja a ${unitName(id)} en la Reserva` : `coloca a ${unitName(id)}`;
  const text = goRes && g.units[id].reserve ? `${unitName(id)} se queda en la Reserva` : unitName(id);
  // película ágil: cada unidad, una sola línea corta; solo la última habla por el vox (y entonces sin línea aparte)
  if (film() && g.cfg.voxAgil && list.length > 1) talk = '';
  if (film() && talk) why = '';
  if (side === 'P' && film()) yield { title: `Circe · ${text}`, say: `Circe ${where}${why ? `: «${why}»` : '.'}`, focus: [id], mood: 'malvado' };
  else
    yield { title: side === 'E' ? 'Despliegue rival' : 'Despliegue', say: side === 'E' ? `${who} ${where}.${why ? `\n• ${text}: ${why}` : ''}` : `Despliegas ${text}.`, focus: [id], mood: 'pensando' };
  if (film() && talk) yield { title: `${who} · Despliegue`, vox: { who: side === 'P' ? 'circe' : 'cogitador', text: talk }, say: `${who} explica su despliegue por el vox.`, mood: 'pensando' };
  return id;
}

// ───────────── 11ª: destacamentos y Combat Doctrines del rival (Space Marines) ─────────────

/** El Cogitador (DeepSeek) elige sus destacamentos; el motor clásico usa los de por defecto. */
function* chooseDetachments(g: Game): Flow {
  let ids: string[] = [];
  let why = '';
  let arenga = '';
  const who = film() ? 'El Cogitador' : boss();
  // creador de ejércitos: la lista ya trae sus destacamentos
  if (g.cfg.listaE) ids = legalDetachments(g.cfg.listaE.detachments);
  if (!ids.length && deepseek()) {
    const options = PLAYABLE_SM.map((id) => {
      const d = detachmentDoc(id)!;
      return { id, label: `${d.name} · ${d.dp} DP · ${d.disposition} · ${d.rule[0]}: ${d.rule[1]} · En la simulación: ${d.engine}` };
    });
    const a = yield {
      title: `${who} elige destacamento…`,
      aiAsk: { phase: 'DESTACAMENTO', units: [{ id: '__det', name: `Destacamentos (presupuesto: ${DP_BUDGET} DP en Incursión)`, options }] },
      say: `${who} repasa el códice de 11ª: elige con qué destacamentos de Space Marines va a jugar (${DP_BUDGET} DP).`,
      mood: 'pensando',
    };
    try {
      const j = JSON.parse(typeof a === 'string' ? a : '') as { ids?: unknown; why?: string; arenga?: string };
      ids = legalDetachments(j.ids);
      why = say1(j.why);
      arenga = say1(j.arenga);
    } catch {
      /* sin respuesta: los de por defecto */
    }
  }
  if (!ids.length) ids = [...DEFAULT_SM_DETACHMENTS];
  g.detachments = ids;
  // Terminator Storm Force: la mejora del sargento de sus Terminators
  if (g.cfg.tsfFull && ids.includes('terminator_sf')) {
    let pick: string | undefined;
    const enh = g.cfg.listaE?.units.map((u) => u.enhancement) ?? [];
    if (g.cfg.listaE) pick = enh.includes('corporeum_reliquary') ? 'reliquary' : enh.includes('champion_of_the_first_company') ? 'champion' : 'none';
    else if (deepseek())
      pick = (yield* Mi.askAi(g, 'E', 'Mejora de Terminator Storm Force', [
        {
          id: '__mejora',
          name: 'Mejora (Enhancement) para el sargento de tus Terminators',
          options: [
            { id: 'champion', label: 'Champion of the First Company: sus ataques cuerpo a cuerpo tienen Lethal Hits (cada 6 al impactar hiere solo): ideal contra Terminators, vehículos y monstruos' },
            { id: 'reliquary', label: 'Corporeum Reliquary: si empiezan en la Reserva, pueden caer por Deep Strike ya en tu PRIMER Movimiento (ronda 1), no en la 2' },
          ],
        },
      ], 'Elige la mejora pensando en el ejército de tu rival y en tu plan para los Terminators.'))?.__mejora;
    if (pick !== 'none') g.enhancement = pick === 'reliquary' ? 'reliquary' : 'champion';
  }
  g.doctrineUsed = {};
  const docs = ids.map((id) => detachmentDoc(id)!);
  const uses = doctrineUses(ids);
  yield {
    title: `Destacamentos: ${docs.map((d) => d.name).join(' + ')}`,
    say: `${who} juega ${docs.map((d) => `${d.name.toUpperCase()} (${d.dp} DP) · ${d.rule[0]}: ${d.engine}`).join('\n')}\nRegla de ejército: COMBAT DOCTRINES. Assault ×${uses.assault}, Devastator ×${uses.devastator} y Tactical ×${uses.tactical} en toda la batalla.${why ? `\n🧠 ${why}` : ''}`,
    radio: arenga ? `${voice()}: «${arenga}»` : undefined,
    mood: 'preocupado',
  };
}

function doctrineLeft(g: Game): Doctrine[] {
  const uses = doctrineUses(g.detachments ?? []);
  return (['assault', 'devastator', 'tactical'] as Doctrine[]).filter((d) => (g.doctrineUsed?.[d] ?? 0) < uses[d]);
}

const nearestFoe = (g: Game, at: Pos) => Math.min(99, ...squads(g, 'P').map((t) => Math.hypot(g.units[t].x - at.x, g.units[t].y - at.y) - 2));
const maxRange = (g: Game, id: string) => Math.max(0, ...weaponsOf(g.units[id], 'RANGED').map((w) => w.rangeInches));

/** Motor clásico: guarda cada doctrina para su momento. */
function classicDoctrine(g: Game, left: Doctrine[]): Doctrine | null {
  const es = squads(g, 'E');
  if (left.includes('tactical') && es.some((id) => isEngaged(g, id) && roleOf(g, id) !== 'assault')) return 'tactical';
  if (left.includes('assault') && es.some((id) => !isEngaged(g, id) && roleOf(g, id) === 'assault' && nearestFoe(g, g.units[id]) > 8 && nearestFoe(g, g.units[id]) < 24)) return 'assault';
  if (left.includes('devastator') && g.round >= 2 && es.some((id) => !isEngaged(g, id) && roleOf(g, id) !== 'assault' && nearestFoe(g, g.units[id]) > maxRange(g, id))) return 'devastator';
  return null;
}

/** ¿Le compensa avanzar con la doctrina activa? */
function wantsAdvance(g: Game, id: string, p: Pos | null): boolean {
  const at = p ?? g.units[id];
  const role = roleOf(g, id);
  if (doctrineOn(g, 'assault') && role === 'assault') return nearestFoe(g, at) > 8 && nearestFoe(g, at) < 30;
  if (doctrineOn(g, 'devastator') && role !== 'assault' && role !== 'guardian') return nearestFoe(g, at) > maxRange(g, id);
  return false;
}

/** Tirada de avance del rival (Wrath of the Chapter repite los 1-2 de sus TACTICUS). */
function advanceRoll(g: Game, id: string): number {
  let r = rollD6();
  if (r <= 2 && hasDet(g, 'tacticus_af') && isTacticus(id, g.units[id].name)) r = rollD6();
  return r;
}

function fallbackSpot(g: Game, id: string, M: number): Pos | null {
  const u = g.units[id];
  const foes = engagedWith(g, id);
  if (!foes.length) return null;
  const cx = foes.reduce((a, f) => a + g.units[f].x, 0) / foes.length;
  const cy = foes.reduce((a, f) => a + g.units[f].y, 0) / foes.length;
  return approach(g, id, { x: u.x - (cx - u.x) * 3, y: u.y - (cy - u.y) * 3 }, M);
}

function* applyDoctrine(g: Game, d: Doctrine, why: string): Flow {
  g.doctrine = d;
  g.doctrineUsed = { ...g.doctrineUsed, [d]: (g.doctrineUsed?.[d] ?? 0) + 1 };
  const left = doctrineUses(g.detachments ?? [])[d] - (g.doctrineUsed[d] ?? 0);
  yield {
    title: `Combat Doctrine: ${DOCTRINE_NAME[d]}`,
    radio: `${voice()}: «¡${DOCTRINE_NAME[d]}! Por el Códice.»`,
    say: `COMBAT DOCTRINES (regla de ejército de 11ª): hasta su próxima Fase de Mando, sus unidades ${DOCTRINE_TEXT[d]}. ${left > 0 ? `Le queda otro uso de esta doctrina.` : 'Ya no podrá volver a elegirla.'}${why ? `\n🧠 ${why}` : ''}`,
    mood: 'preocupado',
  };
}

function shootOptions(g: Game, id: string, foe: Side = 'P') {
  const out: { id: string; label: string }[] = [{ id: 'none', label: 'no disparar' }];
  const only = engagedShooting(g, id);
  for (const t of squads(g, foe)) {
    if (only && !only.includes(t)) continue;
    if (!canSee(g, id, t) || !weaponsInRange(g, id, t, 'RANGED').length) continue;
    const plan = planAttack(g, id, t, 'RANGED', {});
    const o = attackOdds(plan.weapons, targetOf(g, t), plan.mods);
    out.push({
      id: `shoot:${t}`,
      label: `disparar a ${unitName(t)}: ~${o.damage.toFixed(1)} daño, ~${o.kills.toFixed(1)} bajas, ${Math.round(o.pWipe * 100)}% de aniquilarla${objectiveOf(g, t) ? ' (está en un objetivo)' : ''}`,
    });
  }
  if (foe === 'P') for (const a of Mi.actionOffers(g, id, 'E')) out.push({ id: `act:${a.key}:${a.obj ?? a.area ?? ''}`, label: `acción de misión en vez de disparar: ${a.label} (${a.hint})` });
  return out;
}

function chargeOptions(g: Game, id: string, foe: Side = 'P') {
  const out: { id: string; label: string }[] = [{ id: 'none', label: 'no cargar' }];
  for (const t of squads(g, foe).filter((x) => squadEdge(g, id, x) <= chargeRange(g))) {
    const n = chargeNeeded(g, id, t);
    out.push({ id: `charge:${t}`, label: `cargar a ${unitName(t)}: necesita ${n}" → ${Math.round(chargeP(g, n) * 100)}%` });
  }
  return out;
}

// ───────────── órdenes finas de DeepSeek: reparto de fuego por arma, combate y pactos ─────────────

const phaseKey = (g: Game) => `${g.round}|${g.turn}|${g.phase}`;
/** Guarda las órdenes de la fase (se suman a las ya dadas en esta misma fase). */
function setOrders(g: Game, side: Side, o: Record<string, string>) {
  const prev = g.aiOrders?.[side];
  g.aiOrders = { ...g.aiOrders, [side]: { key: phaseKey(g), o: { ...(prev?.key === phaseKey(g) ? prev.o : {}), ...o } } };
}
function orderOf(g: Game, side: Side, key: string): string | undefined {
  const r = g.aiOrders?.[side];
  return r?.key === phaseKey(g) ? r.o[key] : undefined;
}
const groupKey = (w: WeaponProfile) => w.optionGroup ?? w.id;

/** Reparto de fuego: una entrada por tipo de arma, con los blancos a los que llega y lo que haría a cada uno. */
function splitEntries(g: Game, id: string, side: Side): AiAsk['units'] {
  if (!Mi.aiDrives(g, side)) return [];
  const foe = other(side);
  const only = engagedShooting(g, id);
  const targets = squads(g, foe).filter((t) => (!only || only.includes(t)) && canSee(g, id, t));
  const groups = new Map<string, { name: string; opts: { id: string; label: string }[] }>();
  for (const t of targets) {
    for (const w of weaponsInRange(g, id, t, 'RANGED')) {
      const k = groupKey(w);
      const plan = planAttack(g, id, t, 'RANGED', { only: [w.id] });
      if (!plan.weapons.length) continue;
      const o = attackOdds(plan.weapons, targetOf(g, t), plan.mods);
      const gr = groups.get(k) ?? { name: w.name, opts: [] };
      if (!gr.opts.some((x) => x.id === `shoot:${t}`)) gr.opts.push({ id: `shoot:${t}`, label: `${unitName(t)}: ~${o.damage.toFixed(1)} daño, ~${o.kills.toFixed(1)} bajas${objectiveOf(g, t) ? ' (en un objetivo)' : ''}` });
      groups.set(k, gr);
    }
  }
  const useful = [...groups.entries()].filter(([, gr]) => gr.opts.length >= 2);
  if (groups.size < 2 || !useful.length) return [];
  return useful.map(([k, gr]) => ({
    id: `${id}@${k}`,
    name: `${unitName(id)} · ${gr.name}: a quién dispara ESTA arma (reparto de fuego)`,
    options: [{ id: 'igual', label: 'al mismo blanco que el resto de la unidad' }, ...gr.opts],
  }));
}
const SPLIT_NOTE =
  'REPARTO DE FUEGO: además de la orden de cada unidad, las claves "<unidad>@<arma>" te dejan mandar cada tipo de arma a un blanco distinto (por ejemplo, el arma antitanque al vehículo y los bólters a la infantería). "igual" = al mismo blanco que la unidad. Reparte cuando un arma rinda claramente más contra otro blanco; no repartas por repartir.';

/** Pactos Oscuros de Circe para esta fase: una entrada por unidad que puede pactar. */
function pactEntries(g: Game, ids: string[]): AiAsk['units'] {
  if (!Mi.aiDrives(g, 'P')) return [];
  return ids
    .filter((id) => keywordsOf(id).includes('HERETIC_ASTARTES') && !members(g, id).some((m) => m.harbored))
    .map((id) => {
      const ld = statsOf(g.units[id]).leadership;
      const opts = [
        { id: 'none', label: 'sin pacto: seguro, sin bonus' },
        { id: 'LETHAL', label: 'Lethal Hits: cada 6 al impactar hiere solo (contra R alta: vehículos, Terminators)' },
        { id: 'SUSTAINED', label: 'Sustained Hits 1: cada 6 al impactar da un impacto extra (contra infantería, muchos ataques)' },
      ];
      if (members(g, id).some((m) => kindOf(m.id) === 'possessed') && !g.bloodshedUsed && battle().cfg.bloodAny) opts.push({ id: 'BLOODL', label: 'Lethal + Unholy Bloodshed (UNA vez por batalla): Lethal Hits y además Devastating Wounds (los críticos al herir son mortales)' });
      if (members(g, id).some((m) => kindOf(m.id) === 'possessed') && !g.bloodshedUsed) opts.push({ id: 'BLOOD', label: 'Sustained + Unholy Bloodshed (UNA vez por batalla): además los críticos al herir son mortales' });
      return { id: `__pacto:${id}`, name: `${unitName(id)} · PACTO OSCURO (luego chequea 2D6 ≥ ${ld}: ${Math.round(p2d6(ld) * 100)}%; si falla, sufre mortales${members(g, id).some((m) => m.id === 'chaos_terminators') ? '; los Terminators con pacto REPITEN los impactos fallados' : ''})`, options: opts };
    });
}
const PACT_NOTE = 'PACTOS OSCUROS: las claves "__pacto:<unidad>" deciden el pacto de cada unidad en esta fase. El pacto cuesta un chequeo de Liderazgo (si falla, mortales): úsalo cuando el bonus compense el riesgo.';

/** Combate: a quién pega cada unidad trabada (y los pactos de Circe), decidido por DeepSeek al empezar la fase. */
function* fightOrders(g: Game): Flow {
  for (const s of ['P', 'E'] as Side[]) {
    if (!Mi.aiDrives(g, s)) continue;
    const mine = squads(g, s).filter((id) => isEngaged(g, id) && !g.units[id].fought);
    const units: AiAsk['units'] = [];
    for (const id of mine) {
      const ts = engagedWith(g, id);
      if (ts.length < 2) continue;
      units.push({
        id,
        name: `${unitName(id)} (trabada con ${ts.length} unidades)`,
        options: ts.map((t) => {
          const plan = planAttack(g, id, t, 'MELEE', {});
          const o = attackOdds(plan.weapons, targetOf(g, t), plan.mods);
          return { id: `fight:${t}`, label: `pegar a ${unitName(t)}: ~${o.damage.toFixed(1)} daño, ~${o.kills.toFixed(1)} bajas, ${Math.round(o.pWipe * 100)}% de aniquilarla${objectiveOf(g, t) ? ' (en un objetivo)' : ''}` };
        }),
      });
    }
    if (s === 'P') units.push(...pactEntries(g, mine));
    if (battle().cfg.freeForm)
      for (const id of mine) {
        const opts = consolOptions(g, id);
        if (opts.length > 1) units.push({ id: `__consol:${id}`, name: `${unitName(id)} · CONSOLIDACIÓN tras pegar`, options: opts });
      }
    if (!units.length) continue;
    const plan = yield* askBrain(g, {
      phase: 'COMBATE',
      side: s === 'P' ? 'P' : undefined,
      units,
      note: `FASE DE COMBATE: primero pegan las unidades que cargaron; luego, alternando, las demás trabadas. Antes de pegar, cada unidad se reagrupa sola (hasta 3" por miniatura) para que peguen las máximas: solo pegan las miniaturas a ${engageRange()}" de su rival o tocando a una que lo está. Para cada unidad trabada con varias, elige a quién pega.${s === 'P' ? ` ${PACT_NOTE}` : ''}${battle().cfg.freeForm ? ` ${CONSOL_NOTE}` : ''}`,
    });
    if (plan) setOrders(g, s, plan.o);
  }
}

function* askBrain(g: Game, ask: AiAsk): Generator<Step, AiPlan | null, Answer> {
  if (!ask.units.length) return null;
  const who = ask.side === 'P' ? 'Circe' : film() ? 'El Cogitador' : boss();
  const a = yield { title: `${who} piensa…`, aiAsk: ask, say: `${who} estudia el campo de batalla: ${PHASE_NAME[ask.phase]}.`, mood: 'pensando' };
  const plan = parsePlan(a);
  const talk = plan?.comentario?.replace(/\s+/g, ' ').trim().slice(0, 1400); // ya viene recortado por frases
  if (film() && talk)
    yield { title: `${who} · ${PHASE_NAME[ask.phase]}`, vox: { who: ask.side === 'P' ? 'circe' : 'cogitador', text: talk }, say: `${who} explica su plan por el vox.`, mood: 'pensando' };
  else if (ask.side === 'P' && talk) yield { title: `Circe · ${PHASE_NAME[ask.phase]}`, say: `Circe, por el vox de mando: «${say1(talk)}»`, mood: 'malvado' };
  return plan;
}

// ───────────── Estratagemas decididas por DeepSeek: un paso al empezar cada fase ─────────────
// Cada bando que dirige DeepSeek repasa las estratagemas que puede pagar y que sirven en esta fase, y decide.
// Su decisión manda: las de Circe que se pueden preparar quedan preparadas (se gastan solas al llegar su momento) y
// las que el motor ofrece con una pregunta se contestan según lo decidido; el Cogitador usa Armour of Contempt y el
// Command Re-roll solo si los eligió. Sin respuesta (DeepSeek caído), se vuelve a las reglas de siempre.

const stratKey = (g: Game) => `${g.round}|${g.turn}|${g.phase}`;
/** ¿Qué decidió DeepSeek sobre esta estratagema en la fase en curso? null = no se le preguntó. */
export function aiSays(g: Game, side: Side, key: string): boolean | null {
  const p = g.aiStrat?.[side];
  if (!p || p.phase !== stratKey(g) || !p.asked.includes(key)) return null;
  return p.use.includes(key);
}
const aiDrivesStrats = (side: Side) => film() || (side === 'E' && battle().cfg.brain === 'deepseek');
const ARMABLE = new Set(['obdurate', 'warpcharged', 'epic', 'scour', 'raiders']);
const STRAT_NAME: Record<string, string> = {
  reroll: 'Command Re-roll',
  obdurate: 'Unfailingly Obdurate',
  warpcharged: 'Warpcharged Engines',
  epic: 'Epic Challenge',
  scour: 'Scour and Seize',
  raiders: 'Opportunistic Raiders',
  ingress: 'Rapid Ingress',
  counter: 'Counter-Offensive',
  contempt: 'Armour of Contempt',
};

/** Estratagemas que ese bando puede pagar y que tienen sentido en la fase en curso. */
function stratOptions(g: Game, side: Side, active: Side): AiAsk['units'] {
  const ph = g.phase;
  const out: AiAsk['units'] = [];
  const add = (key: string, cost: number, when: string) => {
    if (!canUse(g, side, key, cost)) return;
    out.push({
      id: key,
      name: `${STRAT_NAME[key]} (${cost} PM)`,
      options: [
        { id: 'usar', label: `USAR: ${when}` },
        { id: 'guardar', label: 'Guardar los PM para otra fase' },
      ],
    });
  };
  const mine = side === active;
  const engaged = squads(g, side).some((id) => isEngaged(g, id));
  if (side === 'P') {
    if (ph === 'DISPARO' || (ph === 'CARGA' && mine) || (ph === 'COMBATE' && engaged)) add('reroll', 1, 'repites tu próxima tirada fallida de esta fase (un dado de impactar o herir, una salvación, el test de Pacto Oscuro o la carga)');
    if (mine && ph === 'MOVIMIENTO' && g.units.lord_discordant?.alive > 0 && !g.units.lord_discordant.reserve) add('warpcharged', 1, 'si el Lord Discordant avanza, +6" fijos en vez de tirar el dado');
    if ((!mine && ph === 'DISPARO') || (ph === 'COMBATE' && engaged)) add('obdurate', 1, 'el próximo ataque del rival contra ti en esta fase tiene −1 FP');
    if (!mine && ph === 'MOVIMIENTO' && g.round >= 2 && Object.values(g.units).some((u) => u.side === 'P' && u.reserve && u.alive > 0)) add('ingress', 1, 'al final del movimiento rival bajas YA una unidad de la Reserva (a más de 9" de todos)');
    if (ph === 'COMBATE' && engaged) {
      add('epic', 1, 'tu próximo combate de un PERSONAJE contra una unidad con líder: todos sus ataques ganan Precision');
      add('scour', 1, 'tu próximo combate contra una unidad con líder que pise un objetivo: Precision');
      if (mine) add('raiders', 1, 'al final del combate, la primera unidad tuya que haya peleado se retira (6", o 12" si es MOUNTED)');
      if (!mine) add('counter', 2, 'tras pegar una unidad rival, una tuya trabada interrumpe y lucha antes');
    }
  } else {
    if (hasContempt(g) && ((!mine && ph === 'DISPARO') || (ph === 'COMBATE' && engaged))) add('contempt', 1, 'el primer ataque fuerte de Circe contra ti en esta fase tiene −1 FP');
    if (mine && ph === 'CARGA') add('reroll', 1, 'si falla una carga, la repites');
    // estratagemas de sus destacamentos: se preparan sobre una unidad (u objetivo) y se pagan al hacer efecto
    for (const { strat: st, units, objs } of smOptions(g, active)) {
      const opts =
        st.target === 'unit'
          ? units.map((id) => ({ id: `usar:${id}`, label: `USAR con ${unitName(id)}: ${st.effect}` }))
          : st.target === 'objective'
            ? objs.map((o) => ({ id: `usar:${o}`, label: `USAR sobre ${Mi.objLabel(g, o, 'E')} (${g.control[o] === 'E' ? 'ahora es tuyo' : 'ahora NO es tuyo: solo sirve si lo controlas al acabar el movimiento'}): ${st.effect}` }))
            : [{ id: 'usar', label: `USAR: ${st.effect}` }];
      out.push({ id: st.key, name: `${st.name} (${st.cp} PM) · ${st.timing}`, options: [...opts, { id: 'guardar', label: 'Guardar los PM para otra fase' }] });
    }
  }
  return out;
}

function* stratCheck(g: Game, active: Side): Flow {
  if (!g.cfg.stratCheck) return;
  for (const side of [active, other(active)]) {
    if (!aiDrivesStrats(side)) continue;
    if (side === 'P') {
      g.armed = []; // lo preparado en otra fase y no gastado se olvida: se decide de nuevo
      g.cmdArmed = false;
    }
    const units = stratOptions(g, side, active);
    const plan0 = { phase: stratKey(g), asked: [] as string[], use: [] as string[] };
    g.aiStrat = { ...g.aiStrat, [side]: plan0 };
    if (!units.length) continue;
    const who = side === 'P' ? 'Circe' : film() ? 'El Cogitador' : boss();
    const a = yield {
      title: `${who} · Estratagemas`,
      aiAsk: { phase: g.phase as AiAsk['phase'], side, units, strat: true },
      say: `${who} repasa sus estratagemas para la fase de ${PHASE_NAME[g.phase]} (${g.cp[side]} PM): ${units.map((u) => u.name).join(', ')}.`,
      mood: 'pensando',
    };
    const plan = parsePlan(a);
    if (!plan) continue; // sin respuesta: deciden las reglas de siempre
    plan0.asked = units.map((u) => u.id);
    plan0.use = plan0.asked.filter((k) => plan.o[k]?.startsWith('usar'));
    if (side === 'E')
      for (const k of plan0.use) {
        if (!k.startsWith('sm_')) continue;
        const where = plan.o[k].split(':')[1];
        g.smArmed = [...(g.smArmed ?? []).filter((a) => a.key !== k), { key: k, phase: stratKey(g), ...(where && g.units[where] ? { unit: where } : where ? { obj: where } : {}) }];
      }
    if (side === 'P')
      for (const k of plan0.use) {
        if (k === 'reroll') g.cmdArmed = true;
        else if (ARMABLE.has(k)) g.armed = [...(g.armed ?? []), k];
      }
    const why = plan0.use.map((k) => (plan.why[k] ? `${SM_STRATS.find((x) => x.key === k)?.name ?? STRAT_NAME[k]}: ${say1(plan.why[k])}` : '')).filter(Boolean);
    const talk = plan.comentario?.replace(/\s+/g, ' ').trim().slice(0, 900);
    yield {
      title: `${who} · Estratagemas`,
      say: plan0.use.length
        ? `${who} ${side === 'P' ? 'prepara' : 'decide usar'}: ${plan0.use.map((k) => { const sm = SM_STRATS.find((x) => x.key === k); const w = plan.o[k].split(':')[1]; return `${sm?.name ?? STRAT_NAME[k]}${w && g.units[w] ? ` (${unitName(w)})` : w ? ` (${Mi.objLabel(g, w, null)})` : ''}`; }).join(', ')}.${why.length ? `\n${why.join('\n')}` : ''}`
        : `${who} no gasta PM en esta fase (le quedan ${g.cp[side]}).${plan.why[units[0].id] ? ` «${say1(plan.why[units[0].id])}»` : ''}`,
      vox: film() && talk ? { who: side === 'P' ? 'circe' : 'cogitador', text: talk } : undefined,
      mood: side === 'P' ? 'malvado' : 'pensando',
    };
  }
}

/** Respuesta de Circe a una pregunta de estratagema según lo que decidió al empezar la fase (null = no lo decidió). */
const STRAT_SAY: [RegExp, string][] = [
  [/RAPID INGRESS/, 'ingress'],
  [/COUNTER-OFFENSIVE/, 'counter'],
  [/OPPORTUNISTIC RAIDERS/, 'raiders'],
  [/WARPCHARGED ENGINES/, 'warpcharged'],
  [/UNFAILINGLY OBDURATE/, 'obdurate'],
  [/COMMAND RE-ROLL/, 'reroll'],
];
function stratAnswer(g: Game, st: Step): Answer | null {
  const cs = st.choice;
  if (!cs?.length) return null;
  const ids = cs.map((c) => c.id);
  if (ids.includes('epic') || ids.includes('scour')) {
    const e = aiSays(g, 'P', 'epic');
    const s = aiSays(g, 'P', 'scour');
    if (e === null && s === null) return null;
    if (e && ids.includes('epic')) return 'epic';
    if (s && ids.includes('scour')) return 'scour';
    return ids.includes('none') ? 'none' : null;
  }
  const key = STRAT_SAY.find(([re]) => re.test(st.say ?? ''))?.[1];
  const v = key ? aiSays(g, 'P', key) : null;
  if (v === null) return null;
  const no = cs.find((c) => c.id === 'no' || c.id === 'none' || c.tone === 'gray');
  const yes = cs.find((c) => c !== no);
  return (v ? yes : no)?.id ?? null;
}

// ───────────── Modo película: Circe (Caos) contra el Cogitador (Imperio) ─────────────
// Circe dirige tu ejército: elige con DeepSeek una orden por unidad y fase, y el motor la ejecuta con las
// mismas reglas que usas tú (runAction). Las preguntas pequeñas (pactos, blancos, estratagemas) las contesta
// el piloto automático de forma determinista, así que el registro solo guarda los planes y las repeticiones
// salen idénticas sin volver a llamar a DeepSeek.

const film = () => !!battle().cfg.film;
/** 2 contra 2: unidades tuyas que dirige Circe (no en la película, donde ya lo dirige todo). */
const duo = () => (battle().cfg.film ? [] : (battle().cfg.duo ?? []));
const duoOwns = (id: string) => duo().includes(id);
let circeActing = false;
const voice = () => (film() ? 'El Cogitador' : boss());
let intent: { unit: string; dest?: Pos; target?: string } | null = null;
let curShot: { unit: string; group: string } | null = null; // arma de Circe que está eligiendo blanco (reparto de fuego)
let autoGuard = 0;

/** El punto legal (según el modo) más cercano a `want`. */
function spotNear(g: Game, id: string, max: number, mode: MoveMode, want: Pos): Pos | null {
  const u = g.units[squadOf(g, id)];
  let best: Pos | null = null;
  let bestD = Infinity;
  const tryP = (p: Pos) => {
    if (p.x < 1 || p.y < 1 || p.x > 59 || p.y > 43) return;
    if (checkDestination(g, id, p, max, mode)) return;
    const d = Math.hypot(p.x - want.x, p.y - want.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  };
  if (max >= 50 || u.x < 0) {
    for (let x = 2; x <= 58; x += 2) for (let y = 2; y <= 42; y += 2) tryP({ x, y });
  } else {
    for (const f of [1, 0.8, 0.6, 0.4, 0.2]) for (let k = 0; k < 24; k++) tryP({ x: u.x + Math.cos((k / 24) * 2 * Math.PI) * max * f, y: u.y + Math.sin((k / 24) * 2 * Math.PI) * max * f });
  }
  return best;
}

/** A dónde tira una unidad sin orden concreta: el enemigo o el objetivo no suyo más cercano. */
function goalFor(g: Game, id: string): Pos | null {
  const u = g.units[squadOf(g, id)];
  const from = u.x < 0 ? { x: 30, y: 22 } : u;
  const pts: Pos[] = [...g.objs.filter((o) => g.control[o.id] !== u.side), ...squads(g, other(u.side)).map((t) => g.units[t])];
  return pts.sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y))[0] ?? null;
}

/** Contesta por Circe cualquier pregunta que no sea el plan de fase. Determinista. */
function autoAnswer(g: Game, st: Step): Answer {
  if (++autoGuard > 150) return st.choice ? (st.choice.find((c) => ['no', 'stop', 'none', 'keep', 'skip'].includes(c.id)) ?? st.choice[st.choice.length - 1]).id : null;
  if (st.free) return undefined;
  if (st.pickPoint) {
    const { unit, max, mode } = st.pickPoint;
    const it = intent && squadOf(g, intent.unit) === squadOf(g, unit) ? intent : null;
    if (it?.dest) {
      const d = it.dest;
      it.dest = undefined; // se usa una vez: si ya no cabe, se busca otro sitio
      if (!checkDestination(g, unit, d, max, mode)) return d;
    }
    const want = it?.target && g.units[it.target] ? g.units[it.target] : goalFor(g, unit);
    return want ? spotNear(g, unit, max, mode, want) : null;
  }
  if (st.pickUnit) {
    const c = st.pickUnit.candidates;
    const split = curShot ? orderOf(g, 'P', `${curShot.unit}@${curShot.group}`) : undefined;
    if (split?.startsWith('shoot:') && c.includes(split.slice(6))) return split.slice(6);
    if (intent?.target && c.includes(intent.target)) return intent.target;
    return [...c].sort((a, b) => woundsLeft(g, a) - woundsLeft(g, b))[0];
  }
  if (!st.choice?.length) return undefined;
  const planned = stratAnswer(g, st);
  if (planned !== null) return planned;
  const cs = st.choice;
  const ids = cs.map((c) => c.id);
  if (ids.includes('LETHAL')) {
    const pact = st.focus?.[0] ? orderOf(g, 'P', `__pacto:${st.focus[0]}`) : undefined;
    if (pact && ids.includes(pact)) return pact;
    if (ids.includes('BLOODL') && g.round >= 2) {
      const t = intent?.target && g.units[intent.target] ? intent.target : null;
      return t && statsOf(g.units[t]).toughness >= 8 ? 'BLOODL' : 'BLOOD';
    }
    if (ids.includes('BLOOD') && g.round >= 2) return 'BLOOD';
    const t = intent?.target && g.units[intent.target] ? intent.target : null;
    return t && statsOf(g.units[t]).toughness >= 8 ? 'LETHAL' : 'SUSTAINED';
  }
  if (ids.includes('inherent')) return 'inherent';
  if (ids.includes('epic') || ids.includes('scour')) return g.cp.P >= 2 ? (ids.includes('epic') ? 'epic' : 'scour') : 'none';
  if (ids.includes('keep')) {
    const i = Mi.aiDiscardIndex(g, 'P');
    return i >= 0 && ids.includes(String(i)) ? String(i) : 'keep';
  }
  if (ids.includes('stop')) return cs.find((c) => c.id !== 'stop')?.id ?? 'stop';
  if (ids.includes('yes') && ids.includes('no')) {
    const strat = cs.find((c) => c.id === 'yes')!.label;
    if (!/PM/.test(strat)) return 'yes';
    const cost = /2 PM/.test(strat) ? 2 : 1;
    return g.cp.P >= cost + 1 || (g.cp.P >= cost && g.round >= 4) ? 'yes' : 'no';
  }
  if (ids.includes('no')) return g.cp.P >= 3 ? cs.find((c) => c.id !== 'no')!.id : 'no';
  return (cs.find((c) => c.tone !== 'gray') ?? cs[0]).id;
}

/** Envuelve el bucle de juego: las preguntas del bando del Caos las contesta Circe sin parar la película. */
function* autoPilot(g: Game, inner: Flow): Flow {
  let ans: Answer = undefined;
  for (;;) {
    const r = inner.next(ans);
    if (r.done) return;
    const st = r.value;
    const ask = !!(st.choice || st.pickPoint || st.pickUnit || st.free);
    if (st.aiAsk || !ask) {
      autoGuard = 0;
      ans = yield st;
      continue;
    }
    ans = autoAnswer(g, st);
  }
}

/** Una orden por defecto si DeepSeek no contesta (motor clásico para Circe). */
function circeDefault(g: Game, id: string, phase: AiAsk['phase'], opts: { id: string }[]): string {
  if (phase === 'MOVIMIENTO')
    return (
      opts.find((o) => o.id.startsWith('act:deep') || o.id.startsWith('act:edge'))?.id ??
      opts.find((o) => o.id.startsWith('obj:') && g.control[o.id.slice(4)] !== 'P')?.id ??
      opts.find((o) => o.id.startsWith('foe:'))?.id ??
      'stay'
    );
  if (phase === 'DISPARO') {
    const shots = opts.filter((o) => o.id.startsWith('shoot:')).map((o) => ({ o: o.id, e: expected(g, id, o.id.slice(6), 'RANGED', {}, 12).dmg }));
    return shots.sort((a, b) => b.e - a.e)[0]?.o ?? 'none';
  }
  const ch = opts.filter((o) => o.id.startsWith('charge:')).map((o) => ({ o: o.id, p: chargeP(g, chargeNeeded(g, id, o.id.slice(7))) }));
  const best = ch.sort((a, b) => b.p - a.p)[0];
  return best && best.p >= 0.4 ? best.o : 'none';
}

/** Fase de Circe: pide el plan a DeepSeek (queda en el registro) y lo ejecuta unidad a unidad. */
function* circePhase(g: Game, phase: AiAsk['phase'], only?: string[]): Flow {
  const units: AiAsk['units'] = [];
  const dests: Record<string, Record<string, Pos | null>> = {};
  for (const id of (phase === 'MOVIMIENTO'
    ? [
        ...squads(g, 'P'),
        ...Object.values(g.units)
          .filter((u) => u.side === 'P' && u.reserve && u.alive > 0 && !u.attachedTo)
          .map((u) => u.id),
      ]
    : squads(g, 'P')
  ).filter((i) => !only || only.includes(i))) {
    const acts = actionsFor(g, id);
    let options: { id: string; label: string }[] = [];
    if (phase === 'MOVIMIENTO') {
      if (g.units[id].reserve) {
        const a = acts.find((x) => x.id === 'deep' || x.id === 'edge');
        if (!a) continue;
        options = [
          { id: 'stay', label: 'seguir en la Reserva' },
          ...squads(g, 'E').map((t) => ({ id: `act:${a.id}:${t}`, label: `${a.id === 'deep' ? 'Deep Strike' : 'entrar por un borde'} cerca de ${unitName(t)} (a más de 9")` })),
        ];
      } else {
        if (!acts.some((x) => x.id === 'move')) {
          if (acts.some((x) => x.id === 'fallback'))
            options = [
              { id: 'stay', label: 'seguir luchando (trabada)' },
              { id: 'act:fallback', label: 'retirarse del combate (Fall Back)' },
            ];
          else continue;
        } else {
          const mo = moveOptions(g, id, 'E');
          dests[id] = Object.fromEntries(mo.map((o) => [o.id, o.to]));
          options = mo.map(({ id: oid, label }) => ({ id: oid, label }));
        }
      }
    } else if (phase === 'DISPARO') {
      if (!acts.some((x) => x.id === 'shoot') && !acts.some((x) => x.id === 'grenades' || x.id.startsWith('mis:'))) continue;
      options = acts.some((x) => x.id === 'shoot') ? shootOptions(g, id, 'E') : [{ id: 'none', label: 'no disparar' }];
      for (const a of acts) if (a.id === 'grenades' || a.id === 'spirits' || a.id.startsWith('mis:')) options.push({ id: `act:${a.id}`, label: `${a.label}${a.hint ? ` (${a.hint})` : ''}` });
    } else {
      if (!acts.some((x) => x.id === 'charge')) continue;
      options = chargeOptions(g, id, 'E');
    }
    if (options.length > 1) units.push({ id, name: unitName(id), options });
  }
  if (!units.length) return;
  const formas = phase === 'MOVIMIENTO' && battle().cfg.freeForm ? units.filter((u) => dests[u.id]).map((u) => formaEntry(g, u.id)) : [];
  const extra = phase === 'DISPARO' ? [...units.flatMap((u) => splitEntries(g, u.id, 'P')), ...pactEntries(g, units.map((u) => u.id))] : formas;
  const plan = yield* askBrain(g, { phase, side: 'P', units: [...units, ...extra], note: phase === 'DISPARO' && extra.length ? `${SPLIT_NOTE} ${PACT_NOTE}` : formas.length ? FORMA_NOTE : undefined });
  applyFormas(g, plan?.o);
  if (plan && Mi.aiDrives(g, 'P')) setOrders(g, 'P', plan.o);
  if (plan?.arenga) yield { title: `Circe · ${PHASE_NAME[phase]}`, radio: `Circe: «${say1(plan.arenga)}»`, say: `Circe da sus órdenes para la fase de ${PHASE_NAME[phase]}.`, mood: 'malvado' };
  for (const u of units) {
    if (g.over || g.units[u.id].alive <= 0) continue;
    const pick = plan?.o[u.id] && u.options.some((o) => o.id === plan.o[u.id]) ? plan.o[u.id] : circeDefault(g, u.id, phase, u.options);
    if (pick === 'stay' || pick === 'none') continue;
    const why = plan?.why[u.id] ? say1(plan.why[u.id]) : '';
    // el blanco elegido al planear la fase puede haber caído ya por otra unidad: se dice, en vez de anunciar un disparo a un muerto
    const planned = /^(shoot|charge):(.+)$/.exec(pick)?.[2];
    const gone = planned && (!g.units[planned] || g.units[planned].alive <= 0);
    const label = gone
      ? `${unitName(planned)} ya ha caído antes de que ${u.name} actúe: ${pick.startsWith('shoot:') ? 'dispara al blanco más tocado que tenga a tiro' : 'busca otra carga posible'}`
      : (u.options.find((o) => o.id === pick)?.label ?? pick);
    if (why) yield { title: `Circe · ${u.name}`, say: `${label}.\n«${why}»`, focus: [u.id], mood: 'malvado' };
    let action = '';
    intent = { unit: u.id };
    if (pick.startsWith('obj:') || pick.startsWith('foe:') || pick.startsWith('away:')) {
      action = 'move';
      intent.dest = dests[u.id]?.[pick] ?? undefined;
      if (pick.startsWith('foe:')) intent.target = pick.slice(4);
    } else if (pick.startsWith('shoot:')) {
      action = 'shoot';
      intent.target = pick.slice(6);
    } else if (pick.startsWith('charge:')) {
      action = 'charge';
      intent.target = pick.slice(7);
    } else if (pick.startsWith('act:')) {
      const [, a, t] = /^act:([^:]+(?::[^:]*:[^:]*)?)(?::(.+))?$/.exec(pick) ?? [];
      if (pick.startsWith('act:mis:')) action = pick.slice(4);
      else {
        action = a ?? '';
        if (t && g.units[t]) intent.target = t;
      }
    }
    if (action && (g.units[u.id].reserve || actionsFor(g, u.id).some((x) => x.id === action) || action === 'deep' || action === 'edge')) yield* runAction(g, u.id, action);
    intent = null;
    if (checkWipe(g)) return;
  }
}

function* enemyTurn(g: Game): Flow {
  g.turn = 'E';
  resetTurnFlags(g, 'E');
  Mi.startTurn(g);
  g.phase = 'MANDO';
  g.used = [];
  g.cp.P += 1;
  g.cp.E += 1;
  const lostUnits = squads(g, 'E').length < battle().scenario.enemies.length;
  if ((g.vp.P >= g.vp.E + 10 || g.warlordDead || (lostUnits && g.round >= 3)) && g.mood !== 'furioso') {
    g.mood = 'furioso';
    yield {
      title: `Ronda ${g.round} · ${film() ? 'Turno del Cogitador' : 'Turno rival'}`,
      radio: line('furious'),
      say: film() ? `${boss()} cambia de táctica: va a por la legión de Circe. Circe también gana 1 PM (tiene ${g.cp.P}).` : `${boss()} cambia de táctica: deja los objetivos y va a por ti. Tú también ganas 1 PM (tienes ${g.cp.P}).`,
      mood: 'preocupado',
      intensity: 0.7,
    };
  } else {
    const k = g.round === 1 ? 'start' : g.vp.E > g.vp.P ? 'ahead' : g.vp.E < g.vp.P ? 'behind' : 'start';
    yield { title: `Ronda ${g.round} · ${film() ? 'Turno del Cogitador' : 'Turno rival'}`, radio: line(k), say: film() ? `Turno del Cogitador. En su Fase de Mando Circe también gana 1 PM (tiene ${g.cp.P}).` : `Turno del rival. En su Fase de Mando tú también ganas 1 PM (tienes ${g.cp.P}).`, mood: 'pensando', intensity: 0.5 };
  }

  yield* commandMissions(g, 'E');
  if (g.cfg.stratCheck || g.cfg.smStrats) {
    yield* stratCheck(g, 'E');
    const fe = commandStrats(g);
    if (fe) yield { title: `${voice()} · Estratagema`, say: fe, focus: g.forEmperor ? [g.forEmperor] : undefined, mood: 'preocupado' };
  }

  // Regla de ejército: marca tu unidad más peligrosa (Oath of Moment y equivalentes).
  // Los Space Marines de 11ª usan Combat Doctrines en su lugar (se eligen abajo, con el plan de movimiento).
  const cmd = battle().commander;
  if (smArmy()) g.doctrine = null;
  if (g.difficulty !== 'recluta' && !smArmy()) {
    const foes = squads(g, 'P');
    const pick = foes.sort((a, b) => unitValue(b) * (objectiveOf(g, b) ? 1.5 : 1) - unitValue(a) * (objectiveOf(g, a) ? 1.5 : 1))[0];
    if (pick && pick !== g.oath) {
      g.oath = pick;
      yield {
        title: cmd.mark,
        radio: `${boss()}: «${cmd.markLine.replace('{u}', unitName(pick))}»`,
        say: `${cmd.mark.toUpperCase()}, la regla de su ejército: el rival marca a ${unitName(pick)}. REPITE los impactos fallados contra esa unidad${DIFFICULTY[g.difficulty].oathWounds ? ' y los 1 al herir' : ''} hasta que marque a otra. Escóndela o acepta el golpe.`,
        focus: [pick],
        guide: pick,
        mood: 'preocupado',
      };
    }
  }

  // Movimiento
  g.phase = 'MOVIMIENTO';
  g.used = [];
  yield* stratCheck(g, 'E');
  const arrows: Arrow[] = [];
  const moved: string[] = [];
  const brain = deepseek();
  const docs = smArmy() && g.difficulty !== 'recluta' ? doctrineLeft(g) : [];
  const canAdv = docs.includes('assault') || docs.includes('devastator');
  const mOpts: Record<string, MoveOpt[]> = {};
  if (brain)
    for (const id of squads(g, 'E')) {
      if (!isEngaged(g, id)) mOpts[id] = moveOptions(g, id, 'P', canAdv);
      else if (docs.includes('tactical'))
        mOpts[id] = [
          { id: 'stay', label: 'seguir trabada en combate', to: null },
          { id: 'fallback', label: 'RETIRARSE del combate (solo si eliges Tactical Doctrine: después aún puede disparar y cargar)', to: null },
        ];
    }
  const askUnits = Object.entries(mOpts).map(([id, os]) => ({ id, name: unitName(id), options: os.map(({ id: oid, label }) => ({ id: oid, label })) }));
  // Corporeum Reliquary: los Terminators pueden hacer su ingress ya en la ronda 1
  const eRes = g.round >= 2 ? enemyReserves(g) : g.enhancement === 'reliquary' ? enemyReserves(g).filter((id) => keywordsOf(id).includes('TERMINATOR') || /terminator/i.test(g.units[id].name)) : [];
  if (brain)
    for (const id of eRes)
      askUnits.push({
        id,
        name: `${unitName(id)} (EN LA RESERVA: puede caer por Deep Strike a más de 9" de todo enemigo)`,
        options: [
          { id: 'stay', label: g.round >= 3 ? 'seguir en la Reserva (¡se PIERDE al final de esta ronda 3!)' : 'seguir en la Reserva un turno más' },
          ...g.objs.map((o) => ({
            id: `ds:obj:${o.id}`,
            label: `Deep Strike junto al objetivo ${Mi.objLabel(g, o.id, 'E')} (${g.control[o.id] === 'E' ? 'tuyo' : g.control[o.id] === 'P' ? 'del rival' : 'libre'})`,
          })),
          ...squads(g, 'P').map((t) => ({ id: `ds:foe:${t}`, label: `Deep Strike lo más cerca posible de ${unitName(t)} (a más de 9")` })),
        ],
      });
  if (brain && docs.length) {
    const uses = doctrineUses(g.detachments ?? []);
    askUnits.unshift({
      id: '__doctrina',
      name: 'COMBAT DOCTRINE de este turno (regla de ejército: cada doctrina tiene usos limitados por batalla)',
      options: [
        { id: 'none', label: 'ninguna: guardarlas para otro turno' },
        ...docs.map((d) => ({ id: d, label: `${DOCTRINE_NAME[d]}: ${DOCTRINE_TEXT[d]} (usos restantes: ${uses[d] - (g.doctrineUsed?.[d] ?? 0)})` })),
      ],
    });
  }
  if (brain && battle().cfg.freeForm) for (const id of squads(g, 'E')) if (!isEngaged(g, id) && askUnits.some((x) => x.id === id)) askUnits.push(formaEntry(g, id));
  const mPlan = brain ? yield* askBrain(g, { phase: 'MOVIMIENTO', units: askUnits, note: battle().cfg.freeForm ? FORMA_NOTE : undefined }) : null;
  applyFormas(g, mPlan?.o);
  if (docs.length) {
    const pick = mPlan?.o.__doctrina as Doctrine | undefined;
    const d = mPlan ? (pick && docs.includes(pick) ? pick : null) : classicDoctrine(g, docs);
    if (d) yield* applyDoctrine(g, d, mPlan ? say1(mPlan.why.__doctrina) : '');
  }
  const whyMove: string[] = [];
  const moveNotes: string[] = [];
  for (const id of squads(g, 'E')) {
    const u = g.units[id];
    const from = { x: u.x, y: u.y };
    const M = statsOf(u).movement;
    if (isEngaged(g, id)) {
      // Tactical Doctrine: se retira y aún puede disparar y cargar
      if (!doctrineOn(g, 'tactical')) continue;
      if (!(mPlan ? mPlan.o[id] === 'fallback' : roleOf(g, id) !== 'assault')) continue;
      const q = fallbackSpot(g, id, M);
      if (!q) continue;
      moveSquad(g, id, q);
      u.moved = true;
      u.fellBack = true;
      arrows.push({ from, to: id, kind: 'move' });
      moved.push(id);
      moveNotes.push(`${unitName(id)} se retira del combate (Tactical Doctrine)`);
      if (mPlan?.why[id]) whyMove.push(`• ${unitName(id)}: ${say1(mPlan.why[id])}`);
      continue;
    }
    let p: Pos | null;
    let adv = 0;
    if (mPlan) {
      const pick = mOpts[id]?.find((o) => o.id === mPlan.o[id]) ?? mOpts[id]?.find((o) => o.id === 'motor');
      if (pick?.goal) {
        if (doctrineOn(g, 'assault') || doctrineOn(g, 'devastator')) adv = advanceRoll(g, id);
        p = approach(g, id, pick.goal, M + adv, pick.keep ?? 0);
        if (!p) adv = 0;
      } else {
        p = pick?.to ?? null;
        if (pick && p && checkDestination(g, id, p, M, 'move')) p = null; // ya no cabe (otra unidad se puso ahí)
      }
      if (mPlan.why[id]) whyMove.push(`• ${unitName(id)}: ${say1(mPlan.why[id])}`);
    } else {
      p = aiMove(g, id);
      if (docs.length && wantsAdvance(g, id, p)) {
        const extra = advanceRoll(g, id);
        const q = aiMove(g, id, M + extra);
        if (q) {
          p = q;
          adv = extra;
        }
      }
    }
    if (!p) continue;
    moveSquad(g, id, p);
    u.moved = true;
    if (adv) {
      u.advanced = true;
      moveNotes.push(`${unitName(id)} AVANZA ${M}"+${adv}" (${DOCTRINE_NAME[g.doctrine!]})`);
    }
    arrows.push({ from, to: id, kind: 'move' });
    moved.push(id);
  }
  // Refuerzos: Deep Strike desde la Reserva (ronda 2 en adelante)
  for (const id of eRes) {
    let target: Pos | null = null;
    const pick = mPlan?.o[id];
    if (mPlan && typeof pick === 'string') {
      if (pick.startsWith('ds:obj:')) {
        const o = g.objs.find((x) => x.id === pick.slice(7));
        if (o) target = { x: o.x, y: o.y };
      } else if (pick.startsWith('ds:foe:')) {
        const t = g.units[pick.slice(7)];
        if (t && t.alive > 0 && !t.reserve) target = { x: t.x, y: t.y };
      }
    } else {
      // motor: cae junto al objetivo que no controla más cercano al centro
      const o = [...g.objs].filter((x) => g.control[x.id] !== 'E').sort((a, b) => Math.hypot(a.x - 30, a.y - 22) - Math.hypot(b.x - 30, b.y - 22))[0] ?? g.objs[0];
      if (o) target = { x: o.x, y: o.y };
    }
    if (!target) continue;
    const p = deepSpot(g, id, target);
    if (!p) continue;
    setReserve(g, id, false);
    moveSquad(g, id, p);
    for (const m of members(g, id)) m.moved = true;
    moved.push(id);
    moveNotes.push(`${unitName(id)} cae por DEEP STRIKE desde la Reserva`);
    if (mPlan?.why[id]) whyMove.push(`• ${unitName(id)}: ${say1(mPlan.why[id])}`);
  }
  updateControl(g);
  yield {
    title: 'Movimiento rival',
    say:
      (moved.length ? `Se mueven: ${moved.map(unitName).join(', ')}.` : 'El rival no se mueve: aguanta sus posiciones.') +
      (moveNotes.length ? `\n${moveNotes.join('. ')}.` : '') +
      (whyMove.length ? `\n${whyMove.join('\n')}` : ''),
    radio: mPlan?.arenga ? `${voice()}: «${say1(mPlan.arenga)}»` : undefined,
    arrows,
    focus: moved,
    mood: 'pensando',
  };
  const su = afterEnemyMove(g);
  if (su) {
    updateControl(g);
    yield { title: `${voice()} · Estratagema`, say: su, mood: 'preocupado' };
  }
  yield* offerRapidIngress(g);

  // Disparo
  g.phase = 'DISPARO';
  g.used = [];
  yield* stratCheck(g, 'E');
  const sPlan = brain
    ? yield* askBrain(g, {
        phase: 'DISPARO',
        units: squads(g, 'E')
          .filter((id) => !lockedOut(g, id))
          .map((id) => ({ id, name: unitName(id), options: shootOptions(g, id) }))
          .filter((x) => x.options.length > 1)
          .flatMap((x) => [x, ...splitEntries(g, x.id, 'E')]),
        note: Mi.aiDrives(g, 'E') ? SPLIT_NOTE : undefined,
      })
    : null;
  if (sPlan?.arenga) yield { radio: `${voice()}: «${say1(sPlan.arenga)}»`, say: `${boss()} da la orden de fuego.`, mood: 'preocupado' };
  for (const id of squads(g, 'E')) {
    if (lockedOut(g, id) || g.units[id].alive <= 0) continue;
    if (sPlan) {
      const pick = sPlan.o[id] ?? '';
      const why = say1(sPlan.why[id]);
      if (pick.startsWith('act:')) {
        const [, key, where] = pick.split(':');
        const off = Mi.actionOffers(g, id, 'E').find((o) => o.key === key && (o.obj ?? o.area ?? '') === where);
        if (off) {
          const txt = Mi.startAction(g, 'E', id, off);
          yield { title: 'Acción rival', say: `${txt}${why ? `\n🧠 ${why}` : ''}`, focus: [id], guide: off.obj ?? id, mood: 'preocupado' };
          continue;
        }
      }
      let t = pick.startsWith('shoot:') ? pick.slice(6) : null;
      // apuntar a un personaje unido es disparar a su escuadra
      if (t && battle().cfg.eFallback && g.units[t]?.alive > 0) t = squadOf(g, t);
      if (!t || !g.units[t] || g.units[t].alive <= 0 || !canSee(g, id, t) || !weaponsInRange(g, id, t, 'RANGED').length) {
        if (why && pick === 'none') yield { say: `${unitName(id)} no dispara. 🧠 ${why}`, focus: [id], mood: 'pensando' };
        // su blanco ya ha caído (o DeepSeek no la nombró): dispara al mejor blanco que tenga, como hace Circe
        const alt = battle().cfg.eFallback && pick !== 'none' ? aiShootTarget(g, id) : null;
        if (!alt) continue;
        if (t) yield { say: `${unitName(t)} ya ha caído o no está a tiro: ${unitName(id)} dispara a ${unitName(alt)}.`, focus: [id, alt], mood: 'preocupado' };
        t = alt;
        yield* enemyShot(g, id, t, why);
        if (checkWipe(g)) return;
        continue;
      }
      // reparto de fuego: cada tipo de arma a su blanco (lo que no se reparte va al blanco de la unidad)
      const byTarget = new Map<string, string[]>();
      const split = Mi.aiDrives(g, 'E') ? Object.keys(sPlan.o).some((k) => k.startsWith(`${id}@`)) : false;
      if (split) {
        const all = new Map<string, WeaponProfile[]>(); // blanco → armas que llegan
        for (const x of squads(g, 'P')) if (canSee(g, id, x)) all.set(x, weaponsInRange(g, id, x, 'RANGED'));
        const groups = new Set([...all.values()].flat().map(groupKey));
        for (const k of groups) {
          const o = sPlan.o[`${id}@${k}`];
          const want = o?.startsWith('shoot:') ? o.slice(6) : t;
          const dest = all.get(want)?.some((w) => groupKey(w) === k) ? want : all.get(t)?.some((w) => groupKey(w) === k) ? t : null;
          if (!dest) continue;
          const ids = (all.get(dest) ?? []).filter((w) => groupKey(w) === k).map((w) => w.id);
          byTarget.set(dest, [...(byTarget.get(dest) ?? []), ...ids]);
        }
      }
      if (byTarget.size > 1) {
        // primero el blanco principal, luego los demás
        const order = [t, ...[...byTarget.keys()].filter((x) => x !== t)].filter((x) => byTarget.has(x));
        for (const x of order) {
          if (!g.units[x] || g.units[x].alive <= 0 || g.units[id].alive <= 0) continue;
          yield* enemyShot(g, id, x, x === t ? why : `Reparte el fuego: ${weaponsInRange(g, id, x, 'RANGED').filter((w) => byTarget.get(x)!.includes(w.id)).map((w) => w.name).join(', ')} contra ${unitName(x)}.`, byTarget.get(x));
          if (checkWipe(g)) return;
        }
        continue;
      }
      yield* enemyShot(g, id, t, why);
      if (checkWipe(g)) return;
      continue;
    }
    const t = aiShootTarget(g, id);
    // acciones (de la primaria o de sus secundarias): si vale más que su disparo, la hace
    const prim = Mi.PRIMARIES[g.ms.primary].action;
    const offers = aiSec()
      ? Mi.actionOffers(g, id, 'E')
          .map((o) => ({ o, v: Mi.aiActionValue(g, id, 'E', o) }))
          .filter((x) => x.v >= 2)
          .sort((a, b) => b.v - a.v)
      : Mi.actionOffers(g, id, 'E') // partidas antiguas: solo la acción de la primaria, como antes
          .filter((o) => prim && o.key === prim.key)
          .slice(0, 1)
          .map((o) => ({ o, v: 0 }));
    const off = offers[0]?.o;
    const shotDmg = off && t ? expected(g, id, t, 'RANGED', {}, 12).dmg : 0;
    if (off && (!t || shotDmg < 3 || (aiSec() && offers[0].v >= 5 && shotDmg < 5))) {
      const txt = Mi.startAction(g, 'E', id, off);
      yield { title: 'Acción rival', say: `${txt.replace(/^/, '')}`, focus: [id], guide: off.obj ?? id, mood: 'preocupado' };
      continue;
    }
    if (!t) continue;
    yield* enemyShot(g, id, t);
    if (checkWipe(g)) return;
  }
  yield* enemyCharges(g, brain);
  if (g.over) return;
  yield* fightPhase(g, 'E');
  if (checkWipe(g)) return;
  yield* endOfTurn(g, 'E');
}

/** Disparo de una unidad rival (con la oferta de Unfailingly Obdurate). */
function* enemyShot(g: Game, id: string, t: string, why = '', only?: string[]): Generator<Step, void, Answer> {
  {
    let penalty = false;
    if (canUse(g, 'P', 'obdurate')) {
      const e = expected(g, id, t, 'RANGED', only ? { only } : {}, 20);
      const a = takeArmed(g, 'obdurate')
        ? 'yes'
        : yield {
            title: `${unitName(id)} apunta a ${unitName(t)}`,
            say: `Daño esperado: ~${e.dmg.toFixed(1)}${e.killChance > 0.05 ? ` (${Math.round(e.killChance * 100)}% de que la destruyan)` : ''}. ¿UNFAILINGLY OBDURATE (1 PM)? Te quedan ${g.cp.P} PM.`,
            choice: [
              { id: 'yes', label: 'Unfailingly Obdurate (1 PM)', tone: 'gold' },
              { id: 'no', label: 'Aguantar sin gastar', tone: 'gray' },
            ],
            arrows: [{ from: id, to: t, kind: 'shoot' }],
            focus: [id, t],
            mood: 'preocupado',
          };
      if (a === 'yes') {
        useStrat(g, 'P', 'obdurate');
        penalty = true;
      }
    }
    const before = woundsLeft(g, t);
    const { plan, result, outcome } = attack(g, id, t, 'RANGED', { apPenalty: penalty, ...(only ? { only } : {}) });
    g.units[id].shot = true;
    yield {
      title: `Disparo rival: ${unitName(id)}`,
      roll: { result, enemy: true, cinematic: outcome.destroyed || before <= 6 },
      say: `${why ? `🧠 ${why}\n` : ''}${damageText(unitName(id), result, outcome, t)}${plan.notes.length ? `\nModificadores: ${plan.notes.join(' · ')}.` : ''}`,
      radio: penalty && result.damage <= 2 ? line('obdurate') : undefined,
      arrows: [{ from: id, to: t, kind: 'shoot' }],
      focus: [id, t],
      boom: outcome.destroyed ? t : undefined,
      mood: result.damage > 0 ? 'preocupado' : 'emocionado',
    };
    const dom = afterEnemyShot(g, id, t, (result.perWeapon ?? []).reduce((a, w) => a + w.hits, 0));
    if (dom) yield { title: `${voice()} · Estratagema`, say: dom, focus: [t], mood: 'preocupado' };
    yield* reactToLoss(g, t, outcome);
  }
}

/** Fase de carga rival: el motor (roles) o el comandante DeepSeek. */
function* enemyCharges(g: Game, brain: boolean): Generator<Step, void, Answer> {
  g.phase = 'CARGA';
  g.used = [];
  yield* stratCheck(g, 'E');
  if (brain) {
    const cPlan = yield* askBrain(g, {
      phase: 'CARGA',
      units: squads(g, 'E')
        .filter((id) => g.units[id].alive > 0 && !isEngaged(g, id) && !(g.units[id].advanced && !doctrineOn(g, 'assault')))
        .map((id) => ({ id, name: unitName(id), options: chargeOptions(g, id) }))
        .filter((x) => x.options.length > 1),
    });
    if (cPlan) {
      if (cPlan.arenga) yield { radio: `${voice()}: «${say1(cPlan.arenga)}»`, say: `${boss()} ordena la carga.`, mood: 'preocupado' };
      for (const id of squads(g, 'E')) {
        const pick = cPlan.o[id] ?? '';
        if (!pick.startsWith('charge:') || g.units[id].alive <= 0 || isEngaged(g, id)) continue;
        let t = pick.slice(7);
        if (battle().cfg.eFallback && g.units[t]?.alive > 0) t = squadOf(g, t);
        if (!g.units[t] || g.units[t].alive <= 0 || squadEdge(g, id, t) > chargeRange(g)) {
          // su blanco ya ha caído: carga contra la mejor alternativa a su alcance, si hay alguna razonable
          if (!battle().cfg.eFallback) continue;
          const cands = squads(g, 'P').filter((x) => squadEdge(g, id, x) <= chargeRange(g));
          const alt = cands.sort((a, b) => unitValue(b) * chargeP(g, chargeNeeded(g, id, b)) - unitValue(a) * chargeP(g, chargeNeeded(g, id, a)))[0];
          if (!alt || chargeP(g, chargeNeeded(g, id, alt)) < 0.17) continue;
          yield { say: `${unitName(t)} ya no está: ${unitName(id)} carga contra ${unitName(alt)}.`, focus: [id, alt], mood: 'preocupado' };
          t = alt;
        }
        const why = say1(cPlan.why[id]);
        if (why) yield { say: `${unitName(id)} se lanza a por ${unitName(t)}. 🧠 ${why}`, focus: [id, t], arrows: [{ from: id, to: t, kind: 'charge' }], mood: 'preocupado' };
        const ok = yield* chargeRoll(g, 'E', id, t, false);
        if (!ok) yield { radio: line('failCharge'), mood: 'feliz', say: '¡Se han quedado cortos! Respira.' };
        if (checkWipe(g)) return;
      }
      return;
    }
  }
  for (const id of squads(g, 'E')) {
    const u = g.units[id];
    if (u.alive <= 0 || isEngaged(g, id) || roleOf(g, id) !== 'assault') continue;
    if (u.advanced && !doctrineOn(g, 'assault')) continue; // avanzó: sin Assault Doctrine no carga
    const cands = squads(g, 'P').filter((t) => squadEdge(g, id, t) <= chargeRange(g));
    if (!cands.length) continue;
    const worth = (x: string) => (unitValue(x) + (aiSec() ? Mi.aiKillBonus(g, 'E', x) * 0.3 : 0)) * chargeP(g, chargeNeeded(g, id, x));
    const t = cands.sort((a, b) => worth(b) - worth(a))[0];
    if (chargeP(g, chargeNeeded(g, id, t)) < 0.17) continue;
    const ok = yield* chargeRoll(g, 'E', id, t, false);
    if (!ok) yield { radio: line('failCharge'), mood: 'feliz', say: '¡Se han quedado cortos! Respira.' };
  }
}

// ───────────── misiones: mando, final de turno y de ronda ─────────────

const sideName = (s: Side) => (s === 'P' ? 'Tú' : 'El rival');

function* commandMissions(g: Game, side: Side): Flow {
  const drawn = yield* Mi.drawSecondaries(g, side);
  if (drawn.length) {
    yield {
      title: side === 'P' ? 'Secundarias robadas' : 'Secundarias del rival',
      say: `${side === 'P' ? 'Robas' : 'El rival roba'}${g.cfg.secFill ? ' hasta tener 2' : ''}: ${drawn
        .map((c) => {
          const d = Mi.describeCard(g, c);
          return `${d.name.toUpperCase()} (${d.text})`;
        })
        .join(' · ')}`,
      mood: side === 'P' ? 'feliz' : 'pensando',
    };
  }
  // quien va segundo puntúa la primaria de la ronda 5 al final de su turno
  if (side === 'E' && g.round === ROUNDS) return;
  const prim = Mi.scorePrimaryCommand(g, side);
  if (prim.length) {
    yield {
      title: `Primaria: ${Mi.PRIMARIES[g.ms.primary].name}`,
      say: `${sideName(side)}: ${prim.join(' · ')}. Marcador: tú ${g.vp.P} – ${g.vp.E} rival.`,
      mood: side === 'P' ? 'emocionado' : 'preocupado',
    };
  }
}

/** Informe final: apunta posiciones al final de cada turno (el marcador se apunta tras puntuar, más abajo). */
// eslint-disable-next-line require-yield
function* turnRecord(g: Game, _side: Side): Flow {
  for (const s of ['P', 'E'] as Side[])
    for (const id of squads(g, s)) if (!g.units[id].reserve) g.stats.trail?.push({ id, side: s, x: Math.round(g.units[id].x * 10) / 10, y: Math.round(g.units[id].y * 10) / 10 });
}

/** Foto para el Archivo Táctico (solo si está escuchando). */
function snapFor(g: Game, side: Side) {
  return squads(g, side)
    .map((id) => ({ id, x: g.units[id].x, y: g.units[id].y, reserve: false }))
    .concat(
      Object.values(g.units)
        .filter((u) => u.side === side && u.reserve && u.alive > 0 && !u.attachedTo)
        .map((u) => ({ id: u.id, x: 0, y: 0, reserve: true })),
    );
}

function* endOfTurn(g: Game, side: Side): Flow {
  updateControl(g);
  if (tap.on) emit(g, { k: 'turnEnd', side, snap: snapFor(g, side), cp: g.cp[side], held: g.objs.filter((o) => g.control[o.id] === side).length });
  yield* turnRecord(g, side);
  const lines: string[] = [];
  lines.push(...Mi.completeActions(g, side));
  lines.push(...Mi.scorePrimaryEndTurn(g, side));
  if (side === 'E' && g.round === ROUNDS) {
    const p = Mi.scorePrimaryCommand(g, 'E');
    if (p.length) lines.push(`Primaria final del rival: ${p.join(' · ')}`);
  }
  for (const r of Mi.scoreSecondaries(g, side)) lines.push(`${sideName(r.side)}: ${r.name} +${r.vp} (${r.why})`);
  const ch = Mi.scoreChallenger(g, side);
  if (ch) lines.push(`${sideName(side)}: carta Challenger +${ch.vp} (${ch.why})`);
  g.stats.timeline?.push({ round: g.round, turn: side, P: g.vp.P, E: g.vp.E });
  if (lines.length || g.round >= 2) {
    yield {
      title: side === 'P' ? (film() ? 'Fin del turno de Circe' : 'Fin de tu turno') : film() ? 'Fin del turno del Cogitador' : 'Fin del turno rival',
      say: `${lines.length ? lines.join('\n') : 'Nadie puntúa secundarias este turno.'}\nMarcador: tú ${g.vp.P} – ${g.vp.E} rival (primaria ${g.ms.vpPrim.P}-${g.ms.vpPrim.E} · secundarias ${g.ms.vpSec.P}-${g.ms.vpSec.E}).`,
      mood: g.vp.P >= g.vp.E ? 'feliz' : 'preocupado',
    };
  }
  if (g.ms.secMode === 'tactical' && g.round < ROUNDS) {
    // descartes: si manda DeepSeek, decide él (quedan en el registro)
    const discardAi = (s: Side) =>
      Mi.askAi(g, s, 'Descartar una secundaria', [
        {
          id: '__descarte',
          name: 'Fin de turno: puedes descartar UNA secundaria que veas imposible y ganar 1 PM (luego robarás otra)',
          options: [...g.ms.hand[s].map((c, i) => ({ id: String(i), label: `descartar ${Mi.SECONDARIES[c.key].name} (+1 PM): ${Mi.describeCard(g, c).text}` })), { id: 'keep', label: 'quedarme las dos' }],
        },
      ], 'Descarta solo si de verdad no podrás cumplirla en los próximos turnos: el PM vale, pero la carta nueva puede ser peor. Mira "cuando_puntua_cada_cosa" y las posiciones.');
    if (side === 'P' && g.ms.hand.P.length) {
      const ai = Mi.aiDrives(g, 'P') ? (yield* discardAi('P'))?.__descarte : undefined;
      const a = ai !== undefined ? ai : yield {
        say: `Fin de turno: puedes DESCARTAR una secundaria que veas imposible y ganar 1 PM. ${g.cfg.secFill ? 'Al empezar tu próximo turno robarás hasta volver a tener 2.' : 'La nueva la robarás al empezar tu próximo turno.'}`,
        choice: [
          ...g.ms.hand.P.map((c, i) => ({ id: String(i), label: `Descartar ${Mi.SECONDARIES[c.key].name} (+1 PM)`, hint: Mi.describeCard(g, c).text, tone: 'gray' as const })),
          { id: 'keep', label: 'Quedármelas', tone: 'gold' as const },
        ],
        mood: 'pensando',
      };
      if (typeof a === 'string' && a !== 'keep') {
        g.ms.hand.P.splice(Number(a), 1);
        g.cp.P += 1;
      }
    }
    if (side === 'E') {
      const ai = Mi.aiDrives(g, 'E') && g.ms.hand.E.length ? (yield* discardAi('E'))?.__descarte : undefined;
      const i = ai !== undefined ? (ai === 'keep' ? -1 : Number(ai)) : aiSec() ? Mi.aiDiscardIndex(g, 'E') : g.ms.hand.E.findIndex((c) => Mi.SECONDARIES[c.key].action);
      if (i >= 0) {
        const [c] = g.ms.hand.E.splice(i, 1);
        g.cp.E += 1;
        yield { say: `El rival descarta ${Mi.SECONDARIES[c.key].name}, que ve imposible, y gana 1 PM (tiene ${g.cp.E}).`, mood: 'pensando' };
      }
    }
  }
  if (g.ms.secMode === 'fixed' && side === 'P' && g.ms.adaptLeft.P > 0) {
    const others = Mi.FIXED_SECONDARIES.filter((k) => !g.ms.hand.P.some((c) => c.key === k));
    const a = yield {
      title: 'Adapt or Die',
      say: 'ADAPT OR DIE: una vez por batalla puedes cambiar una de tus secundarias fijas por otra. ¿Cambias alguna?',
      choice: [...g.ms.hand.P.map((c, i) => ({ id: String(i), label: `Cambiar ${Mi.SECONDARIES[c.key].name}`, tone: 'gold' as const })), { id: 'no', label: 'No', tone: 'gray' as const }],
    };
    if (typeof a === 'string' && a !== 'no') {
      const b = yield { say: '¿Por cuál?', choice: others.map((k) => ({ id: k, label: Mi.SECONDARIES[k].name, hint: Mi.SECONDARIES[k].fixedText ?? Mi.SECONDARIES[k].text })) };
      if (typeof b === 'string' && others.includes(b as Mi.SecKey)) {
        g.ms.hand.P[Number(a)] = { key: b as Mi.SecKey };
        g.ms.adaptLeft.P = 0;
      }
    }
  }
}

function* startOfRound(g: Game): Flow {
  g.ms.roundKills = { P: 0, E: 0 };
  if (g.ms.primary === 'supply' && (g.round === 4 || g.round === 5)) {
    const id = g.round === 4 ? g.ms.supply.alpha : g.ms.supply.omega;
    if (id && g.objs.some((o) => o.id === id)) {
      const label = Mi.objLabel(g, id);
      g.objs = g.objs.filter((o) => o.id !== id);
      delete g.control[id];
      yield {
        title: 'Supply Drop',
        say: `Empieza la ronda ${g.round}: el objetivo ${g.round === 4 ? 'ALFA' : 'OMEGA'} (${label}) se retira de la mesa. ${g.round === 4 ? 'Los que quedan en tierra de nadie valen 8 PV' : '¡Los que quedan en tierra de nadie valen 15 PV!'}`,
        mood: 'emocionado',
      };
    }
  }
  if (!g.ms.challengerOn || g.round < 2) return;
  for (const side of ['P', 'E'] as Side[]) {
    g.ms.challenger[side] = null;
    g.ms.chUse[side] = null;
    g.ms.chStratUsed[side] = false;
    if (!Mi.challengerDue(g, side)) continue;
    const k = Mi.drawChallenger();
    g.ms.challenger[side] = k;
    const c = Mi.CHALLENGERS[k];
    if (side === 'E') {
      g.ms.chUse.E = 'mission';
      yield { title: 'Carta Challenger del rival', say: `El rival va 6+ PV por detrás y roba una carta CHALLENGER: ${c.name} (${c.text}).`, mood: 'preocupado' };
      continue;
    }
    const choice: Choice[] = [{ id: 'mission', label: `Misión: ${c.name}`, hint: c.text, tone: 'gold' }];
    if (c.stratKey) choice.push({ id: 'strat', label: `Estratagema: ${c.strat} (0 PM)`, hint: c.stratText, tone: 'purple' });
    const a = yield {
      title: 'Carta Challenger',
      say: `Vas 6+ PV por detrás: robas una carta CHALLENGER para remontar. Elige UNA de sus dos caras para esta ronda.${c.stratKey ? '' : ` (Su estratagema, ${c.strat}, no hace nada en este simulador.)`}`,
      choice,
      mood: 'emocionado',
    };
    g.ms.chUse.P = a === 'strat' && c.stratKey ? 'strat' : 'mission';
  }
}

function* endOfRound(g: Game): Flow {
  const purge = Mi.scorePrimaryEndRound(g);
  if (purge.length) yield { title: 'Purge the Foe', say: `Final de ronda: ${purge.join(' · ')}. Marcador: tú ${g.vp.P} – ${g.vp.E} rival.`, mood: 'pensando' };
  if (g.round === 3) {
    const lostE = Object.values(g.units).filter((u) => u.side === 'E' && u.reserve && u.alive > 0);
    for (const u of lostE) u.alive = 0;
    if (lostE.length) yield { say: `El rival no bajó a tiempo sus refuerzos: ${lostE.map((u) => u.name).join(', ')} se pierden en la Reserva.`, mood: 'feliz' };
    const lost = Object.values(g.units).filter((u) => u.side === 'P' && u.reserve && u.alive > 0);
    for (const u of lost) {
      u.alive = 0;
      g.stats.reserveLost.push(u.name);
    }
    if (lost.length)
      yield { say: `Al final de la ronda 3, lo que sigue en Reserva se da por perdido: ${lost.map((u) => u.name).join(', ')}. Lección: baja los refuerzos a tiempo.`, mood: 'preocupado' };
  }
}

// ───────────── la partida completa ─────────────

function phaseIntro(g: Game, ph: Phase): string {
  const inRes = Object.values(g.units).filter((u) => u.side === 'P' && u.reserve && u.alive > 0);
  switch (ph) {
    case 'MOVIMIENTO':
      return `Fase de Movimiento. Haz clic en una de tus unidades y elige qué hace.${
        inRes.length && g.round >= 2
          ? ` Tienes en Reserva: ${inRes.map((u) => u.name).join(', ')}: pulsa «☄ Bajar…» abajo (o haz clic en ellos en el recuadro de Reserva).${g.round === 3 ? ' ¡ÚLTIMA OPORTUNIDAD: si no bajan esta ronda, se pierden!' : ''}`
          : ''
      } Cuando acabes, pulsa «Terminar fase».`;
    case 'DISPARO':
      return `Fase de Disparo. Elige una unidad y dispara arma por arma, o haz una ACCIÓN de misión (la unidad no dispara).${g.ms.twist === 'blank' ? ' Point Blank: las unidades trabadas pueden disparar a quien las traba.' : ' Unidad que retrocedió o está trabada en combate no dispara.'}${g.ms.twist === 'night' ? ' Night Fighting: solo a 18" o menos.' : ''}`;
    case 'CARGA':
      return `Fase de Carga. Con un enemigo a ${chargeRange(g)}" o menos puedes cargar: ${chargeDice(g)}D6 y tienes que llegar a menos de 1". Te digo la probabilidad antes de que elijas.`;
    default:
      return '';
  }
}

function recordTurn(g: Game) {
  const idle = squads(g, 'P').filter((id) => {
    const u = g.units[id];
    return !u.moved && !u.shot && !u.charged && !u.fought;
  });
  g.stats.turns.push({ round: g.round, cpLeft: g.cp.P, idle, held: objectivesHeld(g, 'P'), theirs: objectivesHeld(g, 'E') });
}

export function* gameLoop(g: Game): Flow {
  circeActing = false; // por si una partida anterior se quedó a medias dentro de una fase de Circe (deshacer)
  if (film()) {
    intent = null;
    autoGuard = 0;
    yield* autoPilot(g, mainLoop(g));
  } else yield* mainLoop(g);
}

function* mainLoop(g: Game): Flow {
  const sc = battle().scenario;
  const intro: Step = {
    title: 'Partida libre',
    say: `${g.mission}\n\nRival: ${sc.title}. Mapa: ${g.cfg.map}.\nPRIMARIA: ${Mi.PRIMARIES[g.ms.primary].name}. ${Mi.PRIMARIES[g.ms.primary].text}\nSECUNDARIAS ${g.ms.secMode === 'tactical' ? (g.cfg.secFill ? 'TÁCTICAS: siempre tienes 2 activas; al cumplir una, puntúa y se descarta, y al empezar tu siguiente turno robas hasta volver a tener 2' : 'TÁCTICAS: al empezar cada turno robas 2 cartas nuevas, que se suman a las que aún tengas; al cumplirlas, puntúan y se descartan') : `FIJAS: ${g.ms.hand.P.map((c) => Mi.SECONDARIES[c.key].name).join(' y ')}, toda la partida`}.${g.ms.twist ? `\nGIRO: ${Mi.TWISTS[g.ms.twist].name}. ${Mi.TWISTS[g.ms.twist].text}` : ''}\nMáximo 50 PV de primaria y 40 de secundarias. Si aniquilas al rival, ganas al instante.`,
    mood: 'malvado',
    radio: line('start'),
    intensity: 0.3,
  };
  // creador de ejércitos: en la película, Circe y el Cogitador presentan el ejército que han formado
  if (g.cfg.film || g.cfg.listaE?.why)
    for (const [l, who] of [
      [g.cfg.listaP, 'Circe'],
      [g.cfg.listaE, 'El Cogitador'],
    ] as const)
      if (l?.why && (g.cfg.film || who !== 'Circe'))
        yield {
          title: who === 'Circe' ? 'El ejército de Circe' : 'El ejército del Cogitador',
          say: `${who} forma «${l.name}»${l.origen === 'respaldo' ? ' (la lista de siempre)' : ''}: ${resumenLista(l)}\n🧠 ${l.why}${l.arenga ? `\n📣 «${l.arenga}»` : ''}`,
          mood: 'pensando',
        };
  if (!g.cfg.altDeploy) yield intro; // con despliegue alterno, la misión se presenta con el campo limpio, al empezar el despliegue
  if (smArmy()) yield* chooseDetachments(g);
  if (g.cfg.altDeploy) yield* alternateDeploy(g, intro);
  else if (g.cfg.deploy) {
    g.phase = 'DESPLIEGUE';
    g.used = [];
    yield {
      free: true,
      title: 'Despliegue',
      say: 'DESPLIEGUE. He colocado tu ejército en tu zona: haz clic en cualquier unidad para moverla a otro sitio de la franja roja, o para mandar a la Reserva las que tienen Deep Strike (Terminators, Obliterators). Consejo: infantería tras las ruinas, el Lord Discordant con espacio para correr. Cuando lo tengas, «Terminar fase».',
      mood: 'pensando',
      intensity: 0.25,
    };
  }
  if (g.cfg.scouts) yield* scoutMoves(g);
  if (tap.on) for (const s of ['P', 'E'] as Side[]) emit(g, { k: 'deployed', side: s, snap: snapFor(g, s) });
  for (let round = 1; round <= ROUNDS; round++) {
    g.round = round;
    yield* startOfRound(g);
    // El atacante juega primero (sin tirada de atacante, el Caos va primero como siempre)
    let stop = false;
    for (const s of (g.attacker === 'E' ? ['E', 'P'] : ['P', 'E']) as Side[]) {
      if (s === 'P') stop = yield* playerTurn(g, round);
      else {
        yield* enemyTurn(g);
        stop = checkWipe(g);
      }
      if (stop) break;
    }
    if (stop) break;
    yield* endOfRound(g);
    if (g.cfg.surrender && (yield* checkSurrender(g))) break;
  }
  yield* finale(g);
}

/** Tu turno (o el de Circe en la película). Devuelve true si la partida ha terminado. */
function* playerTurn(g: Game, round: number): Generator<Step, boolean, Answer> {
  {
    // ── tu turno ──
    g.turn = 'P';
    resetTurnFlags(g, 'P');
    Mi.startTurn(g);
    g.phase = 'MANDO';
    g.used = [];
    g.cp.P += 1;
    g.cp.E += 1;
    yield {
      title: `Ronda ${round} · ${film() ? 'Turno de Circe' : 'Tu turno'}`,
      say: `Fase de Mando: +1 PM para cada bando. ${film() ? `Circe tiene ${g.cp.P} PM. Marcador: Circe ${g.vp.P} – ${g.vp.E} Cogitador.` : `Tienes ${g.cp.P} PM. Marcador: tú ${g.vp.P} – ${g.vp.E} rival.`}${round === ROUNDS ? ' ¡ÚLTIMA RONDA!' : ''}${round === 1 ? ' En la ronda 1 la primaria no puntúa: es para colocarse.' : ''}`,
      mood: 'feliz',
      intensity: 0.3 + round * 0.08,
    };
    yield* commandMissions(g, 'P');
    for (const ph of ['MOVIMIENTO', 'DISPARO', 'CARGA'] as Phase[]) {
      g.phase = ph;
      g.used = [];
      if (film()) {
        yield { title: `Ronda ${round} · ${PHASE_NAME[ph]} del Caos`, say: `Circe toma el mando: fase de ${PHASE_NAME[ph]}.`, mood: 'malvado' };
        yield* stratCheck(g, 'P');
        yield* circePhase(g, ph as AiAsk['phase']);
      } else {
        circeActing = false;
        yield* stratCheck(g, 'P'); // el comandante DeepSeek decide sus estratagemas de reacción
        yield {
          free: true,
          title: `Ronda ${round} · ${PHASE_NAME[ph]}`,
          say: phaseIntro(g, ph) + (duo().length ? ' (2 contra 2: tú mueves tu legión; cuando termines, Circe moverá la suya.)' : ''),
          mood: 'pensando',
        };
        if (duo().length && !g.over && squads(g, 'P').some((id) => duoOwns(id))) {
          yield { title: `Ronda ${round} · Circe · ${PHASE_NAME[ph]}`, say: `Tu turno de ${PHASE_NAME[ph]} ha terminado: ahora Circe dirige su legión.`, mood: 'malvado' };
          circeActing = true;
          try {
            yield* autoPilot(g, circePhase(g, ph as AiAsk['phase'], duo()));
          } finally {
            circeActing = false;
          }
        }
      }
      if (ph === 'DISPARO') for (const u of Object.values(g.units)) u.focus = false; // Renewed Focus dura una fase
      if (checkWipe(g)) break;
    }
    if (!g.over) yield* fightPhase(g, 'P');
    if (checkWipe(g)) return true;
    recordTurn(g);
    yield* endOfTurn(g, 'P');
    return checkWipe(g);
  }
}

/** Fuerza que le queda a un bando: heridas vivas (en mesa y en Reserva). */
function strength(g: Game, side: Side): number {
  return Object.values(g.units)
    .filter((u) => u.side === side && u.alive > 0 && !u.attachedTo)
    .reduce((s, u) => s + woundsLeft(g, u.id), 0);
}

/** ¿Se rinde alguien? Solo en las rondas 3 y 4, con la partida perdida sin remedio (marcador y fuerzas). */
export function surrenderOdds(g: Game, side: Side): { give: boolean; deficit: number; ratio: number } {
  const foe: Side = side === 'P' ? 'E' : 'P';
  const deficit = g.vp[foe] - g.vp[side];
  const mine = strength(g, side);
  const theirs = Math.max(1, strength(g, foe));
  const ratio = mine / theirs;
  const give = g.round >= 3 && g.round < ROUNDS && ((deficit >= 30 && ratio < 0.5) || (deficit >= 15 && ratio < 0.25) || mine === 0);
  return { give, deficit, ratio };
}

/** Miniaturas vivas de un bando (en la mesa o en la Reserva). */
const modelsOf = (g: Game, side: Side) => Object.values(g.units).filter((u) => u.side === side && u.alive > 0).reduce((n, u) => n + u.alive, 0);

/** DeepSeek decide si se rinde (al empezar las rondas 4 y 5), con el marcador y las fuerzas delante. Null = no hace falta preguntar. */
function* aiSurrender(g: Game, side: Side): Generator<Step, { give: boolean; why: string } | null, Answer> {
  const o = surrenderOdds(g, side);
  const foe: Side = side === 'P' ? 'E' : 'P';
  const mine = modelsOf(g, side);
  const theirs = modelsOf(g, foe);
  if (g.round < 3 || g.round >= ROUNDS) return null;
  // solo se plantea cuando la cosa pinta mal de verdad
  if (o.deficit < 5 || !(o.deficit >= 10 || o.ratio < 0.5 || mine * 2 < theirs)) return null;
  const left = ROUNDS - g.round;
  const plan = yield* askBrain(g, {
    phase: 'MANDO',
    side: side === 'P' ? 'P' : undefined,
    units: [
      {
        id: '__rendicion',
        name: `¿RENDIRSE? Empieza la ronda ${g.round + 1} de ${ROUNDS}. Marcador: tú ${g.vp[side]}, rival ${g.vp[foe]} (${o.deficit > 0 ? `${o.deficit} por detrás` : o.deficit < 0 ? `${-o.deficit} por delante` : 'empate'}). Miniaturas: tú ${mine}, rival ${theirs}. Heridas que te quedan: el ${Math.round(o.ratio * 100)}% de las del rival. Quedan ${left} ronda${left === 1 ? '' : 's'}.`,
        options: [
          { id: 'seguir', label: 'seguir luchando: aún se puede ganar o empatar' },
          { id: 'rendirse', label: 'rendirse: la partida está perdida sin remedio (cuenta como derrota, pero no se malgastan más tropas)' },
        ],
      },
    ],
    note: `RENDICIÓN: piensa si todavía puedes ganar o empatar. En cada ronda se suman como mucho unos 20-25 puntos entre primaria y secundarias, y el rival también puntúa. Ríndete solo si la partida es imposible de ganar (mucha desventaja en puntos Y en miniaturas, sin tiempo para remontar); si hay una posibilidad real, sigue. Explica tu decisión en "why".`,
  });
  if (!plan) return { give: o.give, why: '' }; // DeepSeek caído: la regla de siempre
  return { give: plan.o.__rendicion === 'rendirse', why: say1(plan.why.__rendicion ?? '') };
}

function* checkSurrender(g: Game): Generator<Step, boolean, Answer> {
  // en la película las dos son IAs; en partida libre solo el rival decide solo (tú tienes el botón 🏳)
  for (const side of (g.cfg.film ? ['P', 'E'] : ['E']) as Side[]) {
    const o = surrenderOdds(g, side);
    let why = '';
    if (g.cfg.aiSurrender && Mi.aiDrives(g, side)) {
      const d = yield* aiSurrender(g, side);
      if (!d?.give) continue;
      why = d.why;
    } else if (!o.give) continue;
    const foe: Side = side === 'P' ? 'E' : 'P';
    const who = side === 'E' ? (g.cfg.film ? 'El Cogitador' : boss()) : 'Circe';
    g.over = { winner: foe, reason: `${who} se rinde ${why || g.cfg.aiSurrender ? `al empezar la ronda ${g.round + 1}` : `en la ronda ${g.round}`}: ${o.deficit > 0 ? `${o.deficit} puntos por detrás` : `marcador ${g.vp[side]}-${g.vp[foe]}`}, con ${modelsOf(g, side)} miniaturas contra ${modelsOf(g, foe)} y el ${Math.round(o.ratio * 100)}% de las fuerzas del rival.${why ? ` «${why}»` : ''}` };
    const text =
      side === 'E' ? 'Retirada. Hoy el campo es vuestro; guardaré lo que queda de mis hermanos para otra guerra.' : 'Me retiro. No voy a malgastar a mis guerreros en una batalla perdida… esta vez.';
    yield {
      title: '🏳 Rendición',
      say: `${g.over.reason} Rendirse a tiempo también es estrategia: salva unidades para la campaña, pero la partida cuenta como derrota.`,
      ...(g.cfg.film ? { vox: { who: side === 'P' ? ('circe' as const) : ('cogitador' as const), text } } : { radio: `${boss()}: «${text}»` }),
      mood: side === 'E' ? 'emocionado' : 'preocupado',
    };
    return true;
  }
  return false;
}

/** El jugador (o, en la película, quien elijas) se rinde: la partida termina como derrota de ese bando. */
export function surrenderNow(g: Game, side: Side) {
  emit(g, { k: 'surrender', side });
  const who = side === 'P' ? (g.cfg.film ? 'Circe' : 'Te') : g.cfg.film ? 'El Cogitador' : boss();
  g.over = {
    winner: side === 'P' ? 'E' : 'P',
    reason: side === 'P' && !g.cfg.film ? `Te has rendido en la ronda ${g.round} (marcador ${g.vp.P}-${g.vp.E}).` : `${who} se rinde en la ronda ${g.round} (marcador ${g.vp.P}-${g.vp.E}).`,
  };
}

export function* finale(g: Game): Flow {
  if (!g.over) {
    const { P, E } = g.vp;
    g.over =
      P > E
        ? { winner: 'P', reason: `Victoria por puntos: ${P} a ${E}.` }
        : E > P
          ? { winner: 'E', reason: `Derrota por puntos: ${P} a ${E}.` }
          : { winner: 'empate', reason: `Empate a ${P} puntos.` };
  }
  const win = g.over.winner === 'P';
  yield {
    title: win ? '¡VICTORIA!' : g.over.winner === 'E' ? 'DERROTA' : 'EMPATE',
    say: `${g.over.reason} ${win ? 'Los dioses del Caos están complacidos. Esto irá a la crónica.' : g.over.winner === 'E' ? 'Hoy lloramos de rabia. Mañana, venganza.' : 'Nadie se rinde. Habrá revancha.'}`,
    radio: line(win ? 'lose' : 'win'),
    mood: win ? 'emocionado' : 'preocupado',
    sound: win ? 'victory' : 'defeat',
    intensity: 0,
  };
}

// ───────────── consejero (fase libre) ─────────────

export function advice(g: Game, sel: string | null): string {
  if (g.turn !== 'P') return '';
  if (g.phase === 'DESPLIEGUE') {
    if (!sel) return 'Haz clic en una unidad para recolocarla o mandarla a la Reserva.';
    const u = g.units[squadOf(g, sel)];
    return u.side === 'P' ? `${u.name}: ${u.reserve ? 'está en Reserva.' : 'pulsa «Recolocar» y haz clic en tu zona.'}` : `${u.name} es del rival.`;
  }
  if (sel) {
    const id = squadOf(g, sel);
    const u = g.units[id];
    if (u.side !== 'P') {
      const s = statsOf(u);
      const obj = objectiveOf(g, id);
      return `${u.name}: ${u.alive} miniatura${u.alive > 1 ? 's' : ''}, ${woundsLeft(g, id)} heridas en total. R${s.toughness} Sv${s.save}+${s.invuln ? ` ${s.invuln}++` : ''}.${hasLeader(u) ? ` Le acompaña ${leaderName(id)} (${u.leaderWounds} heridas): con Precision puedes ir a por él.` : ''}${obj ? ' Está SOBRE un objetivo: le pegas con +1 FP.' : ''}`;
    }
    if (g.phase === 'MOVIMIENTO' && !u.reserve && !u.moved) {
      const free = g.objs
        .filter((o) => g.control[o.id] !== 'P')
        .map((o) => ({ o, d: Math.hypot(o.x - u.x, o.y - u.y) - o.radiusInches }))
        .sort((a, b) => a.d - b.d)[0];
      return `${u.name}: mueve ${statsOf(u).movement}".${free ? ` El objetivo libre más cercano está a ~${Math.max(0, free.d).toFixed(0)}".` : ''} Si avanza, no podrá cargar (salvo Reavers' Haste, 1 PM).`;
    }
    if (g.phase === 'DISPARO' && !u.shot) {
      const t = rangedTargets(g, id);
      if (!t.length) return `${u.name}: ${whyNoShot(g, id) ?? 'no ve a nadie a su alcance.'}`;
      const best = t.map((x) => ({ x, e: expected(g, id, x, 'RANGED', {}, 20) })).sort((a, b) => b.e.dmg - a.e.dmg)[0];
      return `${u.name} puede disparar a ${t.map(unitName).join(', ')}. Lo que más daño hace: ${unitName(best.x)} (~${best.e.dmg.toFixed(1)} con todas sus armas).`;
    }
    if (g.phase === 'CARGA') {
      const c = squads(g, 'E').filter((t) => squadEdge(g, id, t) <= chargeRange(g));
      if (!c.length) return `${u.name} no tiene enemigos a ${chargeRange(g)}".`;
      return c
        .map((t) => {
          const n = chargeNeeded(g, id, t);
          const b = chargeBonus(g, id, t, u.advanced).bonus;
          return `${unitName(t)}: necesitas ${n}"${b ? ` (−${b})` : ''} = ${Math.round(chargeP(g, n - b) * 100)}%`;
        })
        .join(' · ');
    }
    return `${u.name} ya ha actuado en esta fase.`;
  }
  const held = objectivesHeld(g, 'P');
  const theirs = objectivesHeld(g, 'E');
  const tips: string[] = [];
  if (g.phase === 'MOVIMIENTO') {
    if (held < 2)
      tips.push(
        `Controlas ${held} objetivo${held === 1 ? '' : 's'} y el rival ${theirs}. La primaria (${Mi.PRIMARIES[g.ms.primary].name}) va de objetivos: los Legionaries (OC 2) son tus mejores ocupas.`,
      );
    if (g.ms.hand.P.length) tips.push(`Tus secundarias: ${g.ms.hand.P.map((c) => Mi.SECONDARIES[c.key].name).join(' y ')}. ¡Mueve pensando en ellas!`);
    const res = Object.values(g.units).filter((u) => u.side === 'P' && u.reserve && u.alive > 0);
    if (res.length && g.round >= 2) tips.push(`Tienes ${res.length} unidad${res.length > 1 ? 'es' : ''} en Reserva lista${res.length > 1 ? 's' : ''} para Deep Strike.`);
  }
  if (g.phase === 'DISPARO' && g.marked === null && squads(g, 'E').some((t) => keywordsOf(t).includes('VEHICLE')) && g.units.lord_discordant?.alive > 0) {
    tips.push('Si el Lord Discordant está a 12" de un vehículo, empieza por Corrupt Machine Spirits.');
  }
  if (g.cp.P >= 3) tips.push(`Tienes ${g.cp.P} PM: no los acumules, ¡úsalos!`);
  if (g.cp.P === 0) tips.push('Sin PM: cuidado con las cargas largas, no podrás repetir.');
  return tips.join(' ') || 'Elige una unidad (clic sobre ella) para ver qué puede hacer.';
}

// ───────────── análisis del Cogitador al acabar ─────────────

export interface Analysis {
  verdict: string;
  highlights: string[];
  mistakes: string[];
  lessons: string[];
}

export function analysis(g: Game): Analysis {
  const st = g.stats;
  const highlights: string[] = [];
  const mistakes: string[] = [];
  const lessons: string[] = [];
  const friendly = Object.values(g.units).filter((u) => u.side === 'P');
  const best = [...friendly].sort((a, b) => (st.dealt[b.id] ?? 0) - (st.dealt[a.id] ?? 0))[0];
  if (best && (st.dealt[best.id] ?? 0) > 0) highlights.push(`${best.name} fue tu mejor unidad: ${st.dealt[best.id]} de daño y ${best.kills} bajas.`);
  for (const l of st.leaders) highlights.push(`Eliminaste a ${l}.`);
  const vehicles = friendly.reduce((s, u) => s + u.vehicles, 0);
  if (vehicles) highlights.push(`Destruiste ${vehicles} vehículo${vehicles > 1 ? 's' : ''} o monstruo${vehicles > 1 ? 's' : ''}.`);
  if (st.firstBlood === 'P') highlights.push('Te llevaste la primera sangre.');
  const goodCharges = st.charges.filter((c) => c.side === 'P' && c.ok && c.p < 0.5);
  if (goodCharges.length) highlights.push(`Ganaste ${goodCharges.length} carga${goodCharges.length > 1 ? 's' : ''} arriesgada${goodCharges.length > 1 ? 's' : ''} (menos del 50%).`);

  const hoarded = st.turns.filter((t) => t.cpLeft >= 3);
  if (hoarded.length) {
    mistakes.push(`Acabaste ${hoarded.length} turno${hoarded.length > 1 ? 's' : ''} con 3 PM o más sin gastar (ronda${hoarded.length > 1 ? 's' : ''} ${hoarded.map((t) => t.round).join(', ')}).`);
    lessons.push('Los PM no se guardan para el final: Unfailingly Obdurate, Granadas o Command Re-roll ganan partidas cada turno.');
  }
  const idleCount = st.turns.reduce((s, t) => s + t.idle.length, 0);
  if (idleCount >= 3) {
    const names = [...new Set(st.turns.flatMap((t) => t.idle))].map(unitName);
    mistakes.push(`Hubo ${idleCount} ocasiones en que una unidad pasó el turno sin hacer nada (${names.join(', ')}).`);
    lessons.push('Cada unidad debería hacer algo cada turno: moverse a un objetivo, disparar o amenazar una carga.');
  }
  const longShots = st.charges.filter((c) => c.side === 'P' && c.p < 0.35);
  if (longShots.length >= 2) {
    const failed = longShots.filter((c) => !c.ok).length;
    mistakes.push(`Intentaste ${longShots.length} cargas con menos del 35% de probabilidad y fallaste ${failed}.`);
    lessons.push('Acércate antes de cargar: una carga a 6" sale el 72% de las veces; una a 9", solo el 28%.');
  }
  const lowHold = st.turns.filter((t) => t.round >= 2 && t.held < t.theirs);
  if (lowHold.length >= 2) {
    mistakes.push(`En ${lowHold.length} turnos el rival controlaba más objetivos que tú.`);
    lessons.push('Los puntos salen de los objetivos, no de las bajas: manda a los Legionaries (OC 2) a sentarse en ellos y protégelos.');
  }
  if (st.reserveLost.length) {
    mistakes.push(`Perdiste a ${st.reserveLost.join(', ')} por no bajarlos de la Reserva a tiempo.`);
    lessons.push('Las unidades en Reserva deben entrar como muy tarde en la ronda 3.');
  }
  if (st.pacts.failed >= 2) {
    mistakes.push(`Fallaste ${st.pacts.failed} Pactos Oscuros de ${st.pacts.made} y te costaron ${st.pacts.selfDamage} heridas.`);
    lessons.push('El Pacto compensa cuando el bonus importa: Lethal contra blindados, Sustained contra hordas. Con unidades muy heridas, mejor sin pacto.');
  }
  const unused = ['grenades', 'obdurate', 'reroll', 'reavers', 'epic', 'scour', 'counter', 'ingress', 'raiders', 'warpcharged'].filter((k) => !st.strats[k]);
  if (unused.length >= 7) lessons.push(`Probaste pocas estratagemas. Prueba la próxima vez: ${unused.slice(0, 3).map(stratName).join(', ')}.`);
  if (!lessons.length) lessons.push('Buena partida: sigue así y prueba a subir la dificultad.');

  const win = g.over?.winner === 'P';
  const verdict = win
    ? mistakes.length
      ? 'Victoria, aunque con cosas que pulir.'
      : 'Victoria de manual. Poco que corregir.'
    : g.over?.winner === 'E'
      ? 'Derrota. Pero de las derrotas es de donde más se aprende.'
      : 'Empate: estuvo en tu mano.';
  return { verdict, highlights, mistakes, lessons: lessons.slice(0, 3) };
}

function stratName(k: string): string {
  return (
    (
      {
        grenades: 'Granadas',
        obdurate: 'Unfailingly Obdurate',
        reroll: 'Command Re-roll',
        reavers: "Reavers' Haste",
        epic: 'Epic Challenge',
        scour: 'Scour and Seize',
        counter: 'Counter-Offensive',
        ingress: 'Rapid Ingress',
        raiders: 'Opportunistic Raiders',
        warpcharged: 'Warpcharged Engines',
      } as Record<string, string>
    )[k] ?? k
  );
}
