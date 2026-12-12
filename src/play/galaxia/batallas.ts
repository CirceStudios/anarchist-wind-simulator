// ⚔ BATALLAS TERRESTRES DE LA GRAN CRUZADA (fase E). Dos tipos:
//  · Asalto planetario: una flota con escuadras en un sistema con guarnición (y, si tiene defensas orbitales, con la
//    órbita dominada) desembarca. Si ganas, el sistema es tuyo.
//  · Abordaje: una flota con escuadras en el mismo sistema que una patrulla la aborda. Si ganas, capturas una nave.
// La batalla se juega en el tablero con el modo que elijas (tú, 2 contra 2 con Circe, película o al instante) y su
// resultado vuelve a la galaxia (BattleConfig.crusade lleva la etiqueta de la batalla pendiente).
import { capturaTrasVictoria } from './coliseo';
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
import { legion, rankOf, RANKS, recordVeterans, reviveCost, UNIT_IDS, unitName, vetOf } from '../veteranos';
import { legionById } from './guerra';
import { unlocked } from './tecnologia';
import { temple } from '../templo';
import { clearCurrent } from '../session';
import { galaxy, garrisonOf, gstate, log, ownerOf, refreshFog, save, type GState } from './estado';
import type { Fac } from './gen';
import { armada, botinOf, fl, fleetById, resumeNaval, piratesAllied, pirateBoardNeed, orbitHeld, PATROL_NAME, SHIPS, shipCount, troopCap, una, type Fleet, type Patrol, type ShipCls } from './flotas';
import { L } from '../../i18n';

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
  botin?: string; // abordaje de una nave tomada en una batalla naval (fl.botin)
  naval?: { rec: string; salto: boolean }; // asalto en plena batalla naval (la batalla espera el resultado)
  defense?: { owner: Fac; garrison: number };
  target?: { faction: Patrol['fac']; strength: number };
}
/** Escala de una batalla terrestre según el objetivo (fase H). */
export type Tier = 'escaramuza' | 'guarnicion' | 'fortaleza' | 'capital';
export const TIER_INFO: Record<Tier, { name: string; text: string; primary: PrimKey }> = {
  escaramuza: {
    get name() { return L('Escaramuza', 'Skirmish'); },
    get text() { return L('Una guarnición pequeña: rápido y sucio.', 'A small garrison: quick and dirty.'); },
    primary: 'purge',
  },
  guarnicion: {
    get name() { return L('Guarnición', 'Garrison'); },
    get text() { return L('Un sistema defendido: hay que tomar y aguantar.', 'A defended system: take and hold.'); },
    primary: 'takehold',
  },
  fortaleza: {
    get name() { return L('Fortaleza', 'Fortress'); },
    get text() { return L('Murallas, bastiones y lo mejor de su ejército.', 'Walls, bastions, and the finest of their army.'); },
    primary: 'scorched',
  },
  capital: {
    get name() { return L('Capital', 'Capital'); },
    get text() { return L('El corazón de su poder: dos ejércitos y el objetivo clave.', 'The heart of their power: two armies and the linchpin objective.'); },
    primary: 'linchpin',
  },
};
/** Cómo forma el enemigo: qué unidades saca de su lista. */
export type Formation = 'linea' | 'horda' | 'elite' | 'blindada' | 'cazadores';
export const FORMATION_INFO: Record<Formation, { name: string; text: string }> = {
  linea: { get name() { return L('Línea de batalla', 'Battleline'); }, get text() { return L('Equilibrada: tropas de línea y apoyo.', 'Balanced: battleline troops and support.'); } },
  horda: { get name() { return L('Horda', 'Horde'); }, get text() { return L('Muchas unidades baratas: te ahogan por número.', 'Swarms of cheap units: they drown you in numbers.'); } },
  elite: { get name() { return L('Élite', 'Elite'); }, get text() { return L('Pocas unidades, las más caras y duras.', 'Few units, the costliest and toughest.'); } },
  blindada: { get name() { return L('Puño blindado', 'Armored Fist'); }, get text() { return L('Vehículos y monstruos por delante.', 'Vehicles and monsters leading the charge.'); } },
  cazadores: { get name() { return L('Cazadores', 'Hunters'); }, get text() { return L('Unidades rápidas, que vuelan o caen del cielo.', 'Fast units that fly or drop from the sky.'); } },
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
  'Space Marines': 'Space Marines',
  Orks: 'Orks',
  'Astra Militarum': 'Astra Militarum',
  get "T'au Empire"() { return L("Imperio T'au", "T'au Empire"); },
  get 'Piratas del Vacío'() { return L('Piratas del Vacío', 'Void Pirates'); },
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

export function assaultBlock(g: GState, f: Fleet, checking?: Pending): string | null {
  if (f.prog) return L('La flota está en ruta.', 'Fleet is in transit.');
  const own = ownerOf(g, f.at);
  if (own === 'anarquia') return L('El sistema ya es tuyo.', 'This system is already yours.');
  if (garrisonOf(g, f.at) <= 0) return own === 'libre' ? L('No hay a quién asaltar: colonízalo.', 'No one to assault: colonize it.') : L('Sin guarnición.', 'No garrison.');
  if (!f.troops) return L('Necesitas escuadras a bordo (embárcalas en Roca Negra).', 'You need squads aboard (embark them on Black Rock).');
  if (!orbitHeld(g, f.at))
    return L(
      'Las defensas orbitales impiden el desembarco: vence primero su batalla naval (quédate en el sistema al acabar el turno).',
      'Orbital defenses block landing: win the naval battle first (stay in the system at turn end).',
    );
  if (pendingBattle(g) && pendingBattle(g) !== checking) return L('Ya hay una batalla preparada.', 'A battle is already prepared.');
  return null;
}
export function boardingBlock(g: GState, f: Fleet, p: Patrol, checking?: Pending): string | null {
  if (f.prog || p.at !== f.at) return L('Tienen que estar en el mismo sistema.', 'They must be in the same system.');
  if (!f.troops) return L('Necesitas escuadras a bordo.', 'You need squads aboard.');
  if ((p.fac === 'piratas' || p.fac === 'libre') && piratesAllied(g)) return L('Estos piratas navegan para ti: no se abordan.', 'These pirates sail for you: cannot board.');
  const need = p.fac === 'piratas' || p.fac === 'libre' ? pirateBoardNeed(f, p.str) : Math.ceil(boardEdge(f) * p.str);
  if (armada(f) < need)
    return L(
      `Sin superioridad no hay abordaje: necesitas al menos ${need} de Armada (tienes ${armada(f)}) para que el grueso de la flota contenga al resto mientras tus escuadras asaltan una nave.`,
      `No boarding without superiority: you need at least ${need} Firepower (you have ${armada(f)}) so the main fleet holds off the rest while your squads storm one ship.`,
    );
  if (pendingBattle(g) && pendingBattle(g) !== checking) return L('Ya hay una batalla preparada.', 'A battle is already prepared.');
  return null;
}

/** El abordaje de una nave del botín se libra como el de una patrulla de su misma fuerza. */
export const BOTIN = 'botin:';
/** Asalto en plena batalla naval: «naval:<registro>» (con «!» al final: si se gana, la nave salta al hiperespacio). */
export const NAVAL = 'naval:';
export const navalOf = (g: GState, id: string | undefined) => (id?.startsWith(NAVAL) ? fl(g).naval?.find((r) => r.id === id.slice(NAVAL.length).replace(/!$/, '') && r.pausa) : undefined);
export function patrolFor(g: GState, id: string | undefined, at: string): Patrol | undefined {
  if (!id) return undefined;
  if (id.startsWith(NAVAL)) {
    const r = navalOf(g, id);
    return r?.pausa ? ({ id, fac: r.theirs.fac === 'defensa' ? 'imperio' : r.theirs.fac, at, str: Math.max(1, Math.round(r.pausa.str * 1.5 * (0.5 + r.pausa.hp / 2))) } as Patrol) : undefined;
  }
  if (id.startsWith(BOTIN)) {
    const c = botinOf(g).find((x) => x.id === id.slice(BOTIN.length) && x.estado === 'abordada');
    return c ? { id, fac: c.fac === 'defensa' ? 'imperio' : c.fac, at, str: Math.max(1, Math.round(c.str * 1.5)) } as Patrol : undefined;
  }
  return fl(g).patrols.find((x) => x.id === id);
}

/** Circe libra sola los abordajes pendientes del botín (si se lo has encargado): al instante, con las unidades de la
 *  flota, y el resultado le pesa en la moral como cualquier batalla que dirige. */
export function circeBoardings(armyOf: (f: Fleet) => string[]): string[] {
  const g = gstate();
  if (!g || !fl(g).circeAborda) return [];
  const out: string[] = [];
  // asaltos en plena batalla naval: Circe los libra uno tras otro (cada uno puede traer el siguiente)
  for (let guard = 0; guard < 12; guard++) {
    const r = (fl(g).naval ?? []).find((x) => x.pausa && x.ours.fid && fleetById(g, x.ours.fid));
    if (!r || pendingBattle(g)) break;
    const f = fleetById(g, r.ours.fid!)!;
    const army = armyOf(f).slice(0, maxArmy(f));
    if (!army.length) break;
    out.push(L(`🜏 Circe dirige el asalto a ${r.pausa!.name} en plena batalla de ${r.where}:`, `🜏 Circe leads the assault on the ${r.pausa!.name} mid-battle at ${r.where}:`));
    const res = prepareBattle('abordaje', f.id, army, 'instante', NAVAL + r.id + (r.pausa!.hp < 0.2 ? '!' : ''));
    out.push(...(res.notes ?? (res.error ? [res.error] : [])));
    if (res.error) break;
  }
  for (const c of botinOf(g).filter((x) => x.estado === 'abordada' && x.mobile)) {
    if (pendingBattle(g)) break;
    const f = fleetById(g, c.fid);
    if (!f) continue;
    const army = armyOf(f).slice(0, maxArmy(f));
    if (!army.length) continue;
    out.push(L(`🜏 Circe dirige el abordaje de ${c.name}:`, `🜏 Circe leads the boarding of ${c.name}:`));
    const r = prepareBattle('abordaje', f.id, army, 'instante', BOTIN + c.id);
    out.push(...(r.notes ?? (r.error ? [r.error] : [])));
  }
  return out;
}

// ───────── preparar y lanzar ─────────
let tagN = 0;
export function prepareBattle(kind: BKind, fleetId: string, army: string[], mode: BMode, patrolId?: string): { cfg?: Partial<BattleConfig>; notes?: string[]; error?: string } {
  const g = gstate();
  if (!g) return { error: L('No hay cruzada.', 'No active crusade.') };
  const f = fleetById(g, fleetId);
  if (!f) return { error: L('Esa flota ya no existe.', 'That fleet no longer exists.') };
  if (!army.length) return { error: L('Elige al menos una unidad.', 'Choose at least one unit.') };
  if (army.length > maxArmy(f)) return { error: L(`Tus escuadras solo llevan ${maxArmy(f)} unidades.`, `Your squads can only carry ${maxArmy(f)} units.`) };
  const p = patrolFor(g, patrolId, f.at);
  const isBotin = !!patrolId?.startsWith(BOTIN) || !!patrolId?.startsWith(NAVAL);
  const nav = navalOf(g, patrolId);
  const why =
    kind === 'asalto'
      ? assaultBlock(g, f)
      : !p
        ? L('Esa nave ya no está.', 'That ship is gone.')
        : isBotin
          ? pendingBattle(g)
            ? L('Ya hay una batalla preparada.', 'A battle is already prepared.')
            : f.prog || !f.troops || (nav ? nav.ours.fid !== f.id : !botinOf(g).some((c) => BOTIN + c.id === patrolId && c.fid === f.id))
              ? L('Esa flota no puede abordar esa nave.', 'This fleet cannot board that ship.')
              : null
          : boardingBlock(g, f, p);
  if (why) return { error: why };
  const pact = isBotin ? null : treatyBlock(kind === 'asalto' ? ownerOf(g, f.at) : p!.fac, g);
  if (pact) return { error: pact };
  const force = kind === 'asalto' ? assaultForce(g, f.at) : boardingForce(p!);
  const tag = `gc${g.turn}-${f.id}-${Date.now().toString(36)}${tagN++}`;
  const pend: Pending = {
    tag,
    kind,
    sys: f.at,
    fleet: f.id,
    patrol: isBotin ? undefined : p?.id,
    ...(patrolId?.startsWith(BOTIN) ? { botin: patrolId.slice(BOTIN.length) } : {}),
    ...(nav ? { naval: { rec: nav.id, salto: patrolId!.endsWith('!') } } : {}),
    faction: force.faction,
    foes: force.foes,
    map: force.map,
    army: [...army],
    mode,
    tier: force.tier,
    formation: force.formation,
    allies: force.allies,
    primary: force.primary,
    defense: kind === 'asalto' ? { owner: ownerOf(g, f.at), garrison: garrisonOf(g, f.at) } : undefined,
    target: p ? { faction: p.fac, strength: p.str } : undefined,
  };
  ext(g).pending = pend;
  if (mode === 'instante') return { notes: resolveInstant() };
  save();
  return { cfg: cfgOf(g, pend) };
}
function cfgOf(g: GState, pend: Pending): Partial<BattleConfig> {
  const p = pend.patrol ? fl(g).patrols.find((x) => x.id === pend.patrol) : undefined;
  const cap = pend.botin ? botinOf(g).find((x) => x.id === pend.botin) : pend.naval ? { name: fl(g).naval?.find((r) => r.id === pend.naval!.rec)?.pausa?.name ?? '?' } : undefined;
  const orders = pend.naval
    ? L(
        `Asalto a ${cap!.name} en plena batalla naval: tus lanchas se han clavado en su casco y ya hay escuadras de sobra dentro. Ahí fuera la batalla espera: tomad el puente${pend.naval.salto ? ' y saltad al hiperespacio con ella' : ' y la nave luchará de nuestro lado'}.`,
        `Assault on the ${cap!.name} mid-battle: your craft are lodged in its hull and there are squads enough inside. Out there the battle waits: seize the bridge${pend.naval.salto ? ' and jump to warp with her' : ' and the ship will fight on our side'}.`,
      )
    : cap
    ? L(
        `Abordaje de ${cap.name}: las lanchas ya están clavadas en su casco y su tripulación resiste. Limpiad los pasillos y tomad el puente: si ganamos, la nave es nuestra.`,
        `Boarding the ${cap.name}: our craft are already lodged in its hull and its crew is holding out. Clear the corridors and seize the bridge: if we win, the ship is ours.`,
      )
    : pend.kind === 'asalto'
      ? L(
          ownerOf(g, pend.sys) === 'libre'
            ? `Asalto al nido pirata de ${galaxy(g).byId[pend.sys].name}: aniquilad la guarnición o dominad los objetivos. Si ganamos, el sistema queda limpio para levantar un puesto o una colonia.`
            : `Asalto planetario a ${galaxy(g).byId[pend.sys].name}: aniquilad la guarnición o dominad los objetivos. Si ganamos, el sistema es nuestro.`,
          ownerOf(g, pend.sys) === 'libre'
            ? `Assault on the pirate nest at ${galaxy(g).byId[pend.sys].name}: wipe out the garrison or hold the objectives. If we win, the system is clear to raise an outpost or a colony.`
            : `Planetary assault on ${galaxy(g).byId[pend.sys].name}: wipe out the garrison or hold the objectives. If we win, the system is ours.`,
        )
      : L(
          `Abordaje a ${p ? PATROL_NAME[p.fac].toLowerCase() : 'la nave'}: tomad el puente. Si ganamos, la nave es nuestra.`,
          `Boarding ${p ? PATROL_NAME[p.fac].toLowerCase() : 'the ship'}: seize the bridge. If we win, the ship is ours.`,
        );
  const cfg: Partial<BattleConfig> = { scenario: FAC_SCENARIO[pend.faction], map: pend.map as BattleConfig['map'], army: pend.army, foes: pend.foes, crusade: pend.tag, crusadeSlot: temple().slot ?? 'principal', orders };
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
  return g && pend && !pendingBattleError(g, pend) ? cfgOf(g, pend) : null;
}
export function cancelBattle() {
  const g = gstate();
  const pend = g && pendingBattle(g);
  if (!g || !pend) return;
  ext(g).pending = undefined;
  save();
  clearCurrent({ crusade: pend.tag, crusadeSlot: temple().slot ?? 'principal' });
}

export function pendingBattleError(g: GState, pend: Pending): string | null {
  const f = fleetById(g, pend.fleet);
  if (!f || f.at !== pend.sys || f.prog || !f.troops) return L('La fuerza que inició la batalla ya no puede librarla.', 'The force that started the battle can no longer fight it.');
  const changed = L('El objetivo ya no coincide con la batalla preparada.', 'The target no longer matches the prepared battle.');
  if (pend.kind === 'asalto') {
    const owner = ownerOf(g, pend.sys);
    if (pend.defense ? pend.defense.owner !== owner || pend.defense.garrison !== garrisonOf(g, pend.sys) : assaultForce(g, pend.sys).faction !== pend.faction) return changed;
    return assaultBlock(g, f, pend) ?? treatyBlock(owner, g);
  }
  if (pend.naval) {
    const nav = fl(g).naval?.find((r) => r.id === pend.naval?.rec);
    if (!nav?.pausa || nav.ours.fid !== f.id) return changed;
    const p = patrolFor(g, NAVAL + nav.id, f.at);
    return pend.target && (!p || pend.target.faction !== p.fac || pend.target.strength !== p.str) ? changed : null;
  }
  if (pend.botin) return botinOf(g).some((c) => c.id === pend.botin && c.fid === f.id && c.estado === 'abordada') ? null : changed;
  const p = patrolFor(g, pend.patrol, f.at);
  if (!p || (pend.target ? pend.target.faction !== p.fac || pend.target.strength !== p.str : boardingForce(p).faction !== pend.faction)) return changed;
  return boardingBlock(g, f, p, pend) ?? treatyBlock(p.fac, g);
}

export function declineNavalBoarding(id: string): string[] {
  const g = gstate();
  if (!g || pendingBattle(g) || !navalOf(g, NAVAL + id)) return [];
  const notes = resumeNaval(g, id, 'retirada');
  save();
  return [L('Has continuado el combate naval sin asaltar ese puente.', 'You continued the naval battle without storming that bridge.'), ...notes];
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
    notes.push(
      won
        ? L(`🜏 Circe vuelve crecida: moral ${moraleLabel(m.moral)} (${m.moral}).`, `🜏 Circe returns emboldened: morale ${moraleLabel(m.moral)} (${m.moral}).`)
        : L(`🜏 Circe encaja la derrota: moral ${moraleLabel(m.moral)} (${m.moral}). Háblale.`, `🜏 Circe takes the defeat hard: morale ${moraleLabel(m.moral)} (${m.moral}). Talk to her.`),
    );
  }
  if (pend.kind === 'asalto') {
    if (won) {
      const wasCapital = gal.byId[pend.sys].capital;
      const before = ownerOf(g, pend.sys);
      g.garrison[pend.sys] = 0;
      if (before === 'libre') {
        // un nido pirata limpio no es un sector: queda libre para un puesto de avanzada o una colonia
        if (!g.explored.includes(pend.sys)) g.explored.push(pend.sys);
        refreshFog(g);
        notes.push(L(`☠ ¡El nido pirata de ${where} ha caído! El sistema queda limpio: levanta un puesto de avanzada o colonízalo para hacerlo tuyo.`, `☠ The pirate nest at ${where} has fallen! The system is clear: raise an outpost or colonize it to make it yours.`));
        log(g, 'sistema', L(`☠ Nido pirata de ${where} limpiado.`, `☠ Pirate nest at ${where} cleared.`));
      } else {
        g.owner[pend.sys] = 'anarquia';
        refreshFog(g);
        g.threat += wasCapital ? 15 : 5;
        notes.push(L(`⚑ ¡${where} es libre! La bandera negra ondea sobre la guarnición caída.`, `⚑ ${where} is free! The black banner flies over the fallen garrison.`));
        if (wasCapital) notes.push(L('👑 Has tomado una capital: toda la galaxia lo sabe. La Amenaza se dispara.', '👑 You have taken a capital: the entire galaxy knows. Threat spikes.'));
        log(g, 'sistema', L(`⚑ Asalto victorioso: ${where} pasa a The Anarchist Wind.`, `⚑ Victorious assault: ${where} falls to The Anarchist Wind.`));
        const cap = capturaTrasVictoria(g, before, where, true); // ⛓ el gobernador imperial, encadenado para el Coliseo
        if (cap) notes.push(cap);
      }
    } else {
      if (f) f.troops = Math.floor(f.troops / 2);
      if (!draw) g.garrison[pend.sys] = Math.max(1, garrisonOf(g, pend.sys) - 1);
      notes.push(
        draw
          ? L(`⚖ El asalto a ${where} se estanca: la guarnición aguanta, debilitada.`, `⚖ The assault on ${where} stalls: the garrison holds, weakened.`)
          : L(`💀 El asalto a ${where} fracasa. Pierdes la mitad de las escuadras.`, `💀 The assault on ${where} fails. You lose half your squads.`),
      );
      log(g, 'sistema', L(`💀 Asalto fallido a ${where}.`, `💀 Failed assault on ${where}.`));
    }
  } else if (pend.naval) {
    // el asalto en plena batalla naval: su resultado vuelve a la batalla, que sigue donde se quedó
    const r = fl(g).naval?.find((x) => x.id === pend.naval!.rec);
    const nm = r?.pausa?.name ?? '?';
    notes.push(
      won
        ? pend.naval.salto
          ? L(`🪝 ¡Puente tomado! ${nm} salta al hiperespacio con tus escuadras: no volverán, pero el enemigo la pierde.`, `🪝 Bridge taken! The ${nm} jumps to warp with your squads: they won't return, but the enemy loses her.`)
          : L(`🪝 ¡Puente tomado! ${nm} vuelve sus cañones contra los suyos.`, `🪝 Bridge taken! The ${nm} turns her guns on her own.`)
        : L(`💀 El asalto a ${nm} fracasa: la tripulación aguanta y tus escuadras caen dentro.`, `💀 The assault on the ${nm} fails: the crew holds and your squads fall inside.`),
    );
    ext(g).pending = undefined;
    fl(g).navalReplay = pend.naval.rec;
    notes.push(...resumeNaval(g, pend.naval.rec, won ? (pend.naval.salto ? 'salto' : 'P') : 'E'));
  } else if (pend.botin) {
    const cap = botinOf(g).find((x) => x.id === pend.botin);
    if (cap && won) {
      cap.estado = 'tomada';
      notes.push(
        L(
          `🪝 ¡Abordaje ganado! El puente de ${cap.name} es vuestro.${cap.mobile ? ' Decide en el botín de la flota: quedártela o desguazarla.' : ' Es una plataforma fija: solo queda desguazarla.'}`,
          `🪝 Boarding won! The bridge of the ${cap.name} is yours.${cap.mobile ? ' Decide in the fleet’s spoils: keep it or scrap it.' : ' It is a fixed platform: it can only be scrapped.'}`,
        ),
      );
      log(g, 'flota', L(`🪝 Tomado el puente de ${cap.name} en ${where}.`, `🪝 Seized the bridge of the ${cap.name} at ${where}.`));
    } else if (cap) {
      fl(g).botin = botinOf(g).filter((x) => x !== cap);
      if (f && !draw) f.troops = Math.max(0, f.troops - Math.max(1, Math.ceil(f.troops / 2)));
      notes.push(
        draw
          ? L(`⚖ El abordaje de ${cap.name} se estanca: la tripulación sella las compuertas y escapa al vacío.`, `⚖ The boarding of the ${cap.name} stalls: the crew seals the hatches and escapes into the void.`)
          : L(`💀 La tripulación de ${cap.name} rechaza el abordaje y huye con su nave.`, `💀 The crew of the ${cap.name} repels the boarding and escapes with their ship.`),
      );
    }
  } else {
    const p = fl(g).patrols.find((x) => x.id === pend.patrol);
    if (won && p) {
      fl(g).patrols = fl(g).patrols.filter((x) => x !== p);
      const prize = prizeOf(p);
      if (f) f.ships[prize] = (f.ships[prize] ?? 0) + 1;
      notes.push(
        L(
          `🪝 ¡Abordaje victorioso! ${PATROL_NAME[p.fac]} es vuestra: ${una(prize)} ${SHIPS[prize].name.toLowerCase()} se une a la flota${f ? ` ${f.name}` : ''}.`,
          `🪝 Victorious boarding! ${PATROL_NAME[p.fac]} is yours: a ${SHIPS[prize].name.toLowerCase()} joins the fleet${f ? ` ${f.name}` : ''}.`,
        ),
      );
      log(
        g,
        'flota',
        L(
          `🪝 Capturad${una(prize) === 'un' ? 'o' : 'a'} ${una(prize)} ${SHIPS[prize].name.toLowerCase()} en ${where}.`,
          `🪝 Captured a ${SHIPS[prize].name.toLowerCase()} at ${where}.`,
        ),
      );
      if (p.fac !== 'piratas') g.threat += 3;
    } else {
      if (f) f.troops = Math.max(0, f.troops - Math.max(1, Math.ceil(f.troops / 2)));
      notes.push(L('💀 El abordaje fracasa: tus escuadras no vuelven.', '💀 Boarding fails: your squads do not return.'));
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
  if (!g || !pend || pend.mode !== 'instante') return [];
  const error = pendingBattleError(g, pend);
  if (error) {
    cancelBattle();
    return [error];
  }
  const L_ = legion();
  for (const id of pend.army) vetOf(id);
  const ours = pend.army.reduce((a, id) => a + (L_[id]?.fallen ? 100 : 150 + 40 * rankOf(L_[id]?.xp ?? 0)), 0);
  const theirs = foesPoints(pend.faction, pend.foes) + (pend.allies ? foesPoints('Astra Militarum', pend.allies.foes) : 0);
  let h = 0;
  for (const ch of pend.tag) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const roll = (h % 1000) / 1000;
  const p = Math.min(0.95, ours / (ours + theirs * 0.9) + groundBonus() + barracksBonus(g) + khorneBonus(g, pend.sys) + moraleBonus(g));
  const won = roll < p;
  const notes = [
    L(
      `🎲 Resolución al instante: ${Math.round(p * 100)} % de probabilidad${moraleBonus(g) ? ` (moral de Circe ${moraleBonus(g) > 0 ? '+' : ''}${Math.round(moraleBonus(g) * 100)} %)` : ''}.`,
      `🎲 Instant resolution: ${Math.round(p * 100)}% odds${moraleBonus(g) ? ` (Circe’s morale ${moraleBonus(g) > 0 ? '+' : ''}${Math.round(moraleBonus(g) * 100)}%)` : ''}.`,
    ),
  ];
  // bajas: más si pierdes
  const dead = pend.army.filter((id, i) => ((h >> (i + 3)) & 7) < (won ? 1 : 3));
  for (const id of dead) {
    const v = L_[id];
    if (!v || v.fallen) continue;
    v.fallen = true;
    v.deaths += 1;
    v.gear = [];
    notes.push(L(`☠ ${unitName(id)} cae en combate (${RANKS[rankOf(v.xp)]}). Resucitarla costará ${reviveCost(v)} de disformidad.`, `☠ ${unitName(id)} falls in battle (${RANKS[rankOf(v.xp)]}). Reviving will cost ${reviveCost(v)} Warp.`));
  }
  const mult = eliteMult(g, pend);
  for (const id of pend.army) {
    const v = L_[id];
    if (!v || dead.includes(id)) continue;
    const before = rankOf(v.xp);
    const gain = (won ? 3 : 1) * mult;
    v.xp += gain;
    v.battles += 1;
    const after = rankOf(v.xp);
    notes.push(L(`${unitName(id)}: +${gain} de experiencia${after > before ? ` ⬆ asciende a ${RANKS[after]}` : ''}`, `${unitName(id)}: +${gain} XP${after > before ? ` ⬆ promoted to ${RANKS[after]}` : ''}`));
  }
  return [...notes, ...apply(g, pend, won, false)];
}

/** Aplica el resultado de una batalla jugada en el tablero; devuelve las notas para el jugador. */
/** 🎖 ×2 de experiencia si la flota de la batalla lleva la legión de élite (Legión de Hierro). */
function eliteMult(g: GState, pend: Pending): number {
  const f = fleetById(g, pend.fleet);
  return f?.legion && legionById(g, f.legion)?.elite && unlocked(g, 'nuevo:legion_elite') ? 2 : 1;
}
export function resolveBattle(gm: Game, mvp?: string): { veterans: string[]; notes: string[] } | null {
  const g = gstate();
  const pend = g && pendingBattle(g);
  if (!g || !pend || !gm.over || pend.mode === 'instante' || gm.cfg.crusade !== pend.tag ||
      (gm.cfg.crusadeSlot !== undefined && gm.cfg.crusadeSlot !== (temple().slot ?? 'principal')) || pendingBattleError(g, pend)) return null;
  const veterans = recordVeterans(gm, mvp, eliteMult(g, pend));
  return { veterans, notes: apply(g, pend, gm.over.winner === 'P', !gm.over.winner) };
}

/** Texto de presentación de la batalla de la Cruzada (null: no es de la Cruzada o no hay misión). */
export function briefing(map: string): string | null {
  const g = gstate();
  const pend = g && pendingBattle(g);
  if (!g || !pend) return null;
  const where = galaxy(g).byId[pend.sys].name;
  const p = pend.patrol ? fl(g).patrols.find((x) => x.id === pend.patrol) : undefined;
  const cap = pend.botin ? botinOf(g).find((x) => x.id === pend.botin) : pend.naval ? { name: fl(g).naval?.find((r) => r.id === pend.naval!.rec)?.pausa?.name ?? '?' } : undefined;
  const intro = cap
    ? L(
        `Turno ${g.turn} de la Gran Cruzada. En plena batalla naval en ${where}, las lanchas de abordaje han perforado el casco de ${cap.name}. Sus defensores se atrincheran en los pasillos: tomad el puente.`,
        `Turn ${g.turn} of the Great Crusade. In the middle of the naval battle at ${where}, the boarding craft have breached the hull of the ${cap.name}. Its defenders dig in along the corridors: seize the bridge.`,
      )
    : pend.kind === 'asalto'
      ? L(
          `Turno ${g.turn} de la Gran Cruzada. Asalto planetario a ${where} contra ${FAC_LABEL[pend.faction] ?? pend.faction}${pend.allies ? ' y la Guardia Imperial' : ''}${pend.tier ? ` (${TIER_INFO[pend.tier].name.toLowerCase()}${pend.formation ? `, formación ${FORMATION_INFO[pend.formation].name.toLowerCase()}` : ''})` : ''}. Si cae, será un mundo libre.`,
          `Turn ${g.turn} of the Great Crusade. Planetary assault on ${where} against ${FAC_LABEL[pend.faction] ?? pend.faction}${pend.allies ? ' and the Imperial Guard' : ''}${pend.tier ? ` (${TIER_INFO[pend.tier].name.toLowerCase()}${pend.formation ? `, ${FORMATION_INFO[pend.formation].name.toLowerCase()} formation` : ''})` : ''}. If it falls, it becomes a free world.`,
        )
      : L(
          `Turno ${g.turn} de la Gran Cruzada. Las cápsulas de abordaje se clavan en ${p ? PATROL_NAME[p.fac].toLowerCase() : 'la nave enemiga'} en ${where}. Tomad el puente y la nave será vuestra.`,
          `Turn ${g.turn} of the Great Crusade. Boarding pods slam into ${p ? PATROL_NAME[p.fac].toLowerCase() : 'the enemy vessel'} at ${where}. Seize the bridge and the ship is yours.`,
        );
  return `${intro}${isCrusadeMap(map) ? ` ${CRUSADE_MAPS[map].blurb}` : ''}`;
}

export const battleTitle = (k: BKind) => (k === 'asalto' ? L('⚔ Asalto planetario', '⚔ Planetary Assault') : L('🪝 Abordaje', '🪝 Boarding'));
export { shipCount };
