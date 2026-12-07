// ⚔ BATALLAS TERRESTRES DE LA GRAN CRUZADA (fase E). Dos tipos:
//  · Asalto planetario: una flota con escuadras en un sistema con guarnición (y, si tiene defensas orbitales, con la
//    órbita dominada) desembarca. Si ganas, el sistema es tuyo.
//  · Abordaje: una flota con escuadras en el mismo sistema que una patrulla la aborda. Si ganas, capturas una nave.
// La batalla se juega en el tablero con el modo que elijas (tú, 2 contra 2 con Circe, película o al instante) y su
// resultado vuelve a la galaxia (BattleConfig.crusade lleva la etiqueta de la batalla pendiente).
import { circeMood, moraleBonus, moraleKey, moraleLabel } from '../consejo';
import { tacticalKeys } from './tecnologia';
import type { Game } from '../game';
import { barracksBonus, khorneBonus } from './obras';
import { treatyBlock } from './diplomacia';
import { armyBonus, groundBonus } from './empireo';
import type { BattleConfig } from '../battle';
import { DEFAULT_MISSION, type PrimKey } from '../missions';
import { docsOf } from './diplomacia';
import { legionGarrison } from './rivleg';
import { SCENARIOS } from '../battle';
import { CRUSADE_MAPS, isCrusadeMap } from '../../data/crusadeMaps';
import { SIEGE_IDS } from '../../data/siegeLegion';
import { legion, rankOf, UNIT_IDS, unitName } from '../veteranos';
import { saveTemple } from '../templo';
import { galaxy, garrisonOf, gstate, log, ownerOf, refreshFog, save, type GState } from './estado';
import { armada, fl, fleetById, piratesAllied, pirateBoardNeed, orbitHeld, PATROL_NAME, SHIPS, shipCount, troopCap, una, type Fleet, type Patrol, type ShipCls } from './flotas';

export type BKind = 'asalto' | 'abordaje';
export type BMode = 'jugar' | 'duo' | 'pelicula' | 'instante';
export interface Pending {
  tag: string;
  kind: BKind;
  sys: string;
  fleet: string;
  patrol?: string;
  faction: string;
  foes: string[];
  map: string;
  army: string[];
  mode: BMode;
  tier?: Tier; // fase H: escala de la batalla
  formation?: Formation;
  allies?: { scenario: number; foes: string[] };
  primary?: PrimKey;
}
/** Escala de una batalla terrestre según el objetivo (fase H). */
export type Tier = 'escaramuza' | 'guarnicion' | 'fortaleza' | 'capital';
export const TIER_INFO: Record<Tier, { name: string; text: string; primary: PrimKey }> = {
  escaramuza: { name: 'Escaramuza', text: 'Una guarnición pequeña: rápido y sucio.', primary: 'purge' },
  guarnicion: { name: 'Guarnición', text: 'Un sistema defendido: hay que tomar y aguantar.', primary: 'takehold' },
  fortaleza: { name: 'Fortaleza', text: 'Murallas, bastiones y lo mejor de su ejército.', primary: 'scorched' },
  capital: { name: 'Capital', text: 'El corazón de su poder: dos ejércitos y el objetivo clave.', primary: 'linchpin' },
};
/** Cómo forma el enemigo: qué unidades saca de su lista. */
export type Formation = 'linea' | 'horda' | 'elite' | 'blindada' | 'cazadores';
export const FORMATION_INFO: Record<Formation, { name: string; text: string }> = {
  linea: { name: 'Línea de batalla', text: 'Equilibrada: tropas de línea y apoyo.' },
  horda: { name: 'Horda', text: 'Muchas unidades baratas: te ahogan por número.' },
  elite: { name: 'Élite', text: 'Pocas unidades, las más caras y duras.' },
  blindada: { name: 'Puño blindado', text: 'Vehículos y monstruos por delante.' },
  cazadores: { name: 'Cazadores', text: 'Unidades rápidas, que vuelan o caen del cielo.' },
};
export interface Force {
  faction: string;
  foes: string[];
  map: string;
  tier?: Tier;
  formation?: Formation;
  allies?: { scenario: number; foes: string[] };
  primary?: PrimKey;
}
const ext = (g: GState) => g as GState & { pending?: Pending };
export const pendingBattle = (g: GState) => ext(g).pending;

const FAC_SCENARIO: Record<string, number> = { 'Space Marines': 0, Orks: 1, 'Astra Militarum': 3, "T'au Empire": 8, 'Piratas del Vacío': 10 };
export const PIRATES = 'Piratas del Vacío';
/** Superioridad naval para abordar: el grueso de la flota se encarga del contingente mientras las escuadras asaltan una nave. */
export const BOARD_EDGE = 2;
/** Con garfios magnéticos piratas (enclave) basta con 1,5 veces. */
export const boardEdge = (f: Fleet) => (f.pir?.includes('garfios') ? 1.5 : BOARD_EDGE);
export const FAC_LABEL: Record<string, string> = {
  'Space Marines': 'Marines Espaciales',
  Orks: 'Orkos',
  'Astra Militarum': 'Astra Militarum',
  "T'au Empire": "Imperio T'au",
  'Piratas del Vacío': 'Piratas del Vacío',
};
function weakest(faction: string, n: number): string[] {
  const sc = SCENARIOS[FAC_SCENARIO[faction]];
  return [...sc.enemies]
    .sort((a, b) => a.points - b.points)
    .slice(0, Math.max(1, Math.min(n, sc.enemies.length)))
    .map((e) => e.id);
}
const foesPoints = (faction: string, foes: string[]) => SCENARIOS[FAC_SCENARIO[faction]].enemies.filter((e) => foes.includes(e.id)).reduce((a, e) => a + e.points, 0);

/** Las unidades que pueden luchar: tu legión y la legión de asedio de Circe (los caídos luchan como reemplazos). */
export const armyPool = (): string[] => [...UNIT_IDS, ...SIEGE_IDS];
export const isFallen = (id: string) => !!legion()[id]?.fallen;
export const maxArmy = (f: Fleet) => Math.max(1, Math.min(8 + armyBonus(), f.troops + armyBonus()));

// ───────── qué se puede hacer y contra qué ─────────
function hashStr(...xs: (string | number)[]) {
  let h = 2166136261;
  for (const x of xs) for (const ch of String(x)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
}
/** Elige las unidades enemigas según la formación. */
export function formUp(faction: string, n: number, form: Formation): string[] {
  const all = [...SCENARIOS[FAC_SCENARIO[faction]].enemies].sort((a, b) => a.points - b.points);
  const has = (e: (typeof all)[number], ks: string[]) => e.keywords.some((k) => ks.includes(k));
  let pick: typeof all;
  if (form === 'horda') pick = all.slice(0, n + 2);
  else if (form === 'elite') pick = all.slice(-Math.max(2, n - 1));
  else if (form === 'blindada' || form === 'cazadores') {
    const ks = form === 'blindada' ? ['VEHICLE', 'MONSTER'] : ['FLY', 'DEEP_STRIKE', 'MOUNTED'];
    const first = all.filter((e) => has(e, ks));
    pick = [...first, ...all.filter((e) => !first.includes(e))].slice(0, n);
  } else pick = all.slice(0, n);
  return pick.slice(0, Math.min(8, all.length)).map((e) => e.id);
}
function formationFor(g: GState, key: string, faction: string, tier: Tier): Formation {
  if (faction === PIRATES) return hashStr(g.seed, key) % 2 ? 'horda' : 'linea';
  const fac = faction === 'Orks' ? 'orkos' : faction === "T'au Empire" ? 'tau' : 'imperio';
  const docs = docsOf(fac, g);
  if (docs.includes('enjambre')) return 'horda';
  if (docs.includes('blindaje') && tier !== 'escaramuza') return 'blindada';
  const pool: Formation[] = tier === 'escaramuza' ? ['linea', 'horda', 'cazadores'] : tier === 'guarnicion' ? ['linea', 'horda', 'blindada', 'cazadores'] : ['elite', 'blindada', 'linea'];
  return pool[hashStr(g.seed, key) % pool.length];
}
export function assaultForce(g: GState, sys: string): Force {
  const s = galaxy(g).byId[sys];
  const own = ownerOf(g, sys);
  const gar = garrisonOf(g, sys) + legionGarrison(g, sys); // las legiones rivales acuarteladas también defienden (fase D5)
  const fort = gar >= 5 || docsOf(own, g).includes('fortificacion');
  const tier: Tier = s.capital ? 'capital' : fort ? 'fortaleza' : gar >= 3 ? 'guarnicion' : 'escaramuza';
  const heavy = s.capital || gar >= 4;
  // en los sistemas libres, quienes se atrincheran son piratas
  const faction = own === 'tau' ? "T'au Empire" : own === 'libre' ? PIRATES : own === 'orkos' ? 'Orks' : heavy ? 'Space Marines' : 'Astra Militarum';
  const n = { escaramuza: 2 + Math.min(1, gar - 1), guarnicion: 4, fortaleza: 5 + (gar >= 7 ? 1 : 0), capital: 6 }[tier];
  const formation = formationFor(g, sys, faction, tier);
  // las capitales imperiales las defienden marines Y guardia imperial
  const allies = tier === 'capital' && faction === 'Space Marines' ? { scenario: FAC_SCENARIO['Astra Militarum'], foes: formUp('Astra Militarum', 3, 'linea') } : undefined;
  const map = tier === 'escaramuza' ? 'Distrito del Diezmo' : 'Muralla de la Colmena';
  return { faction, foes: formUp(faction, Math.max(1, n), formation), map, tier, formation, allies, primary: TIER_INFO[tier].primary };
}
export function boardingForce(p: Patrol): Force {
  const faction =
    p.fac === 'piratas' || p.fac === 'libre' ? PIRATES : p.fac === 'tau' ? "T'au Empire" : p.fac === 'orkos' ? 'Orks' : p.fac === 'imperio' && p.str >= 5 ? 'Space Marines' : 'Astra Militarum';
  return { faction, foes: weakest(faction, Math.min(5, 1 + Math.ceil(p.str / 1.5))), map: p.str <= 2 ? 'Carguero Clase Gélida' : p.str <= 4 ? 'Crucero de Escolta' : 'Muelle Orbital' };
}
/** La nave que te quedas al ganar un abordaje. */
export const prizeOf = (p: Patrol): ShipCls => (p.str >= 5 ? 'fragata' : p.str >= 3 ? 'destructor' : 'corbeta');

export function assaultBlock(g: GState, f: Fleet): string | null {
  if (f.prog) return 'La flota está en ruta.';
  const own = ownerOf(g, f.at);
  if (own === 'anarquia') return 'El sistema ya es tuyo.';
  if (garrisonOf(g, f.at) <= 0) return own === 'libre' ? 'No hay a quién asaltar: colonízalo.' : 'Sin guarnición.';
  if (!f.troops) return 'Necesitas escuadras a bordo (embárcalas en Roca Negra).';
  if (!orbitHeld(g, f.at)) return 'Las defensas orbitales impiden el desembarco: vence primero su batalla naval (quédate en el sistema al acabar el turno).';
  if (pendingBattle(g)) return 'Ya hay una batalla preparada.';
  return null;
}
export function boardingBlock(g: GState, f: Fleet, p: Patrol): string | null {
  if (f.prog || p.at !== f.at) return 'Tienen que estar en el mismo sistema.';
  if (!f.troops) return 'Necesitas escuadras a bordo.';
  if ((p.fac === 'piratas' || p.fac === 'libre') && piratesAllied(g)) return 'Estos piratas navegan para ti: no se abordan.';
  const need = p.fac === 'piratas' || p.fac === 'libre' ? pirateBoardNeed(f, p.str) : Math.ceil(boardEdge(f) * p.str);
  if (armada(f) < need)
    return `Sin superioridad no hay abordaje: necesitas al menos ${need} de Armada (tienes ${armada(f)}) para que el grueso de la flota contenga al resto mientras tus escuadras asaltan una nave.`;
  if (pendingBattle(g)) return 'Ya hay una batalla preparada.';
  return null;
}

// ───────── preparar y lanzar ─────────
let tagN = 0;
export function prepareBattle(kind: BKind, fleetId: string, army: string[], mode: BMode, patrolId?: string): { cfg?: Partial<BattleConfig>; notes?: string[]; error?: string } {
  const g = gstate();
  if (!g) return { error: 'No hay cruzada.' };
  const f = fleetById(g, fleetId);
  if (!f) return { error: 'Esa flota ya no existe.' };
  if (!army.length) return { error: 'Elige al menos una unidad.' };
  if (army.length > maxArmy(f)) return { error: `Tus escuadras solo llevan ${maxArmy(f)} unidades.` };
  const p = patrolId ? fl(g).patrols.find((x) => x.id === patrolId) : undefined;
  const why = kind === 'asalto' ? assaultBlock(g, f) : p ? boardingBlock(g, f, p) : 'Esa patrulla ya no está.';
  if (why) return { error: why };
  const pact = treatyBlock(kind === 'asalto' ? ownerOf(g, f.at) : p!.fac, g);
  if (pact) return { error: pact };
  const force = kind === 'asalto' ? assaultForce(g, f.at) : boardingForce(p!);
  const tag = `gc${g.turn}-${f.id}-${Date.now().toString(36)}${tagN++}`;
  const pend: Pending = {
    tag,
    kind,
    sys: f.at,
    fleet: f.id,
    patrol: p?.id,
    faction: force.faction,
    foes: force.foes,
    map: force.map,
    army,
    mode,
    tier: force.tier,
    formation: force.formation,
    allies: force.allies,
    primary: force.primary,
  };
  ext(g).pending = pend;
  save();
  if (mode === 'instante') return { notes: resolveInstant() };
  return { cfg: cfgOf(g, pend) };
}
function cfgOf(g: GState, pend: Pending): Partial<BattleConfig> {
  const p = pend.patrol ? fl(g).patrols.find((x) => x.id === pend.patrol) : undefined;
  const orders =
    pend.kind === 'asalto'
      ? `Asalto planetario a ${galaxy(g).byId[pend.sys].name}: aniquilad la guarnición o dominad los objetivos. Si ganamos, el sistema es nuestro.`
      : `Abordaje a ${p ? PATROL_NAME[p.fac].toLowerCase() : 'la nave'}: tomad el puente. Si ganamos, la nave es nuestra.`;
  const cfg: Partial<BattleConfig> = { scenario: FAC_SCENARIO[pend.faction], map: pend.map as BattleConfig['map'], army: pend.army, foes: pend.foes, crusade: pend.tag, orders };
  // armas nuevas del árbol tecnológico equipadas en el Arsenal: cada unidad tuya las lleva al tablero
  // y si la dirige Circe (película o 2 contra 2), su moral también lucha
  const mk = pend.mode === 'pelicula' || pend.mode === 'duo' ? moraleKey(g) : null;
  const tk = [...tacticalKeys(g), ...(mk ? [mk] : [])];
  if (tk.length) cfg.vets = Object.fromEntries((pend.army ?? []).map((id) => [id, tk]));
  if (pend.allies) cfg.allies = pend.allies;
  if (pend.primary) cfg.mission = { ...DEFAULT_MISSION, primary: pend.primary };
  if (pend.mode === 'pelicula') cfg.film = true;
  if (pend.mode === 'duo') cfg.duo = pend.army.filter((_, i) => i % 2 === 1);
  return cfg;
}
/** Volver a la batalla preparada (si se dejó a medias sin terminar). */
export function pendingCfg(): Partial<BattleConfig> | null {
  const g = gstate();
  const pend = g && pendingBattle(g);
  return g && pend ? cfgOf(g, pend) : null;
}
export function cancelBattle() {
  const g = gstate();
  if (!g || !pendingBattle(g)) return;
  ext(g).pending = undefined;
  save();
}

// ───────── resultado ─────────
function apply(g: GState, pend: Pending, won: boolean, draw: boolean): string[] {
  const gal = galaxy(g);
  const notes: string[] = [];
  const f = fleetById(g, pend.fleet);
  const where = gal.byId[pend.sys].name;
  // si la dirigió Circe, el resultado le pesa en la moral
  if (pend.mode !== 'jugar' && !draw) {
    const m = circeMood(g);
    m.moral = Math.max(0, Math.min(100, m.moral + (won ? 6 : -8)));
    notes.push(won ? `🜏 Circe vuelve crecida: moral ${moraleLabel(m.moral)} (${m.moral}).` : `🜏 Circe encaja la derrota: moral ${moraleLabel(m.moral)} (${m.moral}). Háblale.`);
  }
  if (pend.kind === 'asalto') {
    if (won) {
      const wasCapital = gal.byId[pend.sys].capital;
      const before = ownerOf(g, pend.sys);
      g.owner[pend.sys] = 'anarquia';
      g.garrison[pend.sys] = 0;
      refreshFog(g);
      if (before !== 'libre') g.threat += wasCapital ? 15 : 5;
      notes.push(`⚑ ¡${where} es libre! La bandera negra ondea sobre la guarnición caída.`);
      if (wasCapital) notes.push(`👑 Has tomado una capital: toda la galaxia lo sabe. La Amenaza se dispara.`);
      log(g, 'sistema', `⚑ Asalto victorioso: ${where} pasa a The Anarchist Wind.`);
    } else {
      if (f) f.troops = Math.floor(f.troops / 2);
      if (!draw) g.garrison[pend.sys] = Math.max(1, garrisonOf(g, pend.sys) - 1);
      notes.push(draw ? `⚖ El asalto a ${where} se estanca: la guarnición aguanta, debilitada.` : `💀 El asalto a ${where} fracasa. Pierdes la mitad de las escuadras.`);
      log(g, 'sistema', `💀 Asalto fallido a ${where}.`);
    }
  } else {
    const p = fl(g).patrols.find((x) => x.id === pend.patrol);
    if (won && p) {
      fl(g).patrols = fl(g).patrols.filter((x) => x !== p);
      const prize = prizeOf(p);
      if (f) f.ships[prize] = (f.ships[prize] ?? 0) + 1;
      notes.push(`🪝 ¡Abordaje victorioso! ${PATROL_NAME[p.fac]} es vuestra: ${una(prize)} ${SHIPS[prize].name.toLowerCase()} se une a la flota${f ? ` ${f.name}` : ''}.`);
      log(g, 'flota', `🪝 Capturad${una(prize) === 'un' ? 'o' : 'a'} ${una(prize)} ${SHIPS[prize].name.toLowerCase()} en ${where}.`);
      if (p.fac !== 'piratas') g.threat += 3;
    } else {
      if (f) f.troops = Math.max(0, f.troops - Math.max(1, Math.ceil(f.troops / 2)));
      notes.push(`💀 El abordaje fracasa: tus escuadras no vuelven.`);
    }
  }
  if (f) f.troops = Math.min(f.troops, troopCap(f));
  ext(g).pending = undefined;
  save();
  return notes;
}

/** Al instante: se resuelve con las fuerzas de cada bando, sin tablero. Bajas en tu legión según el resultado. */
export function resolveInstant(): string[] {
  const g = gstate();
  const pend = g && pendingBattle(g);
  if (!g || !pend) return [];
  const L = legion();
  const ours = pend.army.reduce((a, id) => a + (L[id]?.fallen ? 100 : 150 + 40 * rankOf(L[id]?.xp ?? 0)), 0);
  const theirs = foesPoints(pend.faction, pend.foes) + (pend.allies ? foesPoints('Astra Militarum', pend.allies.foes) : 0);
  let h = 0;
  for (const ch of pend.tag) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const roll = (h % 1000) / 1000;
  const p = Math.min(0.95, ours / (ours + theirs * 0.9) + groundBonus() + barracksBonus(g) + khorneBonus(g, pend.sys) + moraleBonus(g));
  const won = roll < p;
  const notes = [
    `🎲 Resolución al instante: ${Math.round(p * 100)} % de probabilidad${moraleBonus(g) ? ` (moral de Circe ${moraleBonus(g) > 0 ? '+' : ''}${Math.round(moraleBonus(g) * 100)} %)` : ''}.`,
  ];
  // bajas: más si pierdes
  const dead = pend.army.filter((id, i) => ((h >> (i + 3)) & 7) < (won ? 1 : 3));
  for (const id of dead) {
    const v = L[id];
    if (!v || v.fallen) continue;
    v.fallen = true;
    v.deaths += 1;
    v.gear = [];
    notes.push(`☠ ${unitName(id)} cae en combate.`);
  }
  for (const id of pend.army) if (L[id] && !dead.includes(id)) ((L[id].xp += won ? 3 : 1), (L[id].battles += 1));
  saveTemple(true);
  return [...notes, ...apply(g, pend, won, false)];
}

/** Aplica el resultado de una batalla jugada en el tablero; devuelve las notas para el jugador. */
export function resolveBattle(gm: Game): string[] {
  const g = gstate();
  const pend = g && pendingBattle(g);
  if (!g || !pend || gm.cfg.crusade !== pend.tag) return [];
  return apply(g, pend, gm.over?.winner === 'P', !gm.over?.winner);
}

/** Texto de presentación de la batalla de la Cruzada (null: no es de la Cruzada o no hay misión). */
export function briefing(map: string): string | null {
  const g = gstate();
  const pend = g && pendingBattle(g);
  if (!g || !pend) return null;
  const where = galaxy(g).byId[pend.sys].name;
  const p = pend.patrol ? fl(g).patrols.find((x) => x.id === pend.patrol) : undefined;
  const intro =
    pend.kind === 'asalto'
      ? `Turno ${g.turn} de la Gran Cruzada. Asalto planetario a ${where} contra ${FAC_LABEL[pend.faction] ?? pend.faction}${pend.allies ? ' y la Guardia Imperial' : ''}${pend.tier ? ` (${TIER_INFO[pend.tier].name.toLowerCase()}${pend.formation ? `, formación ${FORMATION_INFO[pend.formation].name.toLowerCase()}` : ''})` : ''}. Si cae, será un mundo libre.`
      : `Turno ${g.turn} de la Gran Cruzada. Las cápsulas de abordaje se clavan en ${p ? PATROL_NAME[p.fac].toLowerCase() : 'la nave enemiga'} en ${where}. Tomad el puente y la nave será vuestra.`;
  return `${intro}${isCrusadeMap(map) ? ` ${CRUSADE_MAPS[map].blurb}` : ''}`;
}

export const battleTitle = (k: BKind) => (k === 'asalto' ? '⚔ Asalto planetario' : '🪝 Abordaje');
export { shipCount };
