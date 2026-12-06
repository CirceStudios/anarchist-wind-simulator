// 🔧 HITO 4 — TALLER NAVAL, REPARACIONES Y CHATARRA
// · Plantillas (subclases) por casco: huecos según el tamaño, que se llenan con armas de energía (láser), cinéticas,
//   bahías de misiles, cápsulas de abordaje, escudos o blindaje. El coste es el del casco más el de la combinación.
//   Se encargan en el astillero o se reacondiciona una flota que esté en él.
// · Daños: tras una batalla naval, los cascos quedan tocados (integridad %). Se reparan en un astillero tuyo (rápido,
//   cuesta cerámica) o con una nave de construcción en la flota o en el sistema (despacio, gratis).
// · Chatarra: cada victoria deja restos. Una nave civil (carguero o de construcción) los remolca en 2 turnos: materiales
//   y, si eran xenos, a veces tecnología interceptada.
import { bagText, canPay, galaxy, gstate, log, ownerOf, pay, save, type GRes, type GState } from './estado';
import { x100 } from './escala';
import { fl, fleetById, SHIPS, type Fleet, type ShipCls } from './flotas';
export { applyTpl } from './naval';
import { lg } from './logistica';

type Bag = Partial<Record<GRes, number>>;
export type Slot = 'laser' | 'cinetico' | 'misiles' | 'abordaje' | 'escudo' | 'blindaje';
export const SLOT_INFO: Record<Slot, { name: string; sign: string; text: string; cost: Bag; civil?: boolean }> = {
  laser: { name: 'Arma de energía (láser)', sign: '🔆', text: 'Lanza de energía de largo alcance: ignora parte del escudo.', cost: x100({ ceramita: 4, diamantes: 1, oro: 2 }) },
  cinetico: { name: 'Batería cinética', sign: '💥', text: 'Macrocañones de corto alcance y cadencia alta.', cost: x100({ ceramita: 4, armas: 3 }) },
  misiles: { name: 'Bahía de misiles', sign: '🚀', text: 'Andanadas de torpedos de largo alcance y mucho daño.', cost: x100({ explosivos: 4, ceramita: 3 }) },
  abordaje: { name: 'Cápsulas de abordaje', sign: '🪝', text: '+1 escuadra de bodega por nave: para abordajes y asaltos.', cost: x100({ ceramita: 3, armas: 2 }), civil: true },
  escudo: { name: 'Generador de escudo', sign: '🔰', text: '+25 % de escudo.', cost: x100({ ceramita: 2, diamantes: 1, materia: 1 }), civil: true },
  blindaje: { name: 'Blindaje de adamantio', sign: '🛡', text: '+20 % de casco.', cost: x100({ ceramita: 5, adamantium: 2 }), civil: true },
};
export const SLOT_ORDER: Slot[] = ['laser', 'cinetico', 'misiles', 'abordaje', 'escudo', 'blindaje'];
/** Huecos de cada casco. */
export const HULL_SLOTS: Record<ShipCls, number> = {
  carguero: 1,
  granCarguero: 2,
  cientifica: 1,
  constructora: 1,
  colonia: 1,
  lanzadera: 2,
  barcaza: 2,
  corbeta: 2,
  destructor: 3,
  crucero: 4,
  fragata: 5,
  fortaleza: 7,
};
export interface Tpl {
  id: string;
  name: string;
  hull: ShipCls;
  slots: Slot[];
}
interface Wreck {
  sys: string;
  value: Bag;
  xeno?: string; // facción de los restos
  left: number; // turnos antes de dispersarse
  tow?: { fleet: string; left: number };
}
interface TaState {
  tpl: Tpl[];
  wrecks: Wreck[];
  next: number;
  xenoTech: Record<string, number>; // tecnologías interceptadas por facción
}
export function ta(g: GState): TaState {
  const e = g as GState & { ta?: TaState };
  e.ta ??= { tpl: [], wrecks: [], next: 1, xenoTech: {} };
  return e.ta;
}
export const tplById = (g: GState, id?: string) => (id ? ta(g).tpl.find((t) => t.id === id) : undefined);
export const tplCost = (t: Tpl): Bag => {
  const out: Bag = {};
  for (const s of t.slots) for (const [k, v] of Object.entries(SLOT_INFO[s].cost)) out[k as GRes] = (out[k as GRes] ?? 0) + (v ?? 0);
  return out;
};
export const sumBags = (a: Bag, b: Bag): Bag => {
  const out: Bag = { ...a };
  for (const [k, v] of Object.entries(b)) out[k as GRes] = (out[k as GRes] ?? 0) + (v ?? 0);
  return out;
};
const editT = (fn: (g: GState) => string | null | void): string | null => {
  const g = gstate();
  if (!g) return 'No hay cruzada.';
  const r = fn(g);
  save();
  return r ?? null;
};
export const newTpl = (hull: ShipCls) =>
  editT((g) => {
    const s = ta(g);
    s.tpl.push({ id: `t${s.next++}`, name: `${SHIPS[hull].name} clase ${['Ira', 'Furia', 'Hambre', 'Grieta', 'Sal', 'Ceniza', 'Martillo', 'Herejía'][s.next % 8]}`, hull, slots: [] });
  });
export const renameTpl = (id: string, name: string) => editT((g) => void (tplById(g, id)!.name = name.slice(0, 40) || 'Plantilla'));
export const deleteTpl = (id: string) => editT((g) => void (ta(g).tpl = ta(g).tpl.filter((t) => t.id !== id)));
export const setSlot = (id: string, i: number, s: Slot | null) =>
  editT((g) => {
    const t = tplById(g, id)!;
    if (s && SHIPS[t.hull].kind === 'civil' && !SLOT_INFO[s].civil) return 'Un casco civil solo admite escudos, blindaje o cápsulas.';
    if (s === null) t.slots.splice(i, 1);
    else if (i >= t.slots.length) {
      if (t.slots.length >= HULL_SLOTS[t.hull]) return 'No quedan huecos en este casco.';
      t.slots.push(s);
    } else t.slots[i] = s;
  });

/** Las plantillas de una flota, como huecos por clase (foto para el registro naval). */
export function fleetTpl(g: GState, f: Fleet): Partial<Record<ShipCls, Slot[]>> | undefined {
  if (!f.tpl) return undefined;
  const out: Partial<Record<ShipCls, Slot[]>> = {};
  for (const [c, id] of Object.entries(f.tpl)) {
    const t = tplById(g, id);
    if (t) out[c as ShipCls] = t.slots;
  }
  return Object.keys(out).length ? out : undefined;
}
export const podsOf = (g: GState, f: Fleet) =>
  Object.entries(f.tpl ?? {}).reduce((a, [c, id]) => a + (tplById(g, id)?.slots.filter((s) => s === 'abordaje').length ?? 0) * (f.ships[c as ShipCls] ?? 0), 0);

/** Reacondiciona en un astillero tuyo las naves de una clase con una plantilla (pagas los módulos de cada nave). */
export function refitBlock(g: GState, f: Fleet, t: Tpl): string | null {
  if (!(f.ships[t.hull] ?? 0)) return `La flota no tiene ningún ${SHIPS[t.hull].name.toLowerCase()}.`;
  if (f.prog || !fl(g).yards[f.at] || ownerOf(g, f.at) !== 'anarquia') return 'Tiene que estar en un astillero tuyo.';
  if (f.tpl?.[t.hull] === t.id) return 'Ya lleva esa plantilla.';
  const c = refitCost(f, t);
  return canPay(g, c) ? null : `Necesitas ${bagText(c)}.`;
}
export const refitCost = (f: Fleet, t: Tpl): Bag => Object.fromEntries(Object.entries(tplCost(t)).map(([k, v]) => [k, (v ?? 0) * (f.ships[t.hull] ?? 0)]));
export const refit = (fleetId: string, tplId: string) =>
  editT((g) => {
    const f = fleetById(g, fleetId);
    const t = tplById(g, tplId);
    if (!f || !t) return 'Ya no existe.';
    const why = refitBlock(g, f, t);
    if (why) return why;
    pay(g, refitCost(f, t));
    (f.tpl ??= {})[t.hull] = t.id;
    log(g, 'flota', `🔧 ${f.name} reacondiciona sus ${SHIPS[t.hull].name.toLowerCase()} como «${t.name}».`);
  });

// ───────── daños y chatarra (los llama el combate naval) ─────────
/** Tras la batalla: integridad de los cascos supervivientes y restos si ganaste. */
export function afterNaval(g: GState, f: Fleet, hullPct: number, won: boolean, fac: string, killed: number) {
  f.hull = Math.max(5, Math.min(100, Math.round(hullPct)));
  if (won && killed > 0) {
    const v = x100({ ceramita: 4 * killed, adamantium: Math.ceil(killed / 2), armas: 2 * killed });
    const s = ta(g);
    const w = s.wrecks.find((x) => x.sys === f.at && !x.tow);
    if (w) ((w.value = sumBags(w.value, v)), (w.left = 12));
    else s.wrecks.push({ sys: f.at, value: v, xeno: fac === 'tau' || fac === 'orkos' || fac === 'imperio' ? fac : undefined, left: 12 });
  }
}
export const wrecksAt = (g: GState, sys: string) => ta(g).wrecks.filter((w) => w.sys === sys);
const towers = (f: Fleet) => (f.ships.carguero ?? 0) + (f.ships.granCarguero ?? 0) + (f.ships.constructora ?? 0);
export function towBlock(g: GState, sys: string): string | null {
  const w = wrecksAt(g, sys)[0];
  if (!w) return 'No hay restos aquí.';
  if (w.tow) return 'Ya los están remolcando.';
  if (!fl(g).fleets.some((f) => f.at === sys && !f.prog && towers(f) > 0)) return 'Necesitas un carguero o una nave de construcción parados aquí.';
  return null;
}
export const towWreck = (sys: string) =>
  editT((g) => {
    const why = towBlock(g, sys);
    if (why) return why;
    const f = fl(g).fleets.find((x) => x.at === sys && !x.prog && towers(x) > 0)!;
    wrecksAt(g, sys)[0].tow = { fleet: f.id, left: 2 };
  });

/** Fin de turno: reparaciones, remolques y restos que se dispersan. */
export function tallerTurn(g: GState): string[] {
  const notes: string[] = [];
  const s = ta(g);
  const gal = galaxy(g);
  for (const f of fl(g).fleets) {
    if ((f.hull ?? 100) >= 100 || f.prog) continue;
    const yard = !!fl(g).yards[f.at] && ownerOf(g, f.at) === 'anarquia';
    const builders =
      (f.ships.constructora ?? 0) +
      fl(g)
        .fleets.filter((x) => x.at === f.at && x !== f && !x.prog)
        .reduce((a, x) => a + (x.ships.constructora ?? 0), 0);
    let gain = 0;
    if (yard && (g.res.ceramita ?? 0) >= 200) ((gain = 25), (g.res.ceramita -= 200));
    else if (builders) gain = 10;
    if (!gain) continue;
    f.hull = Math.min(100, (f.hull ?? 100) + gain);
    if (f.hull >= 100) notes.push(`🔧 La flota ${f.name} tiene los cascos reparados.`);
  }
  for (const w of [...s.wrecks]) {
    if (w.tow) {
      const f = fleetById(g, w.tow.fleet);
      if (!f || f.at !== w.sys || f.prog) {
        w.tow = undefined;
        continue;
      }
      if (--w.tow.left > 0) continue;
      s.wrecks = s.wrecks.filter((x) => x !== w);
      for (const [k, v] of Object.entries(w.value)) g.res[k as GRes] = (g.res[k as GRes] ?? 0) + (v ?? 0);
      let extra = '';
      if (w.xeno) {
        const h = (g.seed ^ Math.imul(g.turn, 31) ^ (w.sys.length * 977)) >>> 0;
        if (h % 100 < 40) {
          s.xenoTech[w.xeno] = (s.xenoTech[w.xeno] ?? 0) + 1;
          lg(g).xeno += 1;
          extra = ` ¡Tecnología ${w.xeno === 'tau' ? "t'au" : w.xeno} interceptada: +2 de conocimiento por turno y +5 % de daño contra ellos!`;
        }
      }
      notes.push(`♻ Restos remolcados en ${gal.byId[w.sys].name}: ${bagText(w.value)}.${extra}`);
    } else if (--w.left <= 0) {
      s.wrecks = s.wrecks.filter((x) => x !== w);
      notes.push(`♻ Los restos de ${gal.byId[w.sys].name} se pierden en el vacío.`);
    }
  }
  return notes;
}
/** +5 % de daño por tecnología interceptada a esa facción. */
export const xenoEdge = (g: GState, fac: string) => 1 + 0.05 * (ta(g).xenoTech[fac] ?? 0);
