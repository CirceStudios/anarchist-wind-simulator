// 🤝 Créditos del pueblo: diezmos voluntarios. Los sindicatos prestan al momento un recurso (ceramita, comida, oro…) y se
// devuelve sin que la vida anarquista empeore: una cuota fija por jornada que sale del superávit de ese recurso, con un
// interés igual al IPC del pueblo (lo justo para que lo prestado no pierda valor). Nunca toca el RNG de la partida.
import { getLang, L } from '../../i18n';
import { ECO } from './escala';
import { GRES_INFO, gstate, log, save, type GRes, type GState } from './estado';
import { economy, shortages } from './economia';
import { huelgaPct, pol, sindicatos, type Credito } from './politica';

export const CREDIT_RES: GRes[] = ['ceramita', 'alimentos', 'agua', 'bienes', 'armas', 'explosivos', 'oro'];
export const MAX_CREDITOS = 3;
export const PLAZO_MAX = 20; // jornadas como mucho para devolverlo
export const IMPAGOS_MAX = 3; // jornadas sin cuota antes de que el sindicato dé el crédito por roto
const fmt = (n: number) => Math.round(n).toLocaleString(getLang() === 'en' ? 'en-US' : 'es-ES');
const rname = (k: GRes) => GRES_INFO[k].name.toLowerCase();

export const creditos = (g: GState): Credito[] => (pol(g).creditos ??= []);
/** 📈 IPC del pueblo (% por crédito): 2 de base, +1 por cada recurso que escasea en tus sectores, +2 si hay huelga. Máximo 8. */
export function ipc(g: GState): number {
  const faltan = new Set(shortages(g).map((s) => s.k)).size;
  return Math.min(8, 2 + faltan + (huelgaPct(g) ? 2 : 0));
}
/** Superávit por jornada de un recurso (lo que entra menos lo que se consume), antes de las cuotas. */
export const superavit = (g: GState, k: GRes) => Math.floor(economy(g).net[k] ?? 0);
/** Lo más que prestan: según el Respeto de la sala. */
export const topeCredito = (g: GState) => Math.max(0, pol(g).respect) * 2 * ECO;
export const aDevolver = (g: GState, amount: number) => Math.ceil(amount * (1 + ipc(g) / 100));
export const jornadasDe = (debe: number, cuota: number) => (cuota > 0 ? Math.ceil(debe / cuota) : Infinity);

export function creditBlock(g: GState, k: GRes, amount: number, cuota: number): string | null {
  const p = pol(g);
  if (p.respect < 20) return L('La sala no se fía de ti: con menos de 20 de Respeto nadie presta.', 'The hall does not trust you: below 20 Respect nobody lends.');
  if (creditos(g).length >= MAX_CREDITOS) return L(`Ya tienes ${MAX_CREDITOS} créditos abiertos: salda alguno antes.`, `You already have ${MAX_CREDITOS} open credits: settle one first.`);
  if (creditos(g).some((c) => c.k === k)) return L(`Ya debes ${rname(k)}: salda ese crédito antes de pedir otro.`, `You already owe ${rname(k)}: settle that credit first.`);
  const sup = superavit(g, k);
  if (sup <= 0) return L(`No tienes superávit de ${rname(k)}: no habría de dónde devolverlo.`, `You have no ${rname(k)} surplus: there would be nothing to repay it from.`);
  if (!(amount >= 100)) return L('Pide al menos 100.', 'Ask for at least 100.');
  if (amount > topeCredito(g)) return L(`Con tu Respeto te prestan como mucho ${fmt(topeCredito(g))}.`, `With your Respect they lend at most ${fmt(topeCredito(g))}.`);
  if (!(cuota >= 1)) return L('La cuota por jornada tiene que ser de al menos 1.', 'The daily installment must be at least 1.');
  if (cuota > sup) return L(`La cuota no puede pasar de tu superávit: ${fmt(sup)} de ${rname(k)} por jornada.`, `The installment cannot exceed your surplus: ${fmt(sup)} ${rname(k)} per day.`);
  const j = jornadasDe(aDevolver(g, amount), cuota);
  if (j > PLAZO_MAX) return L(`Con esa cuota tardarías ${j} jornadas; el máximo son ${PLAZO_MAX}: sube la cuota o pide menos.`, `At that rate it would take ${j} days; the maximum is ${PLAZO_MAX}: raise the installment or ask for less.`);
  return null;
}

/** Pide el crédito: el recurso llega al momento a tu reserva. Devuelve el motivo del rechazo o null. */
export function pedirCredito(k: GRes, amount: number, cuota: number): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  amount = Math.round(amount);
  cuota = Math.round(cuota);
  const why = creditBlock(g, k, amount, cuota);
  if (why) return why;
  const p = pol(g);
  const n = (p.nCred = (p.nCred ?? 0) + 1);
  const ss = sindicatos();
  const synd = ss[(n * 2 + g.turn + k.length) % ss.length];
  const c: Credito = { id: `cr${n}`, synd, k, prestado: amount, debe: aDevolver(g, amount), cuota, ipc: ipc(g), turn: g.turn, impagos: 0 };
  creditos(g).push(c);
  g.res[k] = (g.res[k] ?? 0) + amount;
  log(
    g,
    'sistema',
    L(
      `🤝 Diezmo voluntario: ${synd} te presta ${fmt(amount)} de ${rname(k)}. Devolverás ${fmt(c.debe)} (IPC ${c.ipc} %) a ${fmt(cuota)} por jornada: unas ${jornadasDe(c.debe, cuota)} jornadas.`,
      `🤝 Voluntary tithe: ${synd} lends you ${fmt(amount)} ${rname(k)}. You will repay ${fmt(c.debe)} (CPI ${c.ipc}%) at ${fmt(cuota)} per day: about ${jornadasDe(c.debe, cuota)} days.`,
    ),
  );
  save();
  return null;
}

/** Salda de golpe lo que queda (si te llega). */
export function saldarCredito(id: string): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const c = creditos(g).find((x) => x.id === id);
  if (!c) return L('Ese crédito ya no existe.', 'That credit no longer exists.');
  if ((g.res[c.k] ?? 0) < c.debe) return L(`Te faltan ${fmt(c.debe - (g.res[c.k] ?? 0))} de ${rname(c.k)}.`, `You are ${fmt(c.debe - (g.res[c.k] ?? 0))} ${rname(c.k)} short.`);
  g.res[c.k] -= c.debe;
  c.debe = 0;
  const notes = cierra(g, c);
  for (const t of notes) log(g, 'sistema', t);
  save();
  return null;
}

function cierra(g: GState, c: Credito): string[] {
  const p = pol(g);
  pol(g).creditos = creditos(g).filter((x) => x !== c);
  const limpio = c.impagos === 0;
  p.respect = Math.min(100, p.respect + 1); // pagar, aunque sea con retrasos, te honra
  p.memoria = [...(p.memoria ?? []), { turn: g.turn, t: `${c.synd}: crédito de ${fmt(c.prestado)} de ${rname(c.k)} devuelto`, como: limpio ? ('cumplida' as const) : ('tarde' as const) }].slice(-12);
  return [
    limpio
      ? L(`🤝 Crédito saldado con ${c.synd}: ${fmt(c.prestado)} de ${rname(c.k)} devueltos sin faltar una cuota (+1 de Respeto).`, `🤝 Credit settled with ${c.synd}: ${fmt(c.prestado)} ${rname(c.k)} repaid without missing an installment (+1 Respect).`)
      : L(`🤝 Crédito saldado con ${c.synd}, aunque con retrasos: pagaste lo que debías y eso te honra (+1 de Respeto).`, `🤝 Credit settled with ${c.synd}, with some delays: you paid what you owed and that honours you (+1 Respect).`),
  ];
}

/** Fin de jornada (después de producir): cada crédito cobra su cuota de tu reserva. */
export function creditosTurn(g: GState): string[] {
  const notes: string[] = [];
  const p = pol(g);
  for (const c of [...creditos(g)]) {
    const want = Math.min(c.cuota, c.debe);
    const paid = Math.max(0, Math.min(want, Math.floor(g.res[c.k] ?? 0)));
    g.res[c.k] = (g.res[c.k] ?? 0) - paid;
    c.debe -= paid;
    if (c.debe <= 0) {
      notes.push(...cierra(g, c));
      continue;
    }
    if (paid < want) {
      c.impagos++;
      p.respect = Math.max(0, p.respect - 1);
      if (c.impagos >= IMPAGOS_MAX) {
        pol(g).creditos = creditos(g).filter((x) => x !== c);
        p.respect = Math.max(0, p.respect - 5);
        p.memoria = [...(p.memoria ?? []), { turn: g.turn, t: `${c.synd}: crédito de ${fmt(c.prestado)} de ${rname(c.k)} sin devolver`, como: 'rota' as const }].slice(-12);
        notes.push(L(`⛓ ${c.synd} da por roto tu crédito de ${rname(c.k)}: ${IMPAGOS_MAX} jornadas sin cuota. Se olvidan de los ${fmt(c.debe)} que faltaban, pero no de ti (−5 de Respeto).`, `⛓ ${c.synd} declares your ${rname(c.k)} credit broken: ${IMPAGOS_MAX} days without payment. They forget the ${fmt(c.debe)} still owed, but not you (−5 Respect).`));
      } else notes.push(L(`🤝 No llega para la cuota de ${rname(c.k)} a ${c.synd} (${fmt(paid)} de ${fmt(want)}): −1 de Respeto. ${IMPAGOS_MAX - c.impagos} impago(s) más y lo dan por roto.`, `🤝 Not enough for the ${rname(c.k)} installment to ${c.synd} (${fmt(paid)} of ${fmt(want)}): −1 Respect. ${IMPAGOS_MAX - c.impagos} more miss(es) and they call it broken.`));
    }
  }
  return notes;
}
