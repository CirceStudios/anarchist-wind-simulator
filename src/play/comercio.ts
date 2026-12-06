// 🪙 EL COMERCIO DE LA CRUZADA: la legión de asedio de Circe crece (Warpsmith, Cultists, Forgefiend, Defiler, Predator),
// equipo para tus unidades veteranas y el mercado de la Mercader Renegada Ulla Varr, con precios que cambian cada turno.
// Las unidades y el equipo llegan a la batalla por BattleConfig.army y BattleConfig.vets: las repeticiones no cambian.
import { SIEGE_NAMES } from '../data/siegeLegion';
import { FX } from './vetFx';
import type { CState, Res } from './cruzada';

type Bag = Partial<Record<Res, number>>;

export interface ShopUnit {
  id: string;
  cost: Bag;
  warp?: number; // disformidad para atar al demonio
  text: string;
  need: (c: CState, owned: string[], forge: boolean) => string | null;
}

export const SIEGE_SHOP: ShopUnit[] = [
  {
    id: 'cultists',
    cost: { alimentos: 20, armas: 15 },
    text: 'Voluntarios de los mundos liberados: veinte fusiles para sostener objetivos y proteger la artillería.',
    need: (c) => (c.liberated.length ? null : 'Necesitas un mundo liberado que mande voluntarios.'),
  },
  {
    id: 'warpsmith',
    cost: { adamantium: 10, oro: 15, ceramita: 10 },
    text: 'La ingeniera de la legión. Sin ella no se pueden forjar blindados ni atar demonios a las máquinas.',
    need: (c) => (c.conquests ? null : 'Conquista tu primer mundo para encontrar un taller.'),
  },
  {
    id: 'predator',
    cost: { ceramita: 25, armas: 20, adamantium: 10 },
    text: 'Blindado de apoyo y cazacarros. Lo construyen los talleres de la Warpsmith.',
    need: (_c, owned) => (owned.includes('warpsmith') ? null : 'Necesitas a la Warpsmith.'),
  },
  {
    id: 'forgefiend',
    cost: { adamantium: 20, materia: 15, ceramita: 15 },
    warp: 15,
    text: 'Un demonio atado a dos autocañones: artillería de largo alcance con invulnerable 5+.',
    need: (_c, owned) => (owned.includes('warpsmith') ? null : 'Necesitas a la Warpsmith para atar al demonio.'),
  },
  {
    id: 'defiler',
    cost: { adamantium: 30, materia: 20, ceramita: 25, explosivos: 15 },
    warp: 25,
    text: 'El gran motor de asedio: cañón de batalla y garras que desguazan tanques.',
    need: (_c, owned, forge) => (!owned.includes('warpsmith') ? 'Necesitas a la Warpsmith.' : forge ? null : 'Necesitas un mundo forja propio.'),
  },
];
export const SHOP = Object.fromEntries(SIEGE_SHOP.map((u) => [u.id, u])) as Record<string, ShopUnit>;
export const siegeName = (id: string) => SIEGE_NAMES[id] ?? id;

// ───────── equipo ─────────
export interface Gear {
  id: string;
  cost: Bag;
}
export const GEAR: Gear[] = [
  { id: 'e_ceramita', cost: { ceramita: 15, adamantium: 5 } },
  { id: 'e_adamant', cost: { adamantium: 15, ceramita: 5 } },
  { id: 'e_municion', cost: { armas: 12, explosivos: 6 } },
  { id: 'e_filos', cost: { armas: 12, diamantes: 4 } },
  { id: 'e_runas', cost: { materia: 10, diamantes: 6 } },
  { id: 'e_auspex', cost: { oro: 10, diamantes: 5 } },
];
export const GEAR_MAX = 2;
export const gearName = (id: string) => FX[id]?.name ?? id;
export const gearText = (id: string) => FX[id]?.text ?? '';

// ───────── mercado ─────────
/** Valor base de cada recurso en oro. */
export const BASE_PRICE: Record<Res, number> = { ceramita: 3, alimentos: 2, armas: 3, explosivos: 3, oro: 1, diamantes: 8, adamantium: 8, materia: 6 };
export const LOT = 5;
export const TRADED: Res[] = ['ceramita', 'alimentos', 'armas', 'explosivos', 'diamantes', 'adamantium', 'materia'];

export function market(c: CState) {
  const m = c as CState & { prices?: Partial<Record<Res, number>>; owned?: string[] };
  m.prices ??= {};
  m.owned ??= [];
  return m as CState & { prices: Partial<Record<Res, number>>; owned: string[] };
}

const mult = (c: CState, r: Res) => market(c).prices[r] ?? 1;
/** Lo que cuesta comprar un lote (en oro) y lo que te pagan por vender uno. */
export const buyPrice = (c: CState, r: Res) => Math.max(1, Math.round(BASE_PRICE[r] * mult(c, r) * 1.25 * LOT));
export const sellPrice = (c: CState, r: Res) => Math.max(1, Math.round(BASE_PRICE[r] * mult(c, r) * 0.8 * LOT));

/** Cada turno los precios se mueven; lo que acabas de saquear abunda y se abarata. */
export function rollPrices(c: CState, rand: () => number, glut: Res[] = []) {
  const m = market(c);
  for (const r of TRADED) {
    const cur = m.prices[r] ?? 1;
    let next = cur + (rand() - 0.5) * 0.4 + (1 - cur) * 0.25; // paseo aleatorio que vuelve al precio base
    if (glut.includes(r)) next -= 0.2;
    m.prices[r] = Math.round(Math.max(0.6, Math.min(1.6, next)) * 100) / 100;
  }
}

export const trend = (c: CState, r: Res) => {
  const v = mult(c, r);
  return v >= 1.2 ? '▲ caro' : v <= 0.8 ? '▼ barato' : '';
};
