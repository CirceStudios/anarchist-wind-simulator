// 🤝 CONVOYES A LOS ALIADOS
// Un convoy puede unir un sector tuyo con un sistema de un aliado: la Llama Negra de Vhorska o un rival con quien tengas
// tratado de comercio o alianza. Al fijar la ruta se abre una negociación y el aliado tiene que aprobar el trato. Después
// comercia solo: a la ida le lleva lo que ella pide (lo que a ti te sobra de lo que a ella le falta) y a la vuelta trae lo
// que ella da (lo que a ella le sobra y a ti te falta), con la proporción pactada. Si la relación se rompe, el convoy para.
import { unlocked } from './tecnologia';
import { L } from '../../i18n';
import { bagText, galaxy, GLOBAL_RES, gstate, log, ownerOf, save, stockOf, type GRes, type GState } from './estado';
import { capOf, putAt, spareOf, takeAt, wantOf } from './economia';
import { cargoCap, fleetById, pathFor, type Fleet } from './flotas';
import { dip, LEADER, RIVALS, type Rival } from './diplomacia';
import { completeMilestone } from './hitosCirce';
import { llamaLeader, llamaName, persona as vhorskaPersona, st as llamaSt } from './llama';

type Bag = Partial<Record<GRes, number>>;
export type Ally = 'llama' | Rival;
export interface Deal {
  ratio: number; // valor que te devuelve por cada punto de valor que le llevas
  ok: boolean; // aprobado por el aliado
  msg?: string; // su última palabra en la negociación
  asked?: boolean; // ya pediste más una vez en esta negociación
  trips?: number; // viajes completados
  perm?: number; // 🤝 tratado permanente (Carta de Autonomía): ratio de partida; mejora un 2 % por viaje hasta +15 %
}
export const PERM_STEP = 0.02;
export const PERM_MAX = 0.15;

/** Lo que pide cada aliado (le falta) y lo que da (le sobra). */
export const ALLY_TRADE: Record<Ally, { needs: GRes[]; spares: GRes[] }> = {
  llama: { needs: ['alimentos', 'agua', 'bienes', 'diamantes'], spares: ['armas', 'explosivos', 'materia', 'ceramita'] },
  imperio: { needs: ['diamantes', 'materia', 'bienes', 'agua'], spares: ['ceramita', 'armas', 'alimentos'] },
  tau: { needs: ['ceramita', 'alimentos', 'agua'], spares: ['materia', 'diamantes', 'bienes'] },
  orkos: { needs: ['alimentos', 'agua', 'bienes'], spares: ['armas', 'explosivos', 'ceramita'] },
};
/** Valor de cada unidad (lo raro vale el triple). */
export const unitValue = (k: GRes) => (k === 'diamantes' || k === 'adamantium' || k === 'materia' ? 3 : k === 'oro' ? 1.5 : 1);
const bagValue = (b: Bag) => Object.entries(b).reduce((a, [k, v]) => a + (v ?? 0) * unitValue(k as GRes), 0);

export const allyName = (a: Ally) => (a === 'llama' ? llamaName() : { imperio: L('el Imperio', 'the Imperium'), tau: L('los t’au', 'the T’au'), orkos: L('los orkos', 'the Orks') }[a]);
export const allyLeader = (a: Ally) => (a === 'llama' ? llamaLeader() : LEADER[a].name);
/** ¿De qué aliado es este sistema? (null si no es de ninguno con quien se pueda comerciar) */
export function allyOf(g: GState, sys: string): Ally | null {
  const o = ownerOf(g, sys);
  if (o === 'llama') return 'llama';
  if ((RIVALS as string[]).includes(o)) {
    const t = dip(g).rel[o as Rival].treaty;
    return t === 'comercio' || t === 'alianza' ? (o as Rival) : null;
  }
  return null;
}
/** Simpatía del aliado (0–100). */
export const allyFavor = (g: GState, a: Ally) => (a === 'llama' ? (llamaSt(g).favor ?? 50) : (dip(g).rel[a].att + 100) / 2);
/** Lo que el aliado acepta de entrada: con más simpatía, mejor proporción. */
export const fairRatio = (g: GState, a: Ally) => Math.round((0.8 + (0.4 * allyFavor(g, a)) / 100 + (a !== 'llama' && dip(g).rel[a].treaty === 'alianza' ? 0.05 : 0)) * 100) / 100;
const nudge = (g: GState, a: Ally, n: number) => {
  if (a === 'llama') llamaSt(g).favor = Math.max(0, Math.min(100, (llamaSt(g).favor ?? 50) + n));
  else dip(g).rel[a].att = Math.max(-100, Math.min(100, dip(g).rel[a].att + n));
};

/** Lo que el convoy le llevaría ahora desde tu sector (lo que a ti te sobra de lo que a ella le falta). */
export function giveNow(g: GState, f: Fleet, a: Ally, from: string): Bag {
  const cap = cargoCap(f);
  const avail: Bag = {};
  for (const k of ALLY_TRADE[a].needs) {
    if (GLOBAL_RES.includes(k)) continue;
    const n = Math.floor(spareOf(g, from, k));
    if (n > 0) avail[k] = n;
  }
  const tot = Object.values(avail).reduce((x, v) => x + (v ?? 0), 0);
  const kk = Math.min(1, cap / Math.max(1, tot));
  const out: Bag = {};
  for (const [k, v] of Object.entries(avail)) {
    const n = Math.floor((v ?? 0) * kk);
    if (n > 0) out[k as GRes] = n;
  }
  return out;
}
/** Lo que ella devuelve por un valor dado (lo que a ella le sobra y a tu sector le falta). */
export function takeFor(g: GState, f: Fleet, a: Ally, to: string, value: number): Bag {
  const sp = ALLY_TRADE[a].spares;
  const want = (k: GRes) => Math.max(0, (to === galaxy(g).home ? capOf(g, to) : wantOf(g, to, k)) - (stockOf(g, to)[k] ?? 0));
  let w = sp.map((k) => want(k));
  if (!w.some((x) => x > 0)) w = sp.map(() => 1);
  const sw = w.reduce((x, y) => x + y, 0);
  const out: Bag = {};
  let units = 0;
  sp.forEach((k, i) => {
    const n = Math.floor((value * (w[i] / sw)) / unitValue(k));
    if (n > 0) ((out[k] = n), (units += n));
  });
  // no cabe más de lo que lleva la bodega
  const kk = Math.min(1, cargoCap(f) / Math.max(1, units));
  if (kk < 1) for (const k of Object.keys(out) as GRes[]) out[k] = Math.floor((out[k] ?? 0) * kk);
  return out;
}
/** Vista previa del trato de un viaje (para la negociación). */
export function preview(g: GState, f: Fleet): { give: Bag; take: Bag } | null {
  const c = f.convoy;
  if (!c?.ally) return null;
  const give = giveNow(g, f, c.ally, c.a);
  const ratio = c.deal?.ratio ?? fairRatio(g, c.ally);
  return { give, take: takeFor(g, f, c.ally, c.a, bagValue(give) * ratio) };
}

/** Fija una ruta de convoy entre un sector tuyo y un sistema aliado: queda parado hasta que el aliado apruebe el trato. */
export function allyConvoyBlock(g: GState, f: Fleet, a: string, b: string): string | null {
  if (!cargoCap(f)) return L('Hace falta al menos un carguero.', 'At least one freighter is required.');
  if (ownerOf(g, a) !== 'anarquia') return L('El convoy sale de un sector tuyo.', 'The convoy must leave from one of your sectors.');
  if (!allyOf(g, b)) return L('Ese sistema no es de un aliado: la Llama Negra o un rival con tratado de comercio o alianza.', 'That system does not belong to an ally: the Black Flame or a rival with a trade or alliance treaty.');
  if (!pathFor(g, f, a) && f.at !== a) return L('No hay ruta hasta tu sector.', 'No route to your sector.');
  return null;
}
export function setAllyConvoy(id: string, a: string, b: string): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const f = fleetById(g, id);
  if (!f) return L('Esa flota ya no existe.', 'That fleet no longer exists.');
  const why = allyConvoyBlock(g, f, a, b);
  if (why) return why;
  const ally = allyOf(g, b)!;
  // 🤝 Tratado comercial permanente (Carta de Autonomía, Gobierno II): aprobado al momento, sin negociar
  if (unlocked(g, 'nuevo:tratado_permanente')) {
    const r = fairRatio(g, ally);
    f.convoy = { a, b, ally, deal: { ratio: r, ok: true, perm: r, msg: L(`${allyLeader(ally)} firma el tratado permanente sin discutir.`, `${allyLeader(ally)} signs the permanent treaty without argument.`) } };
    f.wait = undefined;
    f.path = f.at === a ? (pathFor(g, f, b) ?? []) : (pathFor(g, f, a) ?? []);
    save();
    return null;
  }
  f.convoy = { a, b, ally, deal: { ratio: fairRatio(g, ally), ok: false } };
  f.path = [];
  f.wait = L('negociando el trato', 'negotiating the deal');
  save();
  return null;
}

/** Tu respuesta en la negociación: proponer el trato tal cual, pedir más (arriesgado) u ofrecer más (sube su simpatía). */
export function negotiate(id: string, how: 'proponer' | 'pedir' | 'ofrecer'): { ok: boolean; text: string } {
  const g = gstate();
  const f = g && fleetById(g, id);
  const c = f?.convoy;
  if (!g || !f || !c?.ally || !c.deal) return { ok: false, text: L('No hay trato que negociar.', 'No deal to negotiate.') };
  const a = c.ally;
  const fair = fairRatio(g, a);
  const fav = allyFavor(g, a);
  const d = c.deal;
  if (how === 'pedir') {
    if (d.asked) return { ok: false, text: L('Ya le has apretado una vez. No tientes a la suerte.', 'You already pushed once. Do not press your luck.') };
    d.asked = true;
    // acepta un 20 % más si te aprecia de verdad; si no, se ofende un poco y mantiene su oferta
    if (fav >= 65) {
      d.ratio = Math.round(fair * 1.2 * 100) / 100;
      d.ok = true;
    } else {
      nudge(g, a, -2);
      d.ratio = fair;
      d.ok = false;
      save();
      return { ok: false, text: L(`${allyLeader(a)} rechaza la contraoferta y mantiene su oferta. (−2 de simpatía)`, `${allyLeader(a)} rejects the counteroffer and keeps the original offer. (−2 favour)`) };
    }
  } else if (how === 'ofrecer') {
    d.ratio = Math.round(fair * 0.85 * 100) / 100;
    d.ok = true;
    nudge(g, a, 4);
  } else {
    d.ratio = fair;
    d.ok = true;
  }
  f.wait = undefined;
  f.path = f.at === c.a ? [] : (pathFor(g, f, c.a) ?? []);
  log(g, 'flota', L(`🤝 Trato de convoy con ${allyName(a)}: ${f.name} comerciará entre ${galaxy(g).byId[c.a].name} y ${galaxy(g).byId[c.b].name}.`, `🤝 Convoy deal with ${allyName(a)}: ${f.name} will trade between ${galaxy(g).byId[c.a].name} and ${galaxy(g).byId[c.b].name}.`));
  save();
  return { ok: true, text: L(`${allyLeader(a)} aprueba el trato.`, `${allyLeader(a)} approves the deal.`) };
}

/** Un paso del convoy aliado (lo llama el turno de flotas cuando el convoy está en un extremo y sin ruta). */
export function allyConvoyStep(g: GState, f: Fleet, notes: string[]): void {
  const c = f.convoy;
  if (!c?.ally || !c.deal) return;
  const gal = galaxy(g);
  if (!c.deal.ok) {
    f.path = [];
    f.wait = L('negociando el trato', 'negotiating the deal');
    return;
  }
  // si el sistema ya no es de ese aliado (o se rompe el tratado), el trato se cae
  if (allyOf(g, c.b) !== c.ally || ownerOf(g, c.a) !== 'anarquia') {
    notes.push(L(`🤝 El trato del convoy ${f.name} con ${allyName(c.ally)} se rompe: ya no hay con quién comerciar. El convoy se detiene.`, `🤝 Convoy ${f.name}'s deal with ${allyName(c.ally)} falls through: no one left to trade with. The convoy stops.`));
    f.convoy = undefined;
    f.path = [];
    return;
  }
  const here = f.at === c.a ? c.a : f.at === c.b ? c.b : null;
  if (!here) {
    f.path = pathFor(g, f, c.a) ?? [];
    return;
  }
  if (here === c.a) {
    // en tu sector: descarga lo que ella te dio y carga lo que ella pide
    const got: Bag = {};
    let lost = 0;
    for (const [k, v] of Object.entries(f.cargo)) {
      if (!v) continue;
      got[k as GRes] = v;
      lost += putAt(g, here, k as GRes, v);
    }
    if (Object.keys(got).length) notes.push(L(`🤝 El convoy ${f.name} vuelve de ${allyName(c.ally)} y descarga ${bagText(got)} en ${gal.byId[here].name}.${lost ? ` No caben ${lost}: faltan silos.` : ''}`, `🤝 Convoy ${f.name} returns from ${allyName(c.ally)} and unloads ${bagText(got)} at ${gal.byId[here].name}.${lost ? ` ${lost} lost: not enough silos.` : ''}`));
    f.cargo = {};
    const give = giveNow(g, f, c.ally, here);
    for (const [k, v] of Object.entries(give)) {
      const miss = takeAt(g, here, k as GRes, v ?? 0);
      f.cargo[k as GRes] = (v ?? 0) - miss;
    }
    f.path = pathFor(g, f, c.b) ?? [];
    return;
  }
  // en el sistema aliado: entrega y carga lo que ella da a cambio
  const delivered = { ...f.cargo };
  const value = bagValue(delivered);
  f.cargo = takeFor(g, f, c.ally, c.a, value * c.deal.ratio);
  c.deal.trips = (c.deal.trips ?? 0) + 1;
  if (c.deal.perm) c.deal.ratio = Math.round(Math.min(c.deal.perm + PERM_MAX, c.deal.ratio + PERM_STEP) * 100) / 100;
  if (value > 0) {
    completeMilestone(g, c.operation, here);
    nudge(g, c.ally, 1); // el comercio acerca
    notes.push(
      value > 0
        ? L(`🤝 El convoy ${f.name} entrega ${bagText(delivered)} a ${allyName(c.ally)} y vuelve con ${bagText(f.cargo) || 'las bodegas vacías'}.`, `🤝 Convoy ${f.name} delivers ${bagText(delivered)} to ${allyName(c.ally)} and heads back with ${bagText(f.cargo) || 'empty holds'}.`)
        : '',
    );
  } else notes.push(L(`🤝 El convoy ${f.name} llega a ${allyName(c.ally)} sin nada que le haga falta: vuelve vacío.`, `🤝 Convoy ${f.name} reaches ${allyName(c.ally)} with nothing they need: it heads back empty.`));
  f.path = pathFor(g, f, c.a) ?? [];
}

/** DeepSeek pone voz al aliado en la negociación (una frase); si no responde, una de reserva. */
export async function allyVoice(a: Ally, give: Bag, take: Bag, ratio: number, fair: number): Promise<string> {
  const fb = a === 'llama' ? L('«Trae lo que te pido, Rey, y mis forjas te pagarán en fuego.»', '"Bring what I ask, King, and my forges will pay you in fire."') : L('«Los números cuadran. De momento.»', '"The numbers add up. For now."');
  try {
    const who = a === 'llama' ? vhorskaPersona() : `${L('Eres', 'You are')} ${LEADER[a].name}, ${LEADER[a].title}. ${LEADER[a].persona}`;
    const r = await fetch('/api/cogitador', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system: `${who}\n${L('El Rey Anarquista te propone un convoy de comercio. Contesta en tu estilo, en una o dos frases (máximo 40 palabras), sobre ESTE trato. No menciones números exactos. Responde SOLO con JSON: {"texto":"..."}', 'The Anarchist King proposes a trade convoy. Answer in character in one or two sentences (40 words max) about THIS deal. No exact numbers. Respond ONLY with JSON: {"texto":"..."}')}`,
        user: JSON.stringify({ te_lleva: bagText(give), te_pide_a_cambio: bagText(take), justo: ratio <= fair ? L('es justo o generoso contigo', 'fair or generous to you') : L('te aprieta', 'squeezes you') }),
        max: 160,
      }),
      signal: AbortSignal.timeout(30000),
    });
    const d = (await r.json()) as { content?: string };
    const t = r.ok && d.content ? String((JSON.parse(d.content) as { texto?: string }).texto ?? '').trim() : '';
    return t ? t.slice(0, 300) : fb;
  } catch {
    return fb;
  }
}
