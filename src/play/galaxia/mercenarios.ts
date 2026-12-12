// ⚓ Compañías libres: flotas mercenarias que se alquilan por turnos o se compran en propiedad, con oro, desde el primer
// turno. Aparte de la flotilla de Morvax (enclave.ts), que pide encontrar la Bahía y su respeto.
import { L } from '../../i18n';
import { ECO } from './escala';
import { canPay, galaxy, gstate, log, pay, refreshFog, save, type GState } from './estado';
import { fl, newFleet, type Fleet } from './flotas';

export type CompaniaKind = 'corsarios' | 'renegados' | 'libre';
export const COMPANIA: Record<CompaniaKind, { readonly name: string; sign: string; readonly text: string; ships: Fleet['ships']; gold: number; turns: number; minTurn: number }> = {
  corsarios: {
    get name() {
      return L('Corsarios de la Ceniza', 'Ash Corsairs');
    },
    sign: '🏴',
    get text() {
      return L('3 corbetas rápidas de capitanes sin bandera. Baratas y ruidosas.', '3 fast corvettes under flagless captains. Cheap and loud.');
    },
    ships: { corbeta: 3 },
    gold: 30 * ECO,
    turns: 10,
    minTurn: 1,
  },
  renegados: {
    get name() {
      return L('Escuadra Renegada', 'Renegade Squadron');
    },
    sign: '⚔',
    get text() {
      return L('2 destructores y 1 corbeta de una flota imperial que se amotinó.', '2 destroyers and 1 corvette from an Imperial fleet that mutinied.');
    },
    ships: { destructor: 2, corbeta: 1 },
    gold: 60 * ECO,
    turns: 12,
    minTurn: 1,
  },
  libre: {
    get name() {
      return L('Armada de la Compañía Libre', 'Free Company Armada');
    },
    sign: '☠',
    get text() {
      return L('2 fragatas y 2 destructores veteranos. Solo trabajan para quien ya ha demostrado que paga.', '2 frigates and 2 veteran destroyers. They only work for those who have shown they pay.');
    },
    ships: { fragata: 2, destructor: 2 },
    gold: 130 * ECO,
    turns: 15,
    minTurn: 10,
  },
};
/** Comprar en propiedad cuesta lo que cuatro meses de alquiler, más o menos. */
export const BUY_MULT = 2.8;
export const MAX_RENTED = 3;

type St = { contratos: number };
const st = (g: GState) => ((g as GState & { mercenarios?: St }).mercenarios ??= { contratos: 0 });
/** Cada contrato encarece el siguiente un 8 % (corre la voz de que pagas), hasta el doble. */
export const mercInflacion = (g: GState) => Math.min(2, 1 + 0.08 * st(g).contratos);
export function companiaCost(g: GState, k: CompaniaKind, buy: boolean): number {
  return Math.round((COMPANIA[k].gold * mercInflacion(g) * (buy ? BUY_MULT : 1)) / 10) * 10;
}
export const rentedNow = (g: GState) => fl(g).fleets.filter((f) => f.mercDe === 'compania' && f.merc !== undefined && f.merc > g.turn).length;

export function companiaBlock(g: GState, k: CompaniaKind, buy: boolean): string | null {
  if (g.turn < COMPANIA[k].minTurn) return L(`No aceptan contratos hasta la jornada ${COMPANIA[k].minTurn}.`, `They take no contracts before day ${COMPANIA[k].minTurn}.`);
  if (!buy && rentedNow(g) >= MAX_RENTED) return L(`Ya tienes ${MAX_RENTED} compañías alquiladas.`, `You already have ${MAX_RENTED} hired companies.`);
  return canPay(g, { oro: companiaCost(g, k, buy) }) ? null : L('No te llega el oro.', 'Not enough gold.');
}

/** Alquila (por turnos) o compra (para siempre) una compañía: llega a Roca Negra al momento. */
export function hireCompania(k: CompaniaKind, buy: boolean): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const why = companiaBlock(g, k, buy);
  if (why) return why;
  const c = COMPANIA[k];
  const cost = companiaCost(g, k, buy);
  pay(g, { oro: cost });
  const s = st(g);
  s.contratos += 1;
  const f = newFleet(g, galaxy(g).home, { ...c.ships }, `${c.name}${s.contratos > 1 ? ` ${s.contratos}` : ''}`);
  if (!buy) {
    f.merc = g.turn + c.turns;
    f.mercDe = 'compania';
    f.mercK = k;
  }
  refreshFog(g);
  log(
    g,
    'flota',
    buy
      ? L(`⚓ Compras la ${c.name} por ${cost} de oro: sus naves son tuyas para siempre.`, `⚓ You buy the ${c.name} for ${cost} gold: their ships are yours for good.`)
      : L(`⚓ Alquilas la ${c.name} por ${cost} de oro durante ${c.turns} jornadas.`, `⚓ You hire the ${c.name} for ${cost} gold for ${c.turns} days.`),
  );
  save();
  return null;
}

/** Prorroga el contrato de una compañía alquilada otras tantas jornadas, al precio de alquiler de hoy. */
export function renewCompania(fleetId: string): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const f = fl(g).fleets.find((x) => x.id === fleetId);
  const k = f?.mercK as CompaniaKind | undefined;
  if (!f || f.mercDe !== 'compania' || f.merc === undefined || !k || !COMPANIA[k]) return L('Esa flota no es de una compañía alquilada.', 'That fleet is not a hired company.');
  const cost = companiaCost(g, k, false);
  if (!canPay(g, { oro: cost })) return L('No te llega el oro.', 'Not enough gold.');
  pay(g, { oro: cost });
  f.merc += COMPANIA[k].turns;
  log(g, 'flota', L(`⚓ La ${f.name} prorroga su contrato hasta la jornada ${f.merc} (${cost} de oro).`, `⚓ ${f.name} extends its contract to day ${f.merc} (${cost} gold).`));
  save();
  return null;
}
/** Quedarse en propiedad una compañía alquilada: se paga la compra menos lo ya pagado de alquiler (una vez). */
export function buyOutCompania(fleetId: string): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const f = fl(g).fleets.find((x) => x.id === fleetId);
  const k = f?.mercK as CompaniaKind | undefined;
  if (!f || f.mercDe !== 'compania' || f.merc === undefined || !k || !COMPANIA[k]) return L('Esa flota no es de una compañía alquilada.', 'That fleet is not a hired company.');
  const cost = buyOutCost(g, k);
  if (!canPay(g, { oro: cost })) return L('No te llega el oro.', 'Not enough gold.');
  pay(g, { oro: cost });
  f.merc = undefined;
  f.mercDe = undefined;
  f.mercK = undefined;
  log(g, 'flota', L(`⚓ Te quedas la ${f.name} en propiedad por ${cost} de oro.`, `⚓ You buy ${f.name} outright for ${cost} gold.`));
  save();
  return null;
}
export const buyOutCost = (g: GState, k: CompaniaKind) => companiaCost(g, k, true) - companiaCost(g, k, false);

/** Fin de turno: las compañías cuyo contrato acaba se marchan (avisan dos jornadas antes). */
export function mercTurn(g: GState): string[] {
  const notes: string[] = [];
  for (const f of fl(g).fleets.filter((x) => x.mercDe === 'compania' && x.merc !== undefined)) {
    if (f.merc! <= g.turn) notes.push(L(`⚓ La ${f.name} cumple su contrato y se marcha. Puedes volver a alquilar compañías en Flotas.`, `⚓ ${f.name} finishes its contract and leaves. You can hire companies again under Fleets.`));
    else if (f.merc! - g.turn === 2) notes.push(L(`⚓ A la ${f.name} le quedan 2 jornadas de contrato: prorrógalo en Flotas si la quieres.`, `⚓ ${f.name} has 2 days left on its contract: extend it under Fleets if you want it.`));
  }
  fl(g).fleets = fl(g).fleets.filter((x) => x.mercDe !== 'compania' || x.merc === undefined || x.merc > g.turn);
  return notes;
}

// ───────── 🌱 nave colonia de contrabando (los piratas de la Bahía la venden) ─────────
export const COLONIA_PIRATA = 50 * ECO; // 5.000 de oro
export function colonyShipBlock(g: GState): string | null {
  return canPay(g, { oro: COLONIA_PIRATA }) ? null : L(`Te faltan ${Math.ceil(COLONIA_PIRATA - (g.res.oro ?? 0))} de oro.`, `You are ${Math.ceil(COLONIA_PIRATA - (g.res.oro ?? 0))} gold short.`);
}
/** Compra a los piratas una nave colonia: llega a tu mundo natal como flota propia. Mejora un poco el trato con la Bahía. */
export function buyColonyShip(): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const why = colonyShipBlock(g);
  if (why) return why;
  pay(g, { oro: COLONIA_PIRATA });
  const n = fl(g).fleets.filter((f) => f.name.startsWith(L('Colonos de contrabando', 'Smuggled settlers'))).length + 1;
  newFleet(g, galaxy(g).home, { colonia: 1 }, L(`Colonos de contrabando ${n}`, `Smuggled settlers ${n}`));
  const e = (g as GState & { enclave?: { rel: number; trades: number } }).enclave;
  if (e) (e.trades += 1), (e.rel = Math.min(100, e.rel + 2));
  refreshFog(g);
  log(g, 'flota', L(`🌱 Los piratas te venden una nave colonia por ${COLONIA_PIRATA.toLocaleString('es-ES')} de oro: espera en ${galaxy(g).byId[galaxy(g).home].name}, lista para zarpar.`, `🌱 The pirates sell you a colony ship for ${COLONIA_PIRATA.toLocaleString('en-US')} gold: it waits at ${galaxy(g).byId[galaxy(g).home].name}, ready to sail.`));
  save();
  return null;
}
