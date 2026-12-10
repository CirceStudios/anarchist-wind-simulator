// 🏰 OBRAS MILITARES, MONUMENTOS Y BOMBAS DE VACÍO (fase H).
//  · Cuartel (por sistema, nv 1–2): escuadras más baratas y más fuerza en las batallas al instante.
//  · Batería orbital (nv 1–3): una plataforma por nivel que lucha en las batallas navales de ese sistema.
//  · Monumento a la disformidad (uno por sistema, a uno de los cuatro dioses): bonus en tu territorio a 2 saltos
//    y favor de su dios en el Templo.
//      Khorne: +10 % en batallas cuyo objetivo esté en su radio · Tzeentch: +2 🔮 por sistema tuyo en su radio
//      Nurgle: +25 % de alimentos y agua en su radio · Slaanesh: +25 % de oro en su radio y +1 de actitud por turno con todos.
//  · Fortaleza móvil (nave nueva, astillero 3) y Bomba de Vacío Caótico: cada fortaleza puede llevar una bomba.
//    Carísima y de final de partida. Al detonarla sobre un sistema enemigo, su guarnición y sus defensas
//    desaparecen y el sistema queda libre y en ruinas. La galaxia entera lo sabe.
import { lockReason } from './tecnologia';
import { L } from '../../i18n';
import { canPay, canPayAt, galaxy, lackAt, payAt, log, ownerOf, pay, save, gstate, bagText, type GRes, type GState } from './estado';
import { ECO, x100 } from './escala';
import { other } from './gen';
import { eco } from './economia';
import { emp } from './empireo';
import { atPeace, dip, LEADER, RIVALS } from './diplomacia';
import { agentNote } from './agentes';
import { saveTemple, temple, type God } from '../templo';

type Bag = Partial<Record<GRes, number>>;
export type Obra = 'cuartel' | 'bateria';
export const OBRAS: Record<Obra, { name: string; sign: string; text: string; cost: Bag; labor: number; max: number }> = {
  cuartel: {
    get name() { return L('Cuartel', 'Barracks'); },
    sign: '⛺',
    get text() { return L('Cada nivel da una plaza más de instrucción en los cuarteles de Roca Negra (escuadras y legiones a la vez), abarata las escuadras un 15 % y suma +4 % en las batallas al instante (máximo, entre todos: −45 % y +12 %).', 'Each level grants an extra training slot in Black Rock barracks (squads and legions alike), cuts squad cost by 15%, and adds +4% in auto-resolved battles (cap: −45% and +12%).'); },
    cost: { ceramita: 20, armas: 10, alimentos: 10 },
    labor: 3,
    max: 2,
  },
  bateria: {
    get name() { return L('Batería orbital', 'Orbital Battery'); },
    sign: '🛡',
    get text() { return L('Una plataforma de batería en órbita por nivel: lucha a tu lado en las batallas navales de este sistema (tu flota defiende junto a ella) y castiga a las flotas que lo asedian.', 'One battery platform in orbit per level: it fights beside you in this system’s naval battles (your fleet defends next to it) and punishes fleets besieging it.'); },
    cost: { ceramita: 25, adamantium: 6, armas: 12, explosivos: 6 },
    labor: 3,
    max: 3,
  },
};
for (const o of Object.values(OBRAS)) ((o.cost = x100(o.cost)), (o.labor *= ECO));
export const MONUMENT: Record<God, { name: string; text: string; color: string }> = {
  khorne: { get name() { return L('Trono de Cráneos', 'Throne of Skulls'); }, get text() { return L('+10 % en las batallas cuyo objetivo esté a 2 saltos', '+10% in battles whose target is within 2 jumps'); }, color: '#dc2626' },
  tzeentch: { get name() { return L('Torre de los Mil Ojos', 'Tower of a Thousand Eyes'); }, get text() { return L('+2 🔮 por cada sistema tuyo a 2 saltos', '+2 🔮 for each of your systems within 2 jumps'); }, color: '#3b82f6' },
  nurgle: { get name() { return L('Jardín Pútrido', 'Putrid Garden'); }, get text() { return L('+25 % de alimentos y agua a 2 saltos', '+25% food and water within 2 jumps'); }, color: '#65a30d' },
  slaanesh: { get name() { return L('Palacio de los Placeres', 'Palace of Pleasures'); }, get text() { return L('+25 % de oro a 2 saltos y +1 de actitud por turno con todos los líderes', '+25% gold within 2 jumps and +1 attitude per turn with all leaders'); }, color: '#d946ef' },
};
export const MONUMENT_COST: Bag = x100({ ceramita: 40, oro: 20, diamantes: 8, materia: 10 });
export const MONUMENT_LABOR = 4 * ECO;
export const BOMB_COST: Bag = x100({ materia: 60, adamantium: 40, diamantes: 30, explosivos: 60 });
export const BOMB_RESEARCH = 540; // conocimiento acumulado (cuarta revelación)… o el turno 150
export const BOMB_TURN = 150;

export interface ObrasState {
  sys: Record<string, { cuartel?: number; bateria?: number; monumento?: God }>;
  bombs: Record<string, number>; // bombas armadas por flota
  ruins: Record<string, number>; // sistemas arrasados (turno)
}
export function obras(g: GState): ObrasState {
  const x = g as GState & { obras?: ObrasState };
  x.obras ??= { sys: {}, bombs: {}, ruins: {} };
  return x.obras;
}
const total = (g: GState, k: Obra) => Object.values(obras(g).sys).reduce((a, o) => a + (o[k] ?? 0), 0);

/** Sistemas a dos saltos (sin saltos disformes). */
export function within2(g: GState, sys: string): Set<string> {
  const gal = galaxy(g);
  const out = new Set([sys]);
  let front = [sys];
  for (let d = 0; d < 2; d++) {
    const next: string[] = [];
    for (const id of front)
      for (const l of gal.adj[id])
        if (l.kind !== 'salto') {
          const o = other(l, id);
          if (!out.has(o)) (out.add(o), next.push(o));
        }
    front = next;
  }
  return out;
}
/** Monumentos que cubren un sistema. */
export function monumentsAt(g: GState, sys: string, god?: God): number {
  let n = 0;
  for (const [id, o] of Object.entries(obras(g).sys)) if (o.monumento && (!god || o.monumento === god) && ownerOf(g, id) === 'anarquia' && within2(g, id).has(sys)) n++;
  return n;
}

// ───────── efectos en otros módulos ─────────
export const troopCostMult = (g: GState | null = gstate()) => (g ? Math.max(0.55, 1 - 0.15 * total(g, 'cuartel')) : 1);
export const barracksBonus = (g: GState | null = gstate()) => (g ? Math.min(0.12, 0.04 * total(g, 'cuartel')) : 0);
export const batteryHp = (g: GState, sys: string) => (ownerOf(g, sys) === 'anarquia' ? 20 * (obras(g).sys[sys]?.bateria ?? 0) : 0);
/** Multiplicador de producción de un recurso en un sistema por monumentos. */
export function sysProdMult(g: GState, sys: string, k: GRes): number {
  if (k === 'alimentos' || k === 'agua') return 1 + 0.25 * Math.min(2, monumentsAt(g, sys, 'nurgle'));
  if (k === 'oro') return 1 + 0.25 * Math.min(2, monumentsAt(g, sys, 'slaanesh'));
  return 1;
}
export const khorneBonus = (g: GState, sys: string) => Math.min(0.2, 0.1 * monumentsAt(g, sys, 'khorne'));
export function tzeentchResearch(g: GState): number {
  let n = 0;
  for (const [id, o] of Object.entries(obras(g).sys)) if (o.monumento === 'tzeentch' && ownerOf(g, id) === 'anarquia') for (const s of within2(g, id)) if (ownerOf(g, s) === 'anarquia') n += 2;
  return n;
}

// ───────── construir ─────────
const levelCost = (b: Bag, lvl: number): Bag => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, Math.ceil((v ?? 0) * (1 + 0.6 * (lvl - 1)))]));
export function obraBlock(g: GState, sys: string, k: Obra): string | null {
  if (ownerOf(g, sys) !== 'anarquia') return L('Solo en tus sistemas.', 'Only in your systems.');
  const lvl = (obras(g).sys[sys]?.[k] ?? 0) + 1;
  if (lvl === 1) {
    const lock = lockReason(g, `obra:${k}`);
    if (lock) return lock;
  }
  if (lvl > OBRAS[k].max) return L('Ya está al máximo.', 'Already at max level.');
  if (eco(g).labor < OBRAS[k].labor) return L(`Necesitas ${OBRAS[k].labor} de mano de obra.`, `Need ${OBRAS[k].labor} labor.`);
  const c = levelCost(OBRAS[k].cost, lvl);
  if (!canPayAt(g, sys, c)) return lackAt(g, sys, c);
  return null;
}
export const obraCost = (g: GState, sys: string, k: Obra) => levelCost(OBRAS[k].cost, (obras(g).sys[sys]?.[k] ?? 0) + 1);
export function buildObra(sys: string, k: Obra): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const why = obraBlock(g, sys, k);
  if (why) return why;
  payAt(g, sys, obraCost(g, sys, k));
  eco(g).labor -= OBRAS[k].labor;
  const o = (obras(g).sys[sys] ??= {});
  o[k] = (o[k] ?? 0) + 1;
  log(g, 'sistema', L(`${OBRAS[k].sign} ${OBRAS[k].name} nv ${o[k]} en ${galaxy(g).byId[sys].name}.`, `${OBRAS[k].sign} ${OBRAS[k].name} lv ${o[k]} at ${galaxy(g).byId[sys].name}.`));
  save();
  return null;
}
export function monumentBlock(g: GState, sys: string): string | null {
  if (ownerOf(g, sys) !== 'anarquia') return L('Solo en tus sistemas.', 'Only in your systems.');
  if (obras(g).sys[sys]?.monumento) return L('Este sistema ya tiene su monumento.', 'This system already has a monument.');
  if (eco(g).labor < MONUMENT_LABOR) return L(`Necesitas ${MONUMENT_LABOR} de mano de obra.`, `Need ${MONUMENT_LABOR} labor.`);
  if (!canPay(g, MONUMENT_COST)) return L(`Necesitas ${bagText(MONUMENT_COST)}.`, `Need ${bagText(MONUMENT_COST)}.`);
  return null;
}
export function buildMonument(sys: string, god: God): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const why = monumentBlock(g, sys);
  if (why) return why;
  pay(g, MONUMENT_COST);
  eco(g).labor -= MONUMENT_LABOR;
  (obras(g).sys[sys] ??= {}).monumento = god;
  const t = temple();
  t.favor[god] = Math.min(100, t.favor[god] + 10);
  saveTemple(true);
  log(
    g,
    'sistema',
    L(
      `🗿 ${MONUMENT[god].name} se alza en ${galaxy(g).byId[sys].name}. ${god[0].toUpperCase() + god.slice(1)} lo ve (+10 de favor).`,
      `🗿 ${MONUMENT[god].name} rises on ${galaxy(g).byId[sys].name}. ${god[0].toUpperCase() + god.slice(1)} takes notice (+10 favor).`,
    ),
  );
  save();
  return null;
}

// ───────── Bomba de Vacío Caótico ─────────
type FleetLike = { id: string; at: string; prog: number; ships: Partial<Record<string, number>> };
const fleetsOf = (g: GState) => (g as GState & { fl?: { fleets: FleetLike[]; orbit?: Record<string, number>; patrols: { at: string }[] } }).fl ?? { fleets: [], patrols: [] };
export const bombsOf = (g: GState, fleetId: string) => obras(g).bombs[fleetId] ?? 0;
export function bombBlock(g: GState, f: FleetLike): string | null {
  const forts = f.ships.fortaleza ?? 0;
  if (!forts) return L('Solo una fortaleza móvil puede llevar una Bomba de Vacío.', 'Only a mobile fortress can carry a Void Bomb.');
  if (bombsOf(g, f.id) >= forts) return L('Cada fortaleza lleva una sola bomba.', 'Each fortress carries only one bomb.');
  if (emp(g).total < BOMB_RESEARCH && g.turn < BOMB_TURN) return L(`Aún no sabéis forjarla: ${BOMB_RESEARCH} de conocimiento acumulado o el turno ${BOMB_TURN}.`, `Not yet forged: requires ${BOMB_RESEARCH} cumulative lore or turn ${BOMB_TURN}.`);
  if (!canPay(g, BOMB_COST)) return L(`Necesitas ${bagText(BOMB_COST)}.`, `Need ${bagText(BOMB_COST)}.`);
  return null;
}
export function armBomb(fleetId: string): string | null {
  const g = gstate();
  const f = g && fleetsOf(g).fleets.find((x) => x.id === fleetId);
  if (!g || !f) return L('Esa flota ya no existe.', 'That fleet no longer exists.');
  const why = bombBlock(g, f);
  if (why) return why;
  pay(g, BOMB_COST);
  obras(g).bombs[f.id] = bombsOf(g, f.id) + 1;
  log(g, 'flota', L('☢ Una Bomba de Vacío Caótico se carga en las entrañas de la fortaleza.', '☢ A Chaos Void Bomb is loaded into the fortress belly.'));
  save();
  return null;
}
export function detonateBlock(g: GState, f: FleetLike): string | null {
  if (!bombsOf(g, f.id)) return L('Esta flota no lleva ninguna bomba.', 'This fleet carries no bomb.');
  if (f.prog) return L('La flota está en ruta.', 'Fleet is en route.');
  const own = ownerOf(g, f.at);
  if (own === 'anarquia' || own === 'libre') return L('Solo sobre un sistema enemigo.', 'Only over an enemy system.');
  if (atPeace(own, g)) return L('Tienes un tratado con su dueño.', 'You have a treaty with its owner.');
  return null;
}
export function detonate(fleetId: string): string[] {
  const g = gstate();
  const f = g && fleetsOf(g).fleets.find((x) => x.id === fleetId);
  if (!g || !f) return [];
  const why = detonateBlock(g, f);
  if (why) return [why];
  const gal = galaxy(g);
  const s = gal.byId[f.at];
  const before = ownerOf(g, f.at);
  obras(g).bombs[f.id] -= 1;
  g.owner[f.at] = 'libre';
  g.garrison[f.at] = 0;
  obras(g).ruins[f.at] = g.turn;
  const F = fleetsOf(g);
  F.patrols = F.patrols.filter((p) => p.at !== f.at);
  (g as GState & { fl?: { patrols: unknown[] } }).fl!.patrols = F.patrols;
  g.threat += s.capital ? 40 : 25;
  for (const r of RIVALS) dip(g).rel[r].att = Math.max(-100, dip(g).rel[r].att - 25);
  for (const r of RIVALS)
    agentNote(
      g,
      r,
      L(`el Rey borró ${s.name} de la realidad con una Bomba de Vacío`, `the King erased ${s.name} from reality with a Void Bomb`),
      before === r ? 35 : 10,
    );
  const notes = [
    L(
      `☢ La Bomba de Vacío Caótico cae sobre ${s.name}. Durante un instante, el sistema deja de existir en la realidad. Cuando vuelve, no queda guarnición, ni defensas, ni ${before === 'imperio' ? 'águilas' : 'banderas'}: solo ruinas libres.`,
      `☢ The Chaos Void Bomb drops on ${s.name}. For a blink, the system ceases to exist in reality. When it returns, no garrison, defenses, or ${before === 'imperio' ? 'eagles' : 'banners'} remain: only free ruins.`,
    ),
    L(
      `🌌 Toda la galaxia lo ha visto: +${s.capital ? 40 : 25} Amenaza y −25 de actitud con todos los líderes (${RIVALS.map((r) => LEADER[r].name.split(' ').pop()).join(', ')}).`,
      `🌌 The entire galaxy saw it: +${s.capital ? 40 : 25} Threat and −25 attitude with all leaders (${RIVALS.map((r) => LEADER[r].name.split(' ').pop()).join(', ')}).`,
    ),
  ];
  log(g, 'sistema', L(`☢ Bomba de Vacío sobre ${s.name}.`, `☢ Void Bomb detonated on ${s.name}.`));
  save();
  return notes;
}

/** Fin de turno de las obras: Slaanesh endulza a los líderes. */
export function obrasTurn(g: GState): string[] {
  const sl = Object.entries(obras(g).sys).filter(([id, o]) => o.monumento === 'slaanesh' && ownerOf(g, id) === 'anarquia').length;
  if (sl) for (const r of RIVALS) if (dip(g).rel[r].contact) dip(g).rel[r].att = Math.min(100, dip(g).rel[r].att + Math.min(2, sl));
  return [];
}
