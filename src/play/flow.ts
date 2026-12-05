// Desarrollo de la partida libre como generadores: cada `yield` es un momento que la
// interfaz enseña (una tirada, una pregunta, un clic en el tablero...). Así el turno
// rival, las decisiones a mitad de acción y los combates se leen como una secuencia.
import { rollD6 } from '../engine/combatEngine';
import { WeaponProfile } from '../types/warhammer';
import { resolveRoll, RollResult } from '../tutorial/dice';
import { Arrow, Mood, Pos, Ring } from '../tutorial/scenes';
import { battle } from './battle';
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
  engagedWith,
  expected,
  FLESHMETAL,
  Game,
  hasChaosIcon,
  hasLeader,
  hazard,
  isEngaged,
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
  unitName,
  unitValue,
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

// ───────────── el comandante rival (personalidad) ─────────────

function line(k: string): string {
  const c = battle().commander;
  const l = c.lines[k] ?? c.lines.start;
  return `${c.name}: «${l[Math.floor(Math.random() * l.length)]}»`;
}

const boss = () => battle().commander.name;

// ───────────── utilidades ─────────────

const ENGAGE_RINGS = (g: Game, side: Side, r: number, color: Ring['color']): Ring[] =>
  squads(g, side).map((id) => ({ at: id, r, color, dashed: true }));

function damageText(name: string, r: RollResult, o: Outcome, target: string): string {
  if (o.destroyed) return `¡${unitName(target)} DESTRUIDA! ${r.headline}`;
  if (o.leaderKilled) return `¡${leaderName(target)} ELIMINADO! ${r.headline}`;
  if (r.damage === 0) return `${r.headline}. ${name} no consigue nada.`;
  return r.headline;
}

const cinematicFor = (g: Game, target: string, maxDamageGuess: number) =>
  isVehicle(target) || target === 'lord_discordant' || woundsLeft(g, target) <= maxDamageGuess;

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
  g.stats.pacts.made++;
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

function rangedTargets(g: Game, id: string): string[] {
  const all = members(g, id).flatMap((m) => weaponsOf(m, 'RANGED', { all: true }));
  if (!all.length) return [];
  return squads(g, 'E').filter((t) => canSee(g, id, t) && weaponsInRange(g, id, t, 'RANGED', { all: true, fleshmetal: 'oblit_hail' }).length > 0);
}

export function actionsFor(g: Game, sel: string): Action[] {
  if (g.turn !== 'P') return [];
  const id = squadOf(g, sel);
  const u = g.units[id];
  if (!u || u.side !== 'P' || u.alive <= 0) return [];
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
      const veh = squads(g, 'E').filter((t) => keywordsOf(t).includes('VEHICLE') && squadEdge(g, id, t) <= 12);
      if (veh.length) out.push({ id: 'spirits', label: '⚡ Corrupt Machine Spirits', hint: 'mortales a un vehículo a 12" y lo marca (Spirit Thief)', tone: 'purple' });
    }
    if (!u.shot && !u.fellBack && !isEngaged(g, id)) {
      if (rangedTargets(g, id).length) out.push({ id: 'shoot', label: '🎯 Disparar', hint: 'arma por arma, cada una a su blanco' });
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
    if (id === 'lord_discordant' && canUse(g, 'P', 'warpcharged')) {
      const a = yield {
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
  };
  const o = fails ? hazard(g, owner, fails) : null;
  yield {
    title: '⚠ Hazardous',
    roll: { result, cinematic: true },
    say: fails ? `La sobrecarga se cobra su precio: ${unitName(owner)} pierde ${g.units[owner].max === 1 ? `${3 * fails} heridas` : `${fails} miniatura${fails > 1 ? 's' : ''}`}.` : 'Sobrecarga sin consecuencias. ¡Ha merecido la pena!',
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
      choice: FLESHMETAL.map((f) => ({ id: f.id, label: f.label, hint: f.hint, tone: 'purple' as const })),
      focus: [id],
    };
    if (typeof a !== 'string') return;
    fleshmetal = a;
  }
  const entries = members(g, id).flatMap((m) => weaponsOf(m, 'RANGED', { fleshmetal, all: true }).map((w) => ({ w, owner: m.id })));
  const groupOf = (w: WeaponProfile) => w.optionGroup ?? w.id;
  const fired = new Set<string>();
  let pact: { pact: 'LETHAL' | 'SUSTAINED' | null; bloodshed: boolean } | null = null;
  let contemptOn: string | null = null; // Armour of Contempt protege solo a esa unidad
  const opts = { fleshmetal, all: true };
  const targetsFor = (wid: string) => squads(g, 'E').filter((t) => canSee(g, id, t) && weaponsInRange(g, id, t, 'RANGED', opts).some((w) => w.id === wid));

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
    const t = yield {
      say: `${weaponLabel(weapon)} (${weaponStats(weapon)}). Elige blanco: ${hints}.`,
      pickUnit: { candidates: cands },
      focus: [id, ...cands],
      mood: 'pensando',
    };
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
    if (!pact) pact = yield* askPact(g, id);
    let newContempt = false;
    if (!contemptOn && canUse(g, 'E', 'contempt') && expected(g, id, t, 'RANGED', { ...pact, ...opts, only: [wid], allWeapons: true }, 16).dmg >= Math.min(5, woundsLeft(g, t) * 0.5)) {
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
    if (weapon.abilities.includes('HAZARDOUS')) yield* hazardousCheck(g, owner, weapon);
    if (checkWipe(g)) return;
  }
  if (pact?.pact && g.units[id].alive > 0) yield* pactTest(g, id);
  checkWipe(g);
}

function* grenadesFlow(g: Game, id: string): Flow {
  const cands = squads(g, 'E').filter((t) => canSee(g, id, t) && squadEdge(g, id, t) <= 8);
  const t = yield { say: '¿A quién lanzas las GRANADAS? (a 8" o menos y visible)', pickUnit: { candidates: cands }, focus: [id, ...cands] };
  if (typeof t !== 'string' || !cands.includes(t)) return;
  useStrat(g, 'P', 'grenades');
  const result = resolveRoll({ kind: 'grenades', target: targetOf(g, t) });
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
        say: `${mine ? 'Repites' : `${boss()} repite con Command Re-roll`}: ${r.headline}`,
        arrows: [{ from: id, to: t, kind: 'charge' }],
        mood: r.success === mine ? 'emocionado' : 'preocupado',
      };
    }
  }
  g.stats.charges.push({ unit: id, target: t, p, ok: !!r.success, round: g.round, side });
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
  return opts.sort((a, b) => woundsLeft(g, a) / unitValue(a) - woundsLeft(g, b) / unitValue(b))[0];
}

type PactChoice = { pact: 'LETHAL' | 'SUSTAINED' | null; bloodshed: boolean };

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
  const a = yield {
    say: `${unitName(t)} protege a ${leaderName(t)} (${tu.leaderWounds} heridas). Con PRECISION puedes saltarte a los guardaespaldas y atacarle directamente.`,
    choice: opts,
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

function* meleeRoll(g: Game, id: string, t: string, opts: { pact: PactChoice; penalty: boolean; only?: string[]; precision?: boolean; radio?: string }): Generator<Step, void, Answer> {
  const u = g.units[id];
  if (g.units[t].alive <= 0) return;
  const before = woundsLeft(g, t);
  const { plan, result, outcome } = attack(g, id, t, 'MELEE', { ...opts.pact, apPenalty: opts.penalty, only: opts.only, precision: opts.precision });
  if (!plan.weapons.length) return;
  yield {
    title: `Combate: ${unitName(id)} → ${opts.precision ? leaderName(t) : unitName(t)}`,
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

function* fightOne(g: Game, id: string): Generator<Step, void, Answer> {
  const u = g.units[id];
  if (u.alive <= 0 || u.fought) return;
  const targets = engagedWith(g, id);
  if (!targets.length) return;
  for (const m of members(g, id)) m.fought = true;
  let t: string;
  let pact: PactChoice = { pact: null, bloodshed: false };
  let penalty = false;
  let radio: string | undefined;
  let toLeader: string[] = [];
  if (u.side === 'P') {
    if (targets.length > 1) {
      const a = yield { say: `${unitName(id)} lucha. ¿Contra quién?`, pickUnit: { candidates: targets }, focus: [id, ...targets] };
      t = typeof a === 'string' && targets.includes(a) ? a : targets[0];
    } else t = targets[0];
    toLeader = yield* askPrecision(g, id, t);
    pact = yield* askPact(g, id);
    if (canUse(g, 'E', 'contempt') && expected(g, id, t, 'MELEE', pact, 16).dmg >= Math.min(5, woundsLeft(g, t) * 0.5)) {
      useStrat(g, 'E', 'contempt');
      penalty = true;
      radio = `${boss()}: «¡${battle().commander.defense}!» (tu FP empeora en 1)`;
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
  if (toLeader.length) {
    const leaderWas = !!g.units[t].leaderAlive;
    yield* meleeRoll(g, id, t, { pact, penalty, only: toLeader, precision: true, radio });
    if (leaderWas && !g.units[t].leaderAlive && members(g, id).some((m) => m.id === 'master_of_executions')) {
      g.cp.P += 1;
      yield { title: 'Trophy Taker', say: `El Master of Executions se cobra la cabeza de ${leaderName(t)}: TROPHY TAKER te da +1 PM (tienes ${g.cp.P}).`, mood: 'malvado' };
    }
    const rest = members(g, id)
      .flatMap((m) => weaponsOf(m, 'MELEE'))
      .map((w) => w.id)
      .filter((w) => !toLeader.includes(w));
    if (rest.length) yield* meleeRoll(g, id, t, { pact, penalty, only: rest });
  } else {
    yield* meleeRoll(g, id, t, { pact, penalty, radio });
  }
  if (pact.pact && g.units[id].alive > 0) yield* pactTest(g, id);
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
  yield { title: 'Fase de Combate', say: 'Primero pegan las unidades que han cargado; luego, por turnos, todas las demás que estén trabadas.', intensity: 1, mood: 'malvado' };
  const fight = function* (id: string): Generator<Step, void, Answer> {
    const wasEnemy = g.units[id].side === 'E' && !g.units[id].fought;
    yield* fightOne(g, id);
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
  for (const o of battle().objectives) {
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
    const v = e.dmg * unitValue(t) + e.killChance * 8 + (objectiveOf(g, t) ? 1 : 0);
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
  const ok = yield* pickDestination(g, a, 99, 'deep', `¿Dónde caen los ${unitName(a)}? A más de 9" de cualquier enemigo.`, { rings: ENGAGE_RINGS(g, 'E', 9, 'red') });
  if (!ok) return;
  useStrat(g, 'P', 'ingress');
  g.units[a].reserve = false;
  updateControl(g);
}

function* enemyTurn(g: Game): Flow {
  g.turn = 'E';
  resetTurnFlags(g, 'E');
  g.phase = 'MANDO';
  g.used = [];
  g.cp.P += 1;
  g.cp.E += 1;
  const lostUnits = squads(g, 'E').length < battle().scenario.enemies.length;
  if ((g.vp.P >= g.vp.E + 10 || g.warlordDead || (lostUnits && g.round >= 3)) && g.mood !== 'furioso') {
    g.mood = 'furioso';
    yield { title: `Ronda ${g.round} · Turno rival`, radio: line('furious'), say: `${boss()} cambia de táctica: deja los objetivos y va a por ti. Tú también ganas 1 PM (tienes ${g.cp.P}).`, mood: 'preocupado', intensity: 0.7 };
  } else {
    const k = g.round === 1 ? 'start' : g.vp.E > g.vp.P ? 'ahead' : g.vp.E < g.vp.P ? 'behind' : 'start';
    yield { title: `Ronda ${g.round} · Turno rival`, radio: line(k), say: `Turno del rival. En su Fase de Mando tú también ganas 1 PM (tienes ${g.cp.P}).`, mood: 'pensando', intensity: 0.5 };
  }

  // Regla de ejército: marca tu unidad más peligrosa (Oath of Moment y equivalentes)
  const cmd = battle().commander;
  if (g.difficulty !== 'recluta') {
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
  yield* offerRapidIngress(g);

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
    const t = cands.sort((a, b) => unitValue(b) * p2d6(chargeNeeded(g, id, b)) - unitValue(a) * p2d6(chargeNeeded(g, id, a)))[0];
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
        inRes.length && g.round >= 2 ? ` Tienes en Reserva: ${inRes.map((u) => u.name).join(', ')}: pulsa «☄ Bajar…» abajo (o haz clic en ellos en el recuadro de Reserva).${g.round === 3 ? ' ¡ÚLTIMA OPORTUNIDAD: si no bajan esta ronda, se pierden!' : ''}` : ''
      } Cuando acabes, pulsa «Terminar fase».`;
    case 'DISPARO':
      return 'Fase de Disparo. Elige una unidad y dispara arma por arma. Unidad que retrocedió o está trabada en combate no dispara.';
    case 'CARGA':
      return 'Fase de Carga. Con un enemigo a 12" o menos puedes cargar: 2D6 y tienes que llegar a menos de 1". Te digo la probabilidad antes de que elijas.';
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
  const sc = battle().scenario;
  yield {
    title: 'Partida libre',
    say: `${g.mission}\n\nRival: ${sc.title}. Mapa: ${g.cfg.map}.\nGana quien tenga más PUNTOS DE VICTORIA tras 5 rondas: desde la ronda 2, al final de tu turno sumas 5 PV por objetivo que controles (máx. 15). Si aniquilas al rival, ganas al instante. Yo solo te aconsejo: las decisiones son tuyas... y se puede perder.`,
    mood: 'malvado',
    radio: line('start'),
    intensity: 0.3,
  };
  if (g.cfg.deploy) {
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
      for (const u of lost) {
        u.alive = 0;
        g.stats.reserveLost.push(u.name);
      }
      if (lost.length) yield { say: `Al final de la ronda 3, lo que sigue en Reserva se da por perdido: ${lost.map((u) => u.name).join(', ')}. Lección: baja los refuerzos a tiempo.`, mood: 'preocupado' };
    }
    recordTurn(g);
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
      const free = battle()
        .objectives.filter((o) => g.control[o.id] !== 'P')
        .map((o) => ({ o, d: Math.hypot(o.x - u.x, o.y - u.y) - o.radiusInches }))
        .sort((a, b) => a.d - b.d)[0];
      return `${u.name}: mueve ${statsOf(u).movement}".${free ? ` El objetivo libre más cercano está a ~${Math.max(0, free.d).toFixed(0)}".` : ''} Si avanza, no podrá cargar (salvo Reavers' Haste, 1 PM).`;
    }
    if (g.phase === 'DISPARO' && !u.shot) {
      const t = rangedTargets(g, id);
      if (!t.length) return `${u.name} no ve a nadie a su alcance.`;
      const best = t.map((x) => ({ x, e: expected(g, id, x, 'RANGED', {}, 20) })).sort((a, b) => b.e.dmg - a.e.dmg)[0];
      return `${u.name} puede disparar a ${t.map(unitName).join(', ')}. Lo que más daño hace: ${unitName(best.x)} (~${best.e.dmg.toFixed(1)} con todas sus armas).`;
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
    if (held < 2) tips.push(`Controlas ${held} objetivo${held === 1 ? '' : 's'} y el rival ${theirs}. Cada uno vale 5 PV por turno: los Legionaries (OC 2) son tus mejores ocupas.`);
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
  )[k] ?? k;
}
