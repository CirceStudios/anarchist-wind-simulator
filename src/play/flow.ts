// Desarrollo de la partida libre como generadores: cada `yield` es un momento que la
// interfaz enseña (una tirada, una pregunta, un clic en el tablero...). Así el turno
// rival, las decisiones a mitad de acción y los combates se leen como una secuencia.
import { WeaponProfile } from '../types/warhammer';
import { resolveRoll, RollResult } from '../tutorial/dice';
import { Arrow, Mood, Pos, Ring, TUTORIAL_OBJECTIVES } from '../tutorial/scenes';
import {
  applyMortals,
  attack,
  canSee,
  canUse,
  chargeBonus,
  chargeNeeded,
  checkDestination,
  checkWipe,
  edge,
  engagedWith,
  expected,
  FLESHMETAL,
  Game,
  hasChaosIcon,
  DIFFICULTY,
  isEngaged,
  isVehicle,
  keywordsOf,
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
  resetTurnFlags,
  rollD3,
  ROUNDS,
  scoreTurn,
  Side,
  squadEdge,
  squadModels,
  squadOf,
  squads,
  statsOf,
  targetOf,
  UNIT_VALUE,
  unitName,
  updateControl,
  useStrat,
  weaponsInRange,
  weaponsOf,
  woundsLeft,
} from './game';

export type Answer = string | Pos | null | undefined;

export interface Choice {
  id: string;
  label: string;
  hint?: string;
  tone?: 'red' | 'gold' | 'purple' | 'gray';
}

export interface Step {
  title?: string;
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

// ───────────── el Capitán rival (personalidad) ─────────────

const CAPTAIN = 'Capitán Severus Varn';
const LINES: Record<string, string[]> = {
  start: [
    'Aquí Varn. Herejes a la vista. Escuadras, mantened la línea: el Emperador observa.',
    'Vuestros dioses no os salvarán del bólter, traidores.',
    'Sector asegurado en mi mente. Solo falta limpiar la basura.',
  ],
  furious: [
    '¡Se acabó la paciencia! ¡Todas las escuadras, a la carga!',
    '¡Me habéis arrebatado demasiado! ¡Ofensiva total, sin cuartel!',
  ],
  ahead: ['El marcador no miente, herejes. Rendíos y morid rápido.', 'Mirad el campo: es nuestro. Como debe ser.'],
  behind: ['Esto no ha terminado. Un Ultramarine no retrocede.', 'Reagrupaos. Recuperad esos objetivos, ¡ya!'],
  kill: ['Un hereje menos. Seguid así, hermanos.', 'Eso por Calth, escoria.', '¿Esa era vuestra élite? Patético.'],
  lost: ['¡Hermano caído! Lo vengaremos.', '¡Imposible! ¡Reagrupaos!', 'Pagaréis por esto, traidores.'],
  lancer: ['¡Hemos perdido el Lancer! ¡Malditas máquinas corruptas!'],
  captain: ['(Sargento) ¡El Capitán ha caído! ¡Hermanos, sin cuartel para los traidores!'],
  obdurate: ['¿Por qué no caen? ¡Concentrad el fuego!', 'Armadura bendecida por el Caos... asqueroso.'],
  failCharge: ['¡Carga fallida! ¡Mantened la posición!'],
  win: ['El sector es nuestro. Quemad los restos.'],
  lose: ['Retirada... informad a Macragge. Esto no quedará así.'],
};

function line(k: string): string {
  const l = LINES[k];
  return `${CAPTAIN}: «${l[Math.floor(Math.random() * l.length)]}»`;
}

// ───────────── utilidades ─────────────

const ENGAGE_RINGS = (g: Game, side: Side, r: number, color: Ring['color']): Ring[] =>
  squads(g, side).map((id) => ({ at: id, r, color, dashed: true }));

function damageText(name: string, r: RollResult, o: Outcome, target: string): string {
  if (o.destroyed) return `¡${unitName(target)} DESTRUIDA! ${r.headline}`;
  if (r.damage === 0) return `${r.headline}. ${name} no consigue nada.`;
  return r.headline;
}

const cinematicFor = (g: Game, target: string, maxDamageGuess: number) =>
  isVehicle(target) || target === 'lord_discordant' || woundsLeft(g, target) <= maxDamageGuess;

function* reactToLoss(g: Game, target: string, o: Outcome): Generator<Step, void, Answer> {
  if (!o.destroyed) return;
  if (g.units[target].side === 'E') {
    if (o.captainKilled) {
      g.mood = 'furioso';
      yield { radio: line('captain'), say: '¡Has matado al Capitán! Ahora están furiosos: van a lanzarse a por ti.', mood: 'emocionado' };
    } else if (target === 'en_sm_lancer') {
      yield { radio: line('lancer'), mood: 'emocionado', say: 'El tanque era su arma más peligrosa. ¡Gran golpe!' };
    } else if (Math.random() < 0.6) {
      yield { radio: line('lost'), mood: 'malvado' };
    }
  } else {
    yield { radio: line('kill'), mood: 'preocupado', say: `Hemos perdido a ${unitName(target)}. Sus nombres quedarán en la crónica.`, sound: 'scream' };
  }
}

/** Pregunta el Pacto Oscuro (solo HERETIC ASTARTES). */
function* askPact(g: Game, id: string): Generator<Step, { pact: 'LETHAL' | 'SUSTAINED' | null; bloodshed: boolean }, Answer> {
  if (!keywordsOf(id).includes('HERETIC_ASTARTES')) return { pact: null, bloodshed: false };
  const opts: Choice[] = [
    { id: 'none', label: 'Sin pacto', hint: 'seguro, sin bonus', tone: 'gray' },
    { id: 'LETHAL', label: 'Lethal Hits', hint: 'los 6 al impactar hieren solos: contra blindados', tone: 'purple' },
    { id: 'SUSTAINED', label: 'Sustained Hits', hint: 'los 6 al impactar dan otro impacto: contra infantería', tone: 'purple' },
  ];
  const possessed = members(g, id).some((m) => m.id === 'possessed');
  if (possessed && !g.bloodshedUsed) {
    opts.push({ id: 'BLOOD', label: 'Sustained + Unholy Bloodshed', hint: '1 vez por batalla: además, los críticos al herir son mortales', tone: 'red' });
  }
  const ld = statsOf(g.units[id]).leadership;
  const a = yield {
    say: `¿Pacto Oscuro? Ganas un bonus, pero luego tiras 2D6 y necesitas ${ld}+ (${Math.round(p2d6(ld) * 100)}%${hasChaosIcon(id) ? ', y el Chaos Icon permite repetir' : ''}). Si fallas: D3 heridas mortales a tu unidad.`,
    mood: 'pensando',
    choice: opts,
    focus: [id],
  };
  if (a === 'BLOOD') {
    g.bloodshedUsed = true;
    return { pact: 'SUSTAINED', bloodshed: true };
  }
  return { pact: a === 'LETHAL' || a === 'SUSTAINED' ? a : null, bloodshed: false };
}

function* pactTest(g: Game, id: string): Generator<Step, void, Answer> {
  const ld = statsOf(g.units[id]).leadership;
  const r = resolveRoll({ kind: 'pact', needed: ld, rerollWithIcon: hasChaosIcon(id) });
  if (r.success) {
    yield { roll: { result: r }, say: 'Los dioses aceptan el pacto. Sin coste.', mood: 'malvado', sound: 'pact' };
    return;
  }
  const n = rollD3();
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

function rangedTargets(g: Game, id: string, fleshmetal?: string): string[] {
  return squads(g, 'E').filter((t) => canSee(g, id, t) && weaponsInRange(g, id, t, 'RANGED', fleshmetal).length > 0);
}

export function actionsFor(g: Game, sel: string): Action[] {
  if (g.turn !== 'P') return [];
  const id = squadOf(g, sel);
  const u = g.units[id];
  if (!u || u.side !== 'P' || u.alive <= 0) return [];
  const out: Action[] = [];
  const M = statsOf(u).movement;
  if (g.phase === 'MOVIMIENTO') {
    if (u.reserve) {
      if (g.round >= 2) out.push({ id: 'deep', label: '☄ Deep Strike', hint: 'cae a más de 9" de cualquier enemigo', tone: 'purple' });
      return out;
    }
    if (u.moved) return out;
    if (isEngaged(g, id)) {
      out.push({ id: 'fallback', label: `↩ Retroceder (${M}")`, hint: 'sales del combate, pero ya no podrás disparar ni cargar', tone: 'gray' });
      return out;
    }
    out.push({ id: 'move', label: `➜ Mover (${M}")`, hint: 'podrás disparar y cargar' });
    out.push({
      id: 'advance',
      label: id === 'lord_discordant' ? `⇶ Avanzar (${M}" + D6 o +6" con PM)` : `⇶ Avanzar (${M}" + D6)`,
      hint: "más lejos, pero no podrás cargar (salvo Reavers' Haste)",
      tone: 'gold',
    });
  }
  if (g.phase === 'DISPARO' && !u.reserve) {
    if (id === 'lord_discordant' && !g.usedTurn.includes('spirits')) {
      const veh = squads(g, 'E').filter((t) => isVehicle(t) && squadEdge(g, id, t) <= 12);
      if (veh.length) out.push({ id: 'spirits', label: '⚡ Corrupt Machine Spirits', hint: 'mortales a un vehículo a 12" y lo marca (Spirit Thief)', tone: 'purple' });
    }
    if (!u.shot && !u.fellBack && !isEngaged(g, id)) {
      if (rangedTargets(g, id, 'oblit_focused').length || rangedTargets(g, id).length) out.push({ id: 'shoot', label: '🎯 Disparar' });
      const gren = members(g, id).some((m) => keywordsOf(m.id).includes('GRENADES'));
      if (gren && canUse(g, 'P', 'grenades') && squads(g, 'E').some((t) => canSee(g, id, t) && squadEdge(g, id, t) <= 8)) {
        out.push({ id: 'grenades', label: '💣 Granadas (1 PM)', hint: '6D6: cada 4+ es una herida mortal', tone: 'red' });
      }
    }
  }
  if (g.phase === 'CARGA' && !u.reserve && !u.charged && !u.fellBack && !isEngaged(g, id)) {
    const near = squads(g, 'E').filter((t) => squadEdge(g, id, t) <= 12);
    if (near.length) {
      if (!u.advanced) out.push({ id: 'charge', label: '⚔ Cargar (2D6)', tone: 'red' });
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
    case 'shoot':
      return shootFlow(g, id);
    case 'grenades':
      return grenadesFlow(g, id);
    case 'spirits':
      return spiritsFlow(g, id);
    case 'charge':
      return chargeFlow(g, id);
  }
  return (function* () {})();
}

function* pickDestination(g: Game, id: string, max: number, mode: MoveMode, say: string, extra: Partial<Step> = {}): Generator<Step, boolean, Answer> {
  let msg = say;
  for (;;) {
    const ans = yield { ...extra, say: msg, pickPoint: { unit: id, max, mode }, focus: [id], guide: id, mood: 'pensando' };
    if (!ans || typeof ans === 'string') return false;
    const err = checkDestination(g, id, ans, max, mode);
    if (!err) {
      moveSquad(g, id, ans);
      return true;
    }
    msg = `✋ ${err} Prueba otro sitio.`;
  }
}

function* moveFlow(g: Game, id: string, mode: 'move' | 'advance' | 'fallback'): Flow {
  const u = g.units[id];
  const M = statsOf(u).movement;
  let max = M;
  let roll: RollResult | undefined;
  if (mode === 'advance') {
    let fixed = false;
    if (id === 'lord_discordant' && canUse(g, 'P', 'warpcharged')) {
      const a = yield {
        say: 'Vas a avanzar con el Lord Discordant. ¿Usas WARPCHARGED ENGINES (1 PM) para sumar +6" seguros en vez de tirar el dado?',
        choice: [
          { id: 'yes', label: 'Warpcharged Engines (1 PM): 20" fijos', tone: 'purple' },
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
      const bonus = members(g, id).some((m) => m.id === 'master_of_possession') ? 1 : 0;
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
    roll ? { roll: { result: roll } } : {}
  );
  if (!ok && mode !== 'advance') return;
  for (const m of members(g, id)) {
    m.moved = true;
    if (mode === 'fallback') m.fellBack = true;
  }
}

function* deepFlow(g: Game, id: string): Flow {
  const ok = yield* pickDestination(
    g,
    id,
    99,
    'deep',
    `¿Dónde caen los ${unitName(id)}? En cualquier sitio a MÁS de 9" de todos los enemigos (los círculos rojos son zona prohibida).`,
    { rings: ENGAGE_RINGS(g, 'E', 9, 'red') }
  );
  if (!ok) return;
  const u = g.units[id];
  u.reserve = false;
  u.moved = true;
  updateControl(g);
}

function weaponLabel(w: WeaponProfile): string {
  const n = w.countInUnit > 1 ? `${w.countInUnit}× ` : '';
  const name = w.name.replace(/\s*\(×\d+\)/, '');
  return `${n}${name}`;
}

function weaponStats(w: WeaponProfile): string {
  return `${w.rangeInches}" · A${w.attacks} · ${w.skill ? `${w.skill}+` : 'impacta solo'} · F${w.strength} · FP${w.ap} · D${w.damage}`;
}

/** Disparo arma por arma: cada perfil elige su propio blanco y se tira por separado. */
function* shootFlow(g: Game, id: string): Flow {
  let fleshmetal: string | undefined;
  if (id === 'obliterators') {
    const a = yield {
      say: 'Los Obliterators eligen qué arma forjan con su carne en este disparo:',
      choice: FLESHMETAL.map((f) => ({ id: f.id, label: f.label, hint: f.hint, tone: 'purple' as const })),
      focus: [id],
    };
    if (typeof a !== 'string') return;
    fleshmetal = a;
  }
  const all = members(g, id).flatMap((m) => weaponsOf(m, 'RANGED', fleshmetal));
  const fired = new Set<string>();
  let pact: { pact: 'LETHAL' | 'SUSTAINED' | null; bloodshed: boolean } | null = null;
  let contemptOn: string | null = null; // Armour of Contempt protege solo a esa unidad
  const targetsFor = (wid: string) =>
    squads(g, 'E').filter((t) => canSee(g, id, t) && weaponsInRange(g, id, t, 'RANGED', fleshmetal).some((w) => w.id === wid));

  for (;;) {
    const ready = all.filter((w) => !fired.has(w.id) && targetsFor(w.id).length > 0);
    if (!ready.length) break;
    // 1 · ¿qué arma?
    let wid: string;
    if (ready.length === 1 && fired.size === 0) wid = ready[0].id;
    else {
      const opts: Choice[] = ready.map((w) => {
        const best = targetsFor(w.id)
          .map((t) => ({ t, e: expected(g, id, t, 'RANGED', { fleshmetal, only: [w.id], ...(pact ?? {}) }, 20) }))
          .sort((x, y) => y.e.dmg - x.e.dmg)[0];
        return {
          id: w.id,
          label: `🎯 ${weaponLabel(w)}`,
          hint: `${weaponStats(w)} · mejor blanco: ${unitName(best.t)} (~${best.e.dmg.toFixed(1)})`,
          tone: 'red' as const,
        };
      });
      opts.push({ id: 'stop', label: fired.size ? 'No disparar el resto' : 'Cancelar', tone: 'gray' });
      const a = yield {
        say: fired.size
          ? `Te quedan armas por disparar. Cada una puede ir a un blanco distinto.`
          : `Cada arma se dispara por separado y puede elegir su propio blanco. ¿Con cuál empiezas?`,
        choice: opts,
        focus: [id],
        mood: 'pensando',
      };
      if (typeof a !== 'string' || a === 'stop') break;
      wid = a;
    }
    const weapon = all.find((w) => w.id === wid)!;
    // 2 · ¿a quién?
    const cands = targetsFor(wid);
    const hints = cands
      .map((t) => {
        const e = expected(g, id, t, 'RANGED', { fleshmetal, only: [wid], ...(pact ?? {}) });
        return `${unitName(t)} ~${e.dmg.toFixed(1)}${e.killChance > 0.05 ? ` (${Math.round(e.killChance * 100)}% de rematarla)` : ''}`;
      })
      .join(' · ');
    const t = yield {
      say: `${weaponLabel(weapon)} (${weaponStats(weapon)}). Elige blanco: ${hints}.`,
      pickUnit: { candidates: cands },
      focus: [id, ...cands],
      mood: 'pensando',
    };
    if (typeof t !== 'string' || !cands.includes(t)) {
      if (ready.length === 1 && fired.size === 0) return; // única arma: cancelar es no disparar
      continue;
    }
    // 3 · el Pacto Oscuro se decide una vez, al empezar a disparar
    if (!pact) pact = yield* askPact(g, id);
    let newContempt = false;
    if (!contemptOn && canUse(g, 'E', 'contempt') && expected(g, id, t, 'RANGED', { ...pact, fleshmetal, only: [wid] }, 16).dmg >= Math.min(5, woundsLeft(g, t) * 0.5)) {
      useStrat(g, 'E', 'contempt');
      contemptOn = t;
      newContempt = true;
    }
    fired.add(wid);
    for (const m of members(g, id)) m.shot = true;
    const before = woundsLeft(g, t);
    const { plan, result, outcome } = attack(g, id, t, 'RANGED', { ...pact, apPenalty: contemptOn === t, fleshmetal, only: [wid] });
    yield {
      title: `${unitName(id)}: ${weaponLabel(weapon)}`,
      roll: { result, cinematic: cinematicFor(g, t, 0) || outcome.destroyed || before <= 6 },
      say: `${damageText(unitName(id), result, outcome, t)}${plan.notes.length ? `\nModificadores: ${plan.notes.join(' · ')}.` : ''}`,
      radio: newContempt ? `${CAPTAIN}: «¡Armour of Contempt! Que su fuego rebote en nuestras placas.»` : undefined,
      arrows: [{ from: id, to: t, kind: 'shoot' }],
      focus: [id, t],
      boom: outcome.destroyed ? t : undefined,
      mood: outcome.destroyed ? 'emocionado' : result.damage > 0 ? 'feliz' : 'preocupado',
    };
    yield* reactToLoss(g, t, outcome);
    if (checkWipe(g)) return;
  }
  if (pact?.pact) yield* pactTest(g, id);
  checkWipe(g);
}

function* grenadesFlow(g: Game, id: string): Flow {
  const cands = squads(g, 'E').filter((t) => canSee(g, id, t) && squadEdge(g, id, t) <= 8);
  const t = yield { say: '¿A quién lanzas las GRANADAS? (a 8" o menos y visible)', pickUnit: { candidates: cands }, focus: [id, ...cands] };
  if (typeof t !== 'string' || !cands.includes(t)) return;
  useStrat(g, 'P', 'grenades');
  const before = g.units[t].alive;
  const result = resolveRoll({ kind: 'grenades', target: targetOf(g, t) });
  const outcome = applyMortals(g, t, result.damage, id);
  for (const m of members(g, id)) m.shot = true;
  yield {
    roll: { result },
    say: `${result.headline}.${outcome.destroyed ? ` ¡${unitName(t)} eliminada!` : before > g.units[t].alive ? '' : ' Las mortales se saltan la armadura.'} Esta unidad ya no puede disparar en esta fase.`,
    arrows: [{ from: id, to: t, kind: 'shoot' }],
    boom: outcome.destroyed ? t : undefined,
    mood: 'malvado',
  };
  yield* reactToLoss(g, t, outcome);
  checkWipe(g);
}

function* spiritsFlow(g: Game, id: string): Flow {
  const cands = squads(g, 'E').filter((t) => isVehicle(t) && squadEdge(g, id, t) <= 12);
  const t = cands.length === 1 ? cands[0] : yield { say: '¿Qué vehículo corrompes?', pickUnit: { candidates: cands } };
  if (typeof t !== 'string') return;
  g.usedTurn.push('spirits');
  const result = resolveRoll({ kind: 'machineSpirits', target: targetOf(g, t) });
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
  const p = p2d6(needed - bonus);
  const cinematic = p < 0.8;
  let r = resolveRoll({ kind: 'charge', bonus, needed, noAutoReroll: true });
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
    if (mine && canUse(g, 'P', 'reroll')) {
      const a = yield {
        say: `Falla con ${r.total}". ¿Gastas COMMAND RE-ROLL (1 PM) para repetir los 2D6? Te quedan ${g.cp.P} PM.`,
        choice: [
          { id: 'yes', label: 'Command Re-roll (1 PM)', tone: 'gold' },
          { id: 'no', label: 'Aceptar el fallo', tone: 'gray' },
        ],
        mood: 'pensando',
      };
      reroll = a === 'yes';
    } else if (!mine && canUse(g, 'E', 'reroll') && needed - bonus <= 9) {
      reroll = true;
    }
    if (reroll) {
      useStrat(g, side, 'reroll');
      r = resolveRoll({ kind: 'charge', bonus, needed, noAutoReroll: true });
      yield {
        title: '¡Repetición!',
        roll: { result: r, enemy: !mine, cinematic: true },
        say: `${mine ? 'Repites' : `${CAPTAIN.split(' ')[0]} repite con Command Re-roll`}: ${r.headline}`,
        arrows: [{ from: id, to: t, kind: 'charge' }],
        mood: r.success === mine ? 'emocionado' : 'preocupado',
      };
    }
  }
  if (r.success) {
    placeInContact(g, id, t);
    for (const m of members(g, id)) m.charged = true;
  }
  return !!r.success;
}

function* chargeFlow(g: Game, id: string): Flow {
  const u = g.units[id];
  let haste = false;
  if (u.advanced) {
    if (!canUse(g, 'P', 'reavers')) return;
    haste = true;
  }
  const cands = squads(g, 'E').filter((t) => squadEdge(g, id, t) <= 12);
  const hints = cands
    .map((t) => {
      const n = chargeNeeded(g, id, t);
      const b = chargeBonus(g, id, t, haste).bonus;
      return `${unitName(t)}: ${n}"${b ? ` −${b}` : ''} → ${Math.round(p2d6(n - b) * 100)}%`;
    })
    .join(' · ');
  const t = yield {
    say: `¿A quién cargas? ${hints}.${haste ? " (Al elegir, gastas 1 PM en Reavers' Haste.)" : ''}`,
    pickUnit: { candidates: cands },
    focus: [id, ...cands],
    rings: [{ at: id, r: 12, color: 'red', label: '12"', dashed: true }],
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
  return opts.sort((a, b) => woundsLeft(g, a) / (UNIT_VALUE[a] ?? 1) - woundsLeft(g, b) / (UNIT_VALUE[b] ?? 1))[0];
}

function* fightOne(g: Game, id: string): Generator<Step, void, Answer> {
  const u = g.units[id];
  if (u.alive <= 0 || u.fought) return;
  const targets = engagedWith(g, id);
  if (!targets.length) return;
  for (const m of members(g, id)) m.fought = true;
  let t: string;
  let pact: { pact: 'LETHAL' | 'SUSTAINED' | null; bloodshed: boolean } = { pact: null, bloodshed: false };
  let penalty = false;
  let radio: string | undefined;
  if (u.side === 'P') {
    if (targets.length > 1) {
      const a = yield { say: `${unitName(id)} lucha. ¿Contra quién?`, pickUnit: { candidates: targets }, focus: [id, ...targets] };
      t = typeof a === 'string' && targets.includes(a) ? a : targets[0];
    } else t = targets[0];
    pact = yield* askPact(g, id);
    if (canUse(g, 'E', 'contempt') && expected(g, id, t, 'MELEE', pact, 16).dmg >= Math.min(5, woundsLeft(g, t) * 0.5)) {
      useStrat(g, 'E', 'contempt');
      penalty = true;
      radio = `${CAPTAIN}: «¡Armour of Contempt!»`;
    }
  } else {
    t = aiMeleeTarget(g, id);
    if (canUse(g, 'P', 'obdurate')) {
      const e = expected(g, id, t, 'MELEE', {}, 20);
      const a = yield {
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
  const before = woundsLeft(g, t);
  const { plan, result, outcome } = attack(g, id, t, 'MELEE', { ...pact, apPenalty: penalty });
  yield {
    title: `Combate: ${unitName(id)} → ${unitName(t)}`,
    roll: { result, enemy: u.side === 'E', cinematic: outcome.destroyed || before <= 6 || isVehicle(t) },
    say: `${damageText(unitName(id), result, outcome, t)}${plan.notes.length ? `\nModificadores: ${plan.notes.join(' · ')}.` : ''}`,
    radio,
    arrows: [{ from: id, to: t, kind: 'charge' }],
    focus: [id, t],
    boom: outcome.destroyed ? t : undefined,
    intensity: 1,
    mood: (u.side === 'P') === result.damage > 0 ? 'emocionado' : 'preocupado',
  };
  yield* reactToLoss(g, t, outcome);
  if (pact.pact) yield* pactTest(g, id);
}

function* fightPhase(g: Game, side: Side): Flow {
  g.phase = 'COMBATE';
  g.used = [];
  const engaged = (s: Side) => squads(g, s).filter((id) => isEngaged(g, id));
  if (!engaged('P').length && !engaged('E').length) return;
  yield { title: 'Fase de Combate', say: 'Primero pegan las unidades que han cargado; luego, por turnos, todas las demás que estén trabadas.', intensity: 1, mood: 'malvado' };
  for (const id of engaged(side).filter((i) => g.units[i].charged)) {
    yield* fightOne(g, id);
    if (checkWipe(g)) return;
  }
  for (const id of engaged(other(side))) {
    yield* fightOne(g, id);
    if (checkWipe(g)) return;
  }
  for (const id of engaged(side)) {
    yield* fightOne(g, id);
    if (checkWipe(g)) return;
  }
  // Opportunistic Raiders: pega y retírate.
  if (side === 'P') {
    for (const id of squads(g, 'P')) {
      const u = g.units[id];
      if (!u.fought || u.alive <= 0 || !canUse(g, 'P', 'raiders')) continue;
      const max = keywordsOf(id).includes('MOUNTED') ? 12 : 6;
      const a = yield {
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
const ROLE: Record<string, Role> = {
  en_sm_intercessors: 'guardian',
  en_sm_lancer: 'gun',
  en_sm_eradicators: 'hunter',
  en_sm_vanguard: 'assault',
  en_sm_terminators: 'assault',
};

function roleOf(g: Game, id: string): Role {
  const r = ROLE[id] ?? 'assault';
  if (g.mood === 'furioso' && r === 'guardian') return 'assault';
  return r;
}

function scoreSpot(g: Game, id: string, p: Pos, role: Role): number {
  const ms = squadModels(g, id, p);
  let s = 0;
  const foes = squads(g, 'P');
  // objetivos
  const roleW = role === 'guardian' ? 1.2 : role === 'hunter' ? 1 : role === 'gun' ? 0.3 : 0.8;
  let pull = Infinity;
  for (const o of TUTORIAL_OBJECTIVES) {
    const c = g.control[o.id];
    const d = Math.min(...ms.map((m) => Math.hypot(m.x - o.x, m.y - o.y) - m.r)) - o.radiusInches;
    if (d <= 0) {
      // ¿ya hay otra unidad suya sentada ahí? entonces vale menos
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
    const value = (UNIT_VALUE[f] ?? 1) * (objectiveOf(g, f) ? 1.4 : 1);
    if (role !== 'assault' && d <= 24 && canSee(g, id, f)) {
      const hasRange = weaponsInRange(g, id, f, 'RANGED').length > 0;
      if (hasRange) bestShot = Math.max(bestShot, value * (role === 'hunter' && d <= 9 ? 1.6 : 1));
    }
    if (role === 'assault' && d <= 12) bestCharge = Math.max(bestCharge, value * p2d6(Math.ceil(d - 1)));
  }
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

function aiMove(g: Game, id: string): Pos | null {
  const u = g.units[id];
  const M = statsOf(u).movement;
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
  for (const t of squads(g, 'P')) {
    if (!canSee(g, id, t) || !weaponsInRange(g, id, t, 'RANGED').length) continue;
    const e = expected(g, id, t, 'RANGED', {}, 16);
    const v = e.dmg * (UNIT_VALUE[t] ?? 1) + e.killChance * 8 + (objectiveOf(g, t) ? 1 : 0);
    if (v > bestV) {
      bestV = v;
      best = t;
    }
  }
  return best;
}

function* enemyTurn(g: Game): Flow {
  g.turn = 'E';
  resetTurnFlags(g, 'E');
  g.phase = 'MANDO';
  g.used = [];
  g.cp.P += 1;
  g.cp.E += 1;
  const lostUnits = squads(g, 'E').length < 5;
  if ((g.vp.P >= g.vp.E + 10 || g.captainDead || (lostUnits && g.round >= 3)) && g.mood !== 'furioso') {
    g.mood = 'furioso';
    yield { title: `Ronda ${g.round} · Turno rival`, radio: line('furious'), say: `El Capitán cambia de táctica: deja los objetivos y va a por ti. Tú también ganas 1 PM (tienes ${g.cp.P}).`, mood: 'preocupado', intensity: 0.7 };
  } else {
    const k = g.round === 1 ? 'start' : g.vp.E > g.vp.P ? 'ahead' : g.vp.E < g.vp.P ? 'behind' : 'start';
    yield { title: `Ronda ${g.round} · Turno rival`, radio: line(k), say: `Turno del rival. En su Fase de Mando tú también ganas 1 PM (tienes ${g.cp.P}).`, mood: 'pensando', intensity: 0.5 };
  }

  // Oath of Moment: marca tu unidad más peligrosa a su alcance
  if (g.difficulty !== 'recluta') {
    const foes = squads(g, 'P');
    const pick = foes.sort((a, b) => (UNIT_VALUE[b] ?? 1) * (objectiveOf(g, b) ? 1.5 : 1) - (UNIT_VALUE[a] ?? 1) * (objectiveOf(g, a) ? 1.5 : 1))[0];
    if (pick && pick !== g.oath) {
      g.oath = pick;
      yield {
        title: 'Oath of Moment',
        radio: `${CAPTAIN}: «Hermanos, jurad ante el Emperador: ${unitName(pick)} no verá otro amanecer.»`,
        say: `OATH OF MOMENT, la regla de los Space Marines: el rival marca a ${unitName(pick)}. Este turno REPITE los impactos fallados contra esa unidad${DIFFICULTY[g.difficulty].oathWounds ? ' y los 1 al herir' : ''}. Escóndelos o acepta el golpe.`,
        focus: [pick],
        guide: pick,
        mood: 'preocupado',
      };
    }
  }

  // Movimiento
  g.phase = 'MOVIMIENTO';
  g.used = [];
  const arrows: Arrow[] = [];
  const moved: string[] = [];
  for (const id of squads(g, 'E')) {
    if (isEngaged(g, id)) continue;
    const from = { x: g.units[id].x, y: g.units[id].y };
    const p = aiMove(g, id);
    if (!p) continue;
    moveSquad(g, id, p);
    g.units[id].moved = true;
    arrows.push({ from, to: id, kind: 'move' });
    moved.push(id);
  }
  yield {
    title: 'Movimiento rival',
    say: moved.length ? `Se mueven: ${moved.map(unitName).join(', ')}.` : 'El rival no se mueve: aguanta sus posiciones.',
    arrows,
    focus: moved,
    mood: 'pensando',
  };

  // Disparo
  g.phase = 'DISPARO';
  g.used = [];
  for (const id of squads(g, 'E')) {
    if (isEngaged(g, id) || g.units[id].alive <= 0) continue;
    const t = aiShootTarget(g, id);
    if (!t) continue;
    let penalty = false;
    if (canUse(g, 'P', 'obdurate')) {
      const e = expected(g, id, t, 'RANGED', {}, 20);
      const a = yield {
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
    const { plan, result, outcome } = attack(g, id, t, 'RANGED', { apPenalty: penalty });
    g.units[id].shot = true;
    yield {
      title: `Disparo rival: ${unitName(id)}`,
      roll: { result, enemy: true, cinematic: outcome.destroyed || before <= 6 },
      say: `${damageText(unitName(id), result, outcome, t)}${plan.notes.length ? `\nModificadores: ${plan.notes.join(' · ')}.` : ''}`,
      radio: penalty && result.damage <= 2 ? line('obdurate') : undefined,
      arrows: [{ from: id, to: t, kind: 'shoot' }],
      focus: [id, t],
      boom: outcome.destroyed ? t : undefined,
      mood: result.damage > 0 ? 'preocupado' : 'emocionado',
    };
    yield* reactToLoss(g, t, outcome);
    if (checkWipe(g)) return;
  }

  // Carga
  g.phase = 'CARGA';
  g.used = [];
  for (const id of squads(g, 'E')) {
    const u = g.units[id];
    if (u.alive <= 0 || isEngaged(g, id) || roleOf(g, id) !== 'assault') continue;
    const cands = squads(g, 'P').filter((t) => squadEdge(g, id, t) <= 12);
    if (!cands.length) continue;
    const t = cands.sort(
      (a, b) =>
        (UNIT_VALUE[b] ?? 1) * p2d6(chargeNeeded(g, id, b)) - (UNIT_VALUE[a] ?? 1) * p2d6(chargeNeeded(g, id, a))
    )[0];
    if (chargeNeeded(g, id, t) > 10) continue;
    const ok = yield* chargeRoll(g, 'E', id, t, false);
    if (!ok) yield { radio: line('failCharge'), mood: 'feliz', say: '¡Se han quedado cortos! Respira.' };
  }

  yield* fightPhase(g, 'E');
  if (checkWipe(g)) return;
  const pts = scoreTurn(g, 'E');
  if (g.round >= 2) {
    yield {
      title: 'Puntuación rival',
      say: `El rival controla ${pts / 5} objetivo${pts === 5 ? '' : 's'}: +${pts} PV. Marcador: tú ${g.vp.P} – ${g.vp.E} rival.`,
      mood: pts >= 10 ? 'preocupado' : 'pensando',
    };
  }
}

// ───────────── la partida completa ─────────────

function phaseIntro(g: Game, ph: Phase): string {
  const inRes = Object.values(g.units).filter((u) => u.side === 'P' && u.reserve && u.alive > 0);
  switch (ph) {
    case 'MOVIMIENTO':
      return `Fase de Movimiento. Haz clic en una de tus unidades y elige qué hace.${
        inRes.length && g.round >= 2 ? ` Tienes en Reserva: ${inRes.map((u) => u.name).join(', ')}.${g.round === 3 ? ' ¡ÚLTIMA OPORTUNIDAD: si no bajan esta ronda, se pierden!' : ''}` : ''
      } Cuando acabes, pulsa «Terminar fase».`;
    case 'DISPARO':
      return 'Fase de Disparo. Elige una unidad y dispara. Unidad que retrocedió o está trabada en combate no dispara.';
    case 'CARGA':
      return 'Fase de Carga. Con un enemigo a 12" o menos puedes cargar: 2D6 y tienes que llegar a menos de 1". Te digo la probabilidad antes de que elijas.';
    default:
      return '';
  }
}

export function* gameLoop(g: Game): Flow {
  yield {
    title: 'Partida libre',
    say: `${g.mission}\n\nGana quien tenga más PUNTOS DE VICTORIA tras 5 rondas: desde la ronda 2, al final de tu turno sumas 5 PV por objetivo que controles (máx. 15). Si aniquilas al rival, ganas al instante. Yo solo te aconsejo: las decisiones son tuyas... y se puede perder.`,
    mood: 'malvado',
    radio: line('start'),
    intensity: 0.3,
  };
  for (let round = 1; round <= ROUNDS; round++) {
    g.round = round;
    // ── tu turno ──
    g.turn = 'P';
    resetTurnFlags(g, 'P');
    g.phase = 'MANDO';
    g.used = [];
    g.cp.P += 1;
    g.cp.E += 1;
    yield {
      title: `Ronda ${round} · Tu turno`,
      say: `Fase de Mando: +1 PM para cada bando. Tienes ${g.cp.P} PM. Marcador: tú ${g.vp.P} – ${g.vp.E} rival.${round === ROUNDS ? ' ¡ÚLTIMA RONDA!' : ''}`,
      mood: 'feliz',
      intensity: 0.3 + round * 0.08,
    };
    for (const ph of ['MOVIMIENTO', 'DISPARO', 'CARGA'] as Phase[]) {
      g.phase = ph;
      g.used = [];
      yield { free: true, title: `Ronda ${round} · ${PHASE_NAME[ph]}`, say: phaseIntro(g, ph), mood: 'pensando' };
      if (checkWipe(g)) break;
    }
    if (!g.over) yield* fightPhase(g, 'P');
    if (checkWipe(g)) break;
    if (round === 3) {
      const lost = Object.values(g.units).filter((u) => u.side === 'P' && u.reserve && u.alive > 0);
      for (const u of lost) u.alive = 0;
      if (lost.length) yield { say: `Al final de la ronda 3, lo que sigue en Reserva se da por perdido: ${lost.map((u) => u.name).join(', ')}. Lección: baja los refuerzos a tiempo.`, mood: 'preocupado' };
    }
    const pts = scoreTurn(g, 'P');
    updateControl(g);
    if (round >= 2) {
      yield {
        title: 'Puntuación',
        say: `Controlas ${objectivesHeld(g, 'P')} objetivo${objectivesHeld(g, 'P') === 1 ? '' : 's'}: +${pts} PV. Marcador: tú ${g.vp.P} – ${g.vp.E} rival.`,
        mood: pts >= 10 ? 'emocionado' : pts === 0 ? 'preocupado' : 'feliz',
      };
    } else {
      yield { say: `Fin de tu primer turno. En la ronda 1 nadie puntúa: es para colocarse. Ahora le toca al rival.`, mood: 'pensando' };
    }
    if (checkWipe(g)) break;
    // ── turno rival ──
    yield* enemyTurn(g);
    if (checkWipe(g)) break;
  }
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
  if (sel) {
    const id = squadOf(g, sel);
    const u = g.units[id];
    if (u.side !== 'P') {
      const s = statsOf(u);
      const obj = objectiveOf(g, id);
      return `${u.name}: ${u.alive} miniatura${u.alive > 1 ? 's' : ''}, ${woundsLeft(g, id)} heridas en total. R${s.toughness} Sv${s.save}+${s.invuln ? ` ${s.invuln}++` : ''}.${obj ? ' Está SOBRE un objetivo: le pegas con +1 FP.' : ''}`;
    }
    if (g.phase === 'MOVIMIENTO' && !u.reserve && !u.moved) {
      const free = TUTORIAL_OBJECTIVES.filter((o) => g.control[o.id] !== 'P')
        .map((o) => ({ o, d: Math.hypot(o.x - u.x, o.y - u.y) - o.radiusInches }))
        .sort((a, b) => a.d - b.d)[0];
      return `${u.name}: mueve ${statsOf(u).movement}".${free ? ` El objetivo libre más cercano está a ~${Math.max(0, free.d).toFixed(0)}".` : ''} Si avanza, no podrá cargar (salvo Reavers' Haste, 1 PM).`;
    }
    if (g.phase === 'DISPARO' && !u.shot) {
      const t = rangedTargets(g, id);
      if (!t.length) return `${u.name} no ve a nadie a su alcance.`;
      const best = t.map((x) => ({ x, e: expected(g, id, x, 'RANGED', {}, 20) })).sort((a, b) => b.e.dmg - a.e.dmg)[0];
      return `${u.name} puede disparar a ${t.map(unitName).join(', ')}. Lo que más daño hace: ${unitName(best.x)} (~${best.e.dmg.toFixed(1)}).`;
    }
    if (g.phase === 'CARGA') {
      const c = squads(g, 'E').filter((t) => squadEdge(g, id, t) <= 12);
      if (!c.length) return `${u.name} no tiene enemigos a 12".`;
      return c
        .map((t) => {
          const n = chargeNeeded(g, id, t);
          const b = chargeBonus(g, id, t, u.advanced).bonus;
          return `${unitName(t)}: necesitas ${n}"${b ? ` (−${b})` : ''} = ${Math.round(p2d6(n - b) * 100)}%`;
        })
        .join(' · ');
    }
    return `${u.name} ya ha actuado en esta fase.`;
  }
  const held = objectivesHeld(g, 'P');
  const theirs = objectivesHeld(g, 'E');
  const tips: string[] = [];
  if (g.phase === 'MOVIMIENTO') {
    if (held < 2 && g.round >= 1) tips.push(`Controlas ${held} objetivo${held === 1 ? '' : 's'} y el rival ${theirs}. Cada uno vale 5 PV por turno: los Legionaries (OC 2) son tus mejores ocupas.`);
    const res = Object.values(g.units).filter((u) => u.side === 'P' && u.reserve && u.alive > 0);
    if (res.length && g.round >= 2) tips.push(`Tienes ${res.length} unidad${res.length > 1 ? 'es' : ''} en Reserva lista${res.length > 1 ? 's' : ''} para Deep Strike.`);
  }
  if (g.phase === 'DISPARO' && g.marked === null && squads(g, 'E').some((t) => isVehicle(t)) && g.units.lord_discordant?.alive > 0) {
    tips.push('Si el Lord Discordant está a 12" del tanque, empieza por Corrupt Machine Spirits.');
  }
  if (g.cp.P >= 3) tips.push(`Tienes ${g.cp.P} PM: no los acumules, ¡úsalos!`);
  if (g.cp.P === 0) tips.push('Sin PM: cuidado con las cargas largas, no podrás repetir.');
  return tips.join(' ') || 'Elige una unidad (clic sobre ella) para ver qué puede hacer.';
}
