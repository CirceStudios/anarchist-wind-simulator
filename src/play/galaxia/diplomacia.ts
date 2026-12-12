// 📡 DIPLOMACIA (fase G). Los líderes rivales te llaman por el comunicador y tú les llamas a ellos.
//  · Relación con cada facción: actitud (−100..100) y tratado (guerra → tregua → comercio → alianza).
//    El Imperio nunca pasa de tregua: odia al Caos. Los t'au y los orkos pueden ser aliados.
//  · La MECÁNICA es local y determinista (quién llama, qué propone, cuánto pide); DeepSeek pone la voz del líder,
//    escribe sus mensajes, contesta a lo que le digas y decide si acepta tus propuestas (con límites duros).
//  · Polly les da voz (Bombast, Austral, Grakkuz).
//  · Tratados: tregua = sus patrullas y defensas no te atacan; comercio = además, ingresos cada turno y sus rutas
//    no hacen saltar alarmas; alianza = además, visión compartida y te pasan sus intercepciones.
//  · Intriga entre IAs: las facciones también se relacionan entre ellas; a veces se coaligan contra ti o se desangran.
//  · Árboles de las facciones: cada vez que una facción sube de nivel tecnológico, DeepSeek elige su doctrina
//    (de una lista cerrada) según cómo luches tú.
import { L } from '../../i18n';
import { almaPrompt, almaResumen, aplicar, extraMsg, freshAlma, type Alma, type Tono } from '../alma/alma';
import { CAUDILLOS } from '../alma/fichas';
import { contextoRed, trasCharla } from '../alma/red';
import { CLOSE_PROMPT, freshBond, MEM_PROMPT, remember, settle, trivialPenalty, type Bond } from './vinculos';
import { FAC_NAME, galaxy, GRES, GRES_INFO, log, ownerOf, save, gstate, type GRes, type GState } from './estado';
import { ECO, x100 } from './escala';
import { personaBias, personaContext } from './agentes';
import { emp } from './empireo';

type Bag = Partial<Record<GRes, number>>;
export type Rival = 'imperio' | 'tau' | 'orkos';
export const RIVALS: Rival[] = ['imperio', 'tau', 'orkos'];
export type Treaty = 'guerra' | 'tregua' | 'comercio' | 'alianza';
export const TREATIES: Treaty[] = ['guerra', 'tregua', 'comercio', 'alianza'];
const ti = (nEs: string, nEn: string, color: string, tEs: string, tEn: string) => ({
  get name() {
    return L(nEs, nEn);
  },
  color,
  get text() {
    return L(tEs, tEn);
  },
});
export const TREATY_INFO: Record<Treaty, { name: string; color: string; text: string }> = {
  guerra: ti('Guerra', 'War', '#ef4444', 'Sus patrullas y defensas te atacan.', 'Their patrols and defenses attack you.'),
  tregua: ti('Pacto de no agresión', 'Non-aggression pact', '#facc15', 'Sus patrullas y defensas orbitales no te atacan (ni tú a ellos).', 'Their patrols and orbital defenses hold fire (and yours too).'),
  comercio: ti('Comercio', 'Trade', '#4ade80', 'Tregua + ingresos cada turno + sus rutas no hacen saltar alarmas.', 'Truce + income every turn + their lanes raise no alarms.'),
  alianza: ti('Alianza', 'Alliance', '#38bdf8', 'Comercio + visión compartida de su territorio + te pasan lo que interceptan.', 'Trade + shared vision of their territory + shared intercepts.'),
};
export const MAX_TREATY: Record<Rival, Treaty> = { imperio: 'tregua', tau: 'alianza', orkos: 'alianza' };
export const LEADER: Record<Rival, { name: string; title: string; voice: 'bombast' | 'brandt' | 'austral' | 'grakkuz'; sign: string; color: string; persona: string }> = {
  imperio: {
    get name() {
      return L('Lord Gobernador Augustus Bombast', 'Lord Governor Augustus Bombast');
    },
    get title() {
      return L(
        'Lord Gobernador del sector, «el más grande que el sector ha visto jamás» (según él)',
        'Lord Governor of the sector, "the greatest the sector has ever seen" (according to him)',
      );
    },
    voice: 'bombast',
    sign: '🦅',
    color: '#E2B865',
    get persona() {
      return L(
        'Lord Gobernador imperial carismático, megalómano y caótico (sátira, nunca le des el nombre de nadie real). Lleva un peluquín dorado descomunal que llama «pelo bendecido de la Santa Terra» y un bigote que alguien le pintó a rotulador en el retrato oficial; si alguien lo menciona, se ofende muchísimo y amenaza con la Inquisición. Habla en superlativos («tremendo», «el mejor», «nadie ha visto nunca nada igual», «créeme»), se repite, se va por las ramas y vuelve a sí mismo. Pone motes humillantes a sus enemigos (al Rey Anarquista lo llama cosas como «el Pequeño Rey Pringado» o «el Rey de la Roca»). Presume de hacer «los mejores tratos de la historia del Imperio», pero exige siempre que el otro pague: diezmos, aranceles al comercio del vacío, y un Gran Muro del Vacío que según él pagarán los orkos. Declara victoria aunque pierda, culpa de todo a sus oficiales (su sufrida coronel Ilse Brandt le tapa los desastres), destituye a gente a gritos («¡Estás DESTITUIDO!») y lanza proclamas astropáticas en MAYÚSCULAS. Lo cubre todo de oro y de su propio nombre. Es devoto del Emperador sobre todo cuando le da votos: desprecia al Caos y jamás aceptará una alianza con herejes, pero una tregua puede venderla como «el mejor trato jamás hecho» si le hacen sentir ganador.',
        'Charismatic, megalomaniacal, chaotic Imperial Lord Governor (satire, never use any real person’s name). Wears an enormous golden toupee he calls "blessed hair of Holy Terra" and a marker-drawn mustache on his official portrait; mention it and he explodes with rage and threatens the Inquisition. Speaks in superlatives ("tremendous", "the very best", "nobody has ever seen anything like it", "believe me"), repeats himself, rambles, and brings everything back to himself. Gives insulting nicknames ("Little Loser King", "Rock King"). Brags about making "the greatest deals in the history of the Imperium", always demanding the other side pay: tithes, void tariffs, and a Great Void Wall he claims the Orks will pay for. Declares victory even in defeat, blames officers (his long-suffering Colonel Ilse Brandt covers up his disasters), fires people screaming ("You are FIRED!"), and issues astropathic decrees in ALL CAPS. Covers everything in gold and his own name. Devout to the Emperor mostly when it wins votes: despises Chaos and will NEVER ally with heretics, though he can sell a truce as "the greatest deal ever made" if flattered into feeling like the winner.',
      );
    },
  },
  tau: {
    get name() {
      return L('Comandante Fuego Austral', 'Commander Southern Fire');
    },
    get title() {
      return L("Comandante de la casta del Fuego, Imperio T'au", "Fire Caste Commander, T'au Empire");
    },
    voice: 'austral',
    sign: '◉',
    color: '#38bdf8',
    get persona() {
      return L(
        "Comandante t'au calculador y educado, convencido del Bien Supremo. Ve a los anarquistas como un arma útil contra el Imperio y como futuros súbditos a 'integrar'. Negocia con lógica, porcentajes y paciencia; desconfía del Caos y lo dice con cortesía.",
        "Calculating, polite T'au commander devoted to the Greater Good. Sees the anarchists as a useful weapon against the Imperium and future subjects to 'integrate'. Negotiates with logic, percentages, and patience; distrusts Chaos and says so courteously.",
      );
    },
  },
  orkos: {
    get name() {
      return L('Kaudillo Grakkuz', 'Warboss Grakkuz');
    },
    get title() {
      return L('Kaudillo del ¡Waaagh! de la zona muerta', 'Warboss of the Deadzone Waaagh!');
    },
    voice: 'grakkuz',
    sign: '☠',
    color: '#65a30d',
    get persona() {
      return L(
        "Kaudillo orko enorme y bruto. Habla en jerga orka en español ('¡WAAAGH!', 'loz umiez', 'chatarra', 'dientez' como dinero, 'ezo ez'), grita, se ríe de todo y respeta solo la fuerza y el botín. Una alianza para él es un 'pakto de zaqueo' contra los umiez del Imperio. Cambia de opinión rápido.",
        "Massive, brutal Ork Warboss. Speaks in Ork slang ('WAAAGH!', 'da umiez', 'scrap', 'teef' as money, 'datz right'), bellows, laughs at everything, and respects only strength and loot. To him an alliance is a 'lootin' pact' against the Imperium umiez. Changes his mind fast.",
      );
    },
  },
};
export type PKind = 'tregua' | 'comercio' | 'alianza' | 'tributo' | 'intercambio' | 'ultimatum' | 'informacion' | 'romper';
export const PKIND: Record<PKind, string> = {
  get tregua() {
    return L('Pacto de no agresión', 'Non-aggression pact');
  },
  get comercio() {
    return L('Derechos de comercio', 'Trade rights');
  },
  get alianza() {
    return L('Alianza', 'Alliance');
  },
  get tributo() {
    return L('Tributo', 'Tribute');
  },
  get intercambio() {
    return L('Intercambio', 'Trade Exchange');
  },
  get ultimatum() {
    return L('Ultimátum', 'Ultimatum');
  },
  get informacion() {
    return L('Venta de información', 'Intel Sale');
  },
  get romper() {
    return L('Ruptura', 'Break Treaty');
  },
};
export interface Proposal {
  kind: PKind;
  give: Bag; // lo que ofrecen ellos
  take: Bag; // lo que piden a cambio
}
export interface Msg {
  who: 'ellos' | 'tu';
  text: string;
  turn: number;
  new?: boolean; // te habló por su cuenta y aún no lo has leído
  tono?: Tono; // Turbopepino
  secreto?: string;
  voz?: string; // con marcas de voz
}
export interface Call {
  id: string;
  fac: Rival;
  turn: number;
  mine?: boolean; // llamada tuya
  p: Proposal;
  msgs: Msg[];
  state: 'pendiente' | 'aceptada' | 'rechazada' | 'expirada';
  replies: number;
}
export interface Intercept {
  turn: number;
  a: Rival;
  b: Rival;
  kind: 'coalicion' | 'guerra' | 'comercio' | 'rumor' | 'pacto' | 'paz';
  text?: string;
}
export type DocKind = 'blindaje' | 'escudos' | 'artilleria' | 'enjambre' | 'sigilo' | 'fortificacion';
export const DOC: Record<DocKind, string> = {
  get blindaje() {
    return L('+15 % de casco en sus naves', '+15% hull on their ships');
  },
  get escudos() {
    return L('+30 % de escudos en sus naves', '+30% shields on their ships');
  },
  get artilleria() {
    return L('+15 % de daño en sus naves', '+15% damage on their ships');
  },
  get enjambre() {
    return L('flotas un 20 % más numerosas', '20% larger fleets');
  },
  get sigilo() {
    return L('sus naves esquivan mejor (+6 %)', 'ships dodge better (+6%)');
  },
  get fortificacion() {
    return L('+2 de defensa orbital en sus sistemas', '+2 orbital defense in their systems');
  },
};
export interface Doctrine {
  fac: Rival;
  kind: DocKind;
  name: string;
  text: string;
  turn: number;
}
export interface Rel {
  att: number;
  treaty: Treaty;
  since: number;
  lastCall: number;
  contact: boolean;
  bond?: Bond; // cuanto más habláis, más pesa cada conversación (para bien o para mal)
  talk?: Msg[]; // charla libre, sin propuesta
  mem?: string[]; // lo que el Rey le ha contado de sí mismo
  lastTalk?: number; // turno de su última iniciativa al intercom
  closed?: number; // turno en que cortó la charla (no contesta hasta el siguiente)
  alma?: Alma; // Turbopepino: cómo se siente hacia el Rey y qué secretos le ha contado
}
export interface DipState {
  rel: Record<Rival, Rel>;
  calls: Call[];
  inter: Intercept[];
  docs: Doctrine[];
  docPending: Rival[];
  ai: Record<'imperio_tau' | 'imperio_orkos' | 'tau_orkos', number>; // cómo se llevan entre ellas (−100..100)
}
/** El alma del caudillo (se crea la primera vez, a partir de su actitud). */
export function almaDe(g: GState, f: Rival): Alma {
  const r = dip(g).rel[f];
  return (r.alma ??= freshAlma(Math.max(15, Math.min(85, 50 + r.att / 2))));
}
const BASE_ATT: Record<Rival, number> = { imperio: -60, tau: -25, orkos: -15 };
export function dip(g: GState): DipState {
  const x = g as GState & { dip?: DipState };
  x.dip ??= {
    rel: Object.fromEntries(RIVALS.map((f) => [f, { att: BASE_ATT[f], treaty: 'guerra', since: 1, lastCall: 0, contact: false }])) as Record<Rival, Rel>,
    calls: [],
    inter: [],
    docs: [],
    docPending: [],
    ai: { imperio_tau: -50, imperio_orkos: -60, tau_orkos: -30 },
  };
  return x.dip;
}
export const pairKey = (a: Rival, b: Rival) => [a, b].sort((x, y) => RIVALS.indexOf(x) - RIVALS.indexOf(y)).join('_') as keyof DipState['ai'];
export const treatyOf = (fac: string, g: GState | null = gstate()): Treaty => (g && (RIVALS as string[]).includes(fac) ? dip(g).rel[fac as Rival].treaty : 'guerra');
export const atPeace = (fac: string, g: GState | null = gstate()) => treatyOf(fac, g) !== 'guerra';
const lvl = (t: Treaty) => TREATIES.indexOf(t);
const clamp = (v: number, lo = -100, hi = 100) => Math.max(lo, Math.min(hi, Math.round(v)));

// ───────── efectos en otros módulos ─────────
/** Alarma que se ahorra una ruta gracias a un tratado con su dueño. */
export function laneEase(kind: string, g: GState | null = gstate()): number {
  if (!g) return 0;
  if (kind === 'esfera' && lvl(treatyOf('tau', g)) >= 2) return 3;
  if (kind === 'senda' && lvl(treatyOf('orkos', g)) >= 2) return 1;
  if (kind === 'imperial' && atPeace('imperio', g)) return 1;
  return 0;
}
/** Sistemas que te enseñan tus aliados. */
export function allyEyes(g: GState): string[] {
  const allies = RIVALS.filter((f) => treatyOf(f, g) === 'alianza');
  if (!allies.length) return [];
  return galaxy(g)
    .systems.filter((s) => allies.includes(ownerOf(g, s.id) as Rival))
    .map((s) => s.id);
}
export const docsOf = (fac: string, g: GState | null = gstate()): DocKind[] =>
  g
    ? dip(g)
        .docs.filter((d) => d.fac === fac)
        .map((d) => d.kind)
    : [];
export const fortBonus = (fac: string, g: GState | null = gstate()) => 2 * docsOf(fac, g).filter((k) => k === 'fortificacion').length;
export const swarmMult = (fac: string, g: GState | null = gstate()) => 1 + 0.2 * docsOf(fac, g).filter((k) => k === 'enjambre').length;
/** Si tienes tratado con esta facción, no se puede atacar sin romperlo antes. */
export const treatyBlock = (fac: string, g: GState | null = gstate()) =>
  atPeace(fac, g)
    ? L(
        `Tienes ${TREATY_INFO[treatyOf(fac, g)].name.toLowerCase()} con ${LEADER[fac as Rival].name}: rómpela antes desde el Comunicador.`,
        `You have a ${TREATY_INFO[treatyOf(fac, g)].name.toLowerCase()} with ${LEADER[fac as Rival].name}: break it first in Comms.`,
      )
    : null;

// ───────── utilidades ─────────
function hash(...xs: (string | number)[]) {
  let h = 2166136261;
  for (const x of xs) for (const ch of String(x)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
}
const bagText = (b: Bag) =>
  Object.entries(b)
    .filter(([, v]) => v)
    .map(([k, v]) => `${v} ${GRES_INFO[k as GRes].sign}`)
    .join(', ') || L('nada', 'nothing');
export { bagText as dipBag };
const canPay = (g: GState, b: Bag) => Object.entries(b).every(([k, v]) => g.res[k as GRes] >= (v ?? 0));
const pay = (g: GState, b: Bag, k = -1) => {
  for (const [r, v] of Object.entries(b)) g.res[r as GRes] = Math.max(0, g.res[r as GRes] + k * (v ?? 0));
};
const bagValue = (b: Bag) => Object.entries(b).reduce((a, [k, v]) => a + (v ?? 0) * (k === 'diamantes' || k === 'adamantium' || k === 'materia' ? 3 : k === 'oro' ? 1.5 : 1), 0);
export const TRADE: Record<Rival, Bag> = { imperio: x100({ oro: 2 }), tau: x100({ oro: 3, diamantes: 1 }), orkos: x100({ armas: 2, explosivos: 2 }) };

// ───────── turno ─────────
/** Fin de turno de la diplomacia: contacto, actitudes, comercio, llamadas, intriga y doctrinas. Determinista. */
export function dipTurn(g: GState): string[] {
  const notes: string[] = [];
  const d = dip(g);
  const known = new Set(Object.values(g.known));
  for (const f of RIVALS) {
    const r = d.rel[f];
    if (!r.contact && known.has(f)) {
      r.contact = true;
      r.lastCall = g.turn - 10; // primera llamada pronto
      notes.push(
        L(
          `📡 Primer contacto con ${LEADER[f].name} (${LEADER[f].title}). Sus canales están abiertos en el Comunicador.`,
          `📡 First contact with ${LEADER[f].name} (${LEADER[f].title}). Their channels are open in Comms.`,
        ),
      );
    }
    if (!r.contact) continue;
    // la actitud vuelve poco a poco a su carácter; la Amenaza enfurece al Imperio
    const base = BASE_ATT[f] + (r.treaty !== 'guerra' ? 25 : 0) - (f === 'imperio' ? Math.min(30, g.threat) : 0);
    r.att = clamp(r.att + Math.sign(base - r.att) * Math.min(2, Math.abs(base - r.att)));
    // comercio
    if (lvl(r.treaty) >= 2) {
      const k = r.treaty === 'alianza' ? 2 : 1;
      pay(g, Object.fromEntries(Object.entries(TRADE[f]).map(([x, v]) => [x, (v ?? 0) * k])) as Bag, 1);
    }
    // el Imperio no tolera una Amenaza enorme ni con tregua
    if (f === 'imperio' && r.treaty !== 'guerra' && g.threat >= 30) {
      r.treaty = 'guerra';
      r.since = g.turn;
      r.att = clamp(r.att - 30);
      notes.push(
        L(
          `🦅 ${LEADER.imperio.name} rompe la tregua: «Vuestra herejía ya es imposible de ignorar».`,
          `🦅 ${LEADER.imperio.name} breaks the truce: "Your heresy is now impossible to ignore."`,
        ),
      );
      log(g, 'imperio', L('El Imperio rompe la tregua.', 'The Imperium breaks the truce.'));
    }
    // llamadas sin contestar
    for (const c of d.calls) {
      if (c.fac !== f || c.state !== 'pendiente' || g.turn - c.turn < 5) continue;
      c.state = 'expirada';
      if (!c.mine) r.att = clamp(r.att - 6);
    }
    // ¿llama este turno?
    const pend = d.calls.some((c) => c.fac === f && c.state === 'pendiente');
    if (!pend && g.turn - r.lastCall >= 14 && hash(g.seed, g.turn, f) % 100 < 30) {
      const c = newCall(g, f);
      d.calls.push(c);
      r.lastCall = g.turn;
      notes.push(L(`📡 Llamada entrante: ${LEADER[f].name} (${PKIND[c.p.kind].toLowerCase()}).`, `📡 Incoming hail: ${LEADER[f].name} (${PKIND[c.p.kind].toLowerCase()}).`));
    }
  }
  d.calls = d.calls.slice(-60);
  // intriga entre IAs, cada 10 turnos
  if (g.turn % 10 === 5) notes.push(...intrigue(g));
  // doctrinas pendientes (las decide DeepSeek después del turno)
  const e = emp(g);
  for (const f of RIVALS) if (e.foe[f] > d.docs.filter((x) => x.fac === f).length + d.docPending.filter((x) => x === f).length) d.docPending.push(f);
  return notes;
}

/** Embajada que manda el Consejo de un imperio (fase D4): llamada con la propuesta que él elige. */
export function embassyCall(g: GState, f: Rival, kind: PKind): Call | null {
  const d = dip(g);
  if (!d.rel[f].contact || d.calls.some((c) => c.fac === f && c.state === 'pendiente')) return null;
  const c = newCall(g, f, kind);
  d.calls.push(c);
  d.rel[f].lastCall = g.turn;
  return c;
}
function newCall(g: GState, f: Rival, force?: PKind): Call {
  const r = dip(g).rel[f];
  const h = hash(g.seed, g.turn, f, 'call');
  const rich = GRES.filter((k) => (g.res[k] ?? 0) >= 30 * ECO);
  const want = (n: number): Bag => {
    const k = rich.length ? rich[h % rich.length] : 'oro';
    return { [k]: Math.max(5 * ECO, Math.min(40 * ECO, Math.round((g.res[k] ?? 0) * 0.25 * n))) };
  };
  let p: Proposal;
  const next = TREATIES[lvl(r.treaty) + 1] as Treaty | undefined;
  const canUp = next && lvl(next) <= lvl(MAX_TREATY[f]);
  if (force === 'ultimatum') p = { kind: 'ultimatum', give: {}, take: want(1.4) };
  else if (force === 'tributo') p = { kind: 'tributo', give: {}, take: want(1) };
  else if (force && force !== 'intercambio' && force !== 'informacion' && force !== 'romper') p = { kind: force, give: {}, take: force === 'tregua' ? want(0.6) : {} };
  else if (f === 'imperio' && g.threat >= 18 && r.treaty === 'guerra') p = { kind: 'ultimatum', give: {}, take: want(1.4) };
  else if (r.att <= -45 && r.treaty !== 'guerra') p = { kind: 'tributo', give: {}, take: want(1) };
  else if (canUp && r.att >= (next === 'tregua' ? -50 : next === 'comercio' ? -15 : 20)) p = { kind: next as PKind, give: {}, take: next === 'tregua' ? want(0.6) : {} };
  else if (h % 3 === 0) p = { kind: 'informacion', give: {}, take: { oro: (10 + (h % 15)) * ECO } };
  else {
    const offer = x100(f === 'orkos' ? { armas: 10 + (h % 10) } : f === 'tau' ? { diamantes: 3 + (h % 4) } : { ceramita: 15 + (h % 10) });
    p = { kind: 'intercambio', give: offer, take: want(0.8) };
  }
  return { id: `c${g.turn}-${f}`, fac: f, turn: g.turn, p, msgs: [], state: 'pendiente', replies: 0 };
}

function intrigue(g: GState): string[] {
  const d = dip(g);
  const notes: string[] = [];
  const pairs: [Rival, Rival][] = [
    ['imperio', 'tau'],
    ['imperio', 'orkos'],
    ['tau', 'orkos'],
  ];
  const [a, b] = pairs[hash(g.seed, g.turn, 'intriga') % 3];
  const k = pairKey(a, b);
  // te odian los dos y estás creciendo: se acercan; si uno es tu aliado, el otro desconfía de él
  const hateYou = d.rel[a].treaty === 'guerra' && d.rel[b].treaty === 'guerra';
  const allyA = lvl(d.rel[a].treaty) >= 3;
  const allyB = lvl(d.rel[b].treaty) >= 3;
  d.ai[k] = clamp(d.ai[k] + (hateYou ? 6 + Math.min(10, g.threat / 3) : -4) - (allyA || allyB ? 12 : 0) + ((hash(g.seed, g.turn, k) % 11) - 5));
  let kind: Intercept['kind'] = 'rumor';
  if (d.ai[k] >= 25 && hateYou) {
    kind = 'coalicion';
    g.threat += 3;
    notes.push(
      L(
        `⚠ Tus augures captan tráfico cifrado entre ${LEADER[a].name} y ${LEADER[b].name}. Algo traman contra ti (+3 Amenaza).`,
        `⚠ Your augurs pick up encrypted traffic between ${LEADER[a].name} and ${LEADER[b].name}. They are plotting against you (+3 Threat).`,
      ),
    );
  } else if (d.ai[k] <= -55) {
    kind = 'guerra';
    // se desangran en la frontera: cada uno pierde su patrulla más débil
    const x = g as GState & { fl?: { patrols: { fac: string; str: number }[] } };
    if (x.fl)
      for (const f of [a, b]) {
        const ps = x.fl.patrols.filter((p) => p.fac === f).sort((p, q) => p.str - q.str);
        if (ps.length > 1) x.fl.patrols = x.fl.patrols.filter((p) => p !== ps[0]);
      }
    notes.push(
      L(
        `⚔ ${a === 'imperio' ? 'El Imperio' : a === 'tau' ? "Los t'au" : 'Los orkos'} y ${b === 'imperio' ? 'el Imperio' : b === 'tau' ? "los t'au" : 'los orkos'} se desangran en su frontera: menos patrullas para ti.`,
        `⚔ ${FAC_NAME[a]} and ${FAC_NAME[b]} bleed each other on their border: fewer patrols for you.`,
      ),
    );
    d.ai[k] = clamp(d.ai[k] + 15);
  } else if (d.ai[k] >= 10) kind = 'comercio';
  d.inter = [...d.inter, { turn: g.turn, a, b, kind }].slice(-30);
  return notes;
}
/** ¿Puedes leer esta intercepción? Si eres aliado o socio comercial de alguno, o pagando conocimiento. */
export const canRead = (g: GState, i: Intercept) => lvl(dip(g).rel[i.a].treaty) >= 2 || lvl(dip(g).rel[i.b].treaty) >= 2 || !!i.text;
export const DECIPHER_COST = 15;

// ───────── DeepSeek ─────────
async function ask(system: string, user: unknown, max = 600): Promise<Record<string, unknown> | null> {
  try {
    const r = await fetch('/api/cogitador', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ system, user: JSON.stringify(user), max }),
      signal: AbortSignal.timeout(60000),
    });
    const d = (await r.json()) as { content?: string };
    return r.ok && d.content ? (JSON.parse(d.content) as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
const clip = (s: unknown, n: number) =>
  String(s ?? '')
    .trim()
    .slice(0, n);
const core = () =>
  L(
    `Estás en Warhammer 40.000, en una galaxia de la Gran Cruzada de The Anarchist Wind: Marines del Caos anarquistas (su líder es «el Rey Anarquista») que liberan mundos del Imperio, los t'au y los orkos, y dejan que los pueblos elijan. Hablas por un comunicador de largo alcance. Mensajes breves (2 a 4 frases), con personalidad fuerte, en español, sin nombres de personas reales.`,
    `You are in Warhammer 40,000, in the Great Crusade of The Anarchist Wind: anarchist Chaos Space Marines (led by "the Anarchist King") who liberate worlds from the Imperium, the T'au, and the Orks and let peoples choose. You speak over long-range comms. Keep messages brief (2 to 4 sentences), strongly in-character, in English, with no real-world names.`,
  );
function context(g: GState, f: Rival) {
  const r = dip(g).rel[f];
  return {
    tu_personaje: { nombre: LEADER[f].name, cargo: LEADER[f].title, caracter: LEADER[f].persona, en_esta_partida: personaContext(g, f) },
    relacion: { actitud: r.att, tratado: r.treaty, maximo_tratado_posible: MAX_TREATY[f] },
    estado_anarquista: {
      turno: g.turn,
      amenaza: g.threat,
      sistemas: galaxy(g).systems.filter((s) => ownerOf(g, s.id) === 'anarquia').length,
      recursos: Object.fromEntries(GRES.map((k) => [k, g.res[k]])),
    },
    otras_facciones: RIVALS.filter((x) => x !== f).map((x) => ({ faccion: x, tratado_con_anarquistas: dip(g).rel[x].treaty })),
    historial_reciente: dip(g)
      .calls.filter((c) => c.fac === f)
      .slice(-3)
      .map((c) => ({ propuesta: c.p.kind, resultado: c.state, mensajes: c.msgs.slice(-4).map((m) => `${m.who === 'tu' ? L('Rey', 'King') : L('Tú', 'You')}: ${m.text}`) })),
  };
}
const propText = (p: Proposal) =>
  `${PKIND[p.kind]}${bagValue(p.give) ? ` · ${L('ofrece', 'offers')} ${bagText(p.give)}` : ''}${bagValue(p.take) ? ` · ${L('pide', 'asks')} ${bagText(p.take)}` : ''}`;

/** DeepSeek escribe el mensaje de una llamada entrante (si aún no lo tiene). */
export async function writeCall(id: string): Promise<string | null> {
  const g0 = gstate();
  const c0 = g0 && dip(g0).calls.find((c) => c.id === id);
  if (!g0 || !c0 || c0.msgs.length) return null;
  const r = await ask(
    L(
      `${core()}\nTú eres ${LEADER[c0.fac].name}. Abres una llamada al Rey Anarquista para hacerle ESTA propuesta (no la cambies): ${propText(c0.p)}. Explica qué quieres y por qué, en tu estilo. Si es un ultimátum o un tributo, amenaza; si es una venta de información, insinúa lo que sabes sin decirlo.\nResponde SOLO con JSON: {"mensaje":"..."}`,
      `${core()}\nYou are ${LEADER[c0.fac].name}. You open a hail to the Anarchist King to make THIS proposal (do not alter it): ${propText(c0.p)}. Explain what you want and why, in character. If it is an ultimatum or tribute, threaten; if it is an intel sale, hint at what you know without giving it away.\nRespond ONLY with JSON (keep JSON key in Spanish): {"mensaje":"..."}`,
    ),
    context(g0, c0.fac),
  );
  const g = gstate();
  const c = g && dip(g).calls.find((x) => x.id === id);
  if (!g || !c || c.msgs.length) return null;
  const fb: Record<PKind, string> = {
    tregua: L('Os propongo un alto el fuego. No por simpatía: por aritmética.', 'I propose a ceasefire. Not out of sympathy — out of arithmetic.'),
    comercio: L('Mis cargueros pueden cruzar vuestras rutas y los vuestros las mías. Todos ganamos.', 'My freighters can cross your lanes and yours mine. Everyone profits.'),
    alianza: L('Tenemos un enemigo común. Luchemos juntos mientras dure.', 'We share a common enemy. Let us fight together while it lasts.'),
    tributo: L('Vuestra paz tiene un precio. Pagadlo.', 'Your peace has a price. Pay it.'),
    intercambio: L('Tengo algo que necesitáis. Vos tenéis algo que necesito.', 'I have something you need. You have something I need.'),
    ultimatum: L('Pagad, o vuestros mundos arderán. No habrá segunda llamada.', 'Pay, or your worlds burn. There will be no second hail.'),
    informacion: L('Sé cosas de vuestros vecinos que os interesan. Por un precio.', 'I know things about your neighbors that concern you. For a price.'),
    romper: L('Se acabó.', 'It is over.'),
  };
  c.msgs.push({ who: 'ellos', text: clip(r?.mensaje, 700) || fb[c.p.kind], turn: g.turn });
  save();
  return c.msgs[0].text;
}

/** Contestas con tus palabras. DeepSeek responde en personaje; puede cambiar la actitud y retocar las condiciones. */
export async function reply(id: string, text: string): Promise<string | null> {
  const g0 = gstate();
  const c0 = g0 && dip(g0).calls.find((c) => c.id === id);
  if (!g0 || !c0 || c0.state !== 'pendiente') return null;
  if (c0.replies >= 3) return null;
  c0.msgs.push({ who: 'tu', text: clip(text, 500), turn: g0.turn });
  c0.replies += 1;
  save();
  const r = await ask(
    L(
      `${core()}\nTú eres ${LEADER[c0.fac].name}. Estás negociando: ${propText(c0.p)}. El Rey Anarquista te acaba de contestar. Responde en tu estilo. Puedes ablandarte (si te convence, te halaga con inteligencia o te ofrece algo) o endurecerte (si te insulta o te amenaza sin fuerza). Puedes ajustar lo que pides o lo que ofreces como mucho un 50 %. Si te cuenta algo nuevo de sí mismo, resúmelo en "recuerdo".\nResponde SOLO con JSON: {"mensaje":"...","recuerdo":"","actitud":número entre -15 y 15,"pide":{"recurso":cantidad},"ofrece":{"recurso":cantidad}}  (recursos posibles: ${GRES.join(', ')}; omite pide/ofrece si no cambian)`,
      `${core()}\nYou are ${LEADER[c0.fac].name}. You are negotiating: ${propText(c0.p)}. The Anarchist King just replied. Answer in character. You may soften (if persuaded, cleverly flattered, or offered something) or harden (if insulted or weakly threatened). You may adjust what you ask or offer by at most 50%. If he shares something new about himself, summarize it in "recuerdo".\nRespond ONLY with JSON (keep JSON keys in Spanish, write "mensaje" and "recuerdo" in English): {"mensaje":"...","recuerdo":"","actitud":number between -15 and 15,"pide":{"resource":amount},"ofrece":{"resource":amount}}  (valid resources: ${GRES.join(', ')}; omit pide/ofrece if unchanged)`,
    ),
    { ...context(g0, c0.fac), lo_que_sabes_del_rey: dip(g0).rel[c0.fac].mem ?? [], mensaje_del_rey: text },
  );
  const g = gstate();
  const c = g && dip(g).calls.find((x) => x.id === id);
  if (!g || !c) return null;
  const rel = dip(g).rel[c.fac];
  const pen = trivialPenalty((rel.bond ??= freshBond()), text, g.turn);
  rel.att = clamp(rel.att + settle(rel.bond, (Number(r?.actitud) || 0) + pen.pen * 3, 15));
  rel.mem = remember(rel.mem, r?.recuerdo);
  const adj = (old: Bag, nu: unknown): Bag => {
    if (!nu || typeof nu !== 'object') return old;
    const out: Bag = {};
    for (const k of GRES) {
      const o = old[k] ?? 0;
      const v = Number((nu as Record<string, unknown>)[k]);
      if (o && Number.isFinite(v)) out[k] = Math.max(Math.ceil(o * 0.5), Math.min(Math.ceil(o * 1.5), Math.round(v)));
      else if (o) out[k] = o;
    }
    return out;
  };
  c.p = { ...c.p, take: adj(c.p.take, r?.pide), give: adj(c.p.give, r?.ofrece) };
  const t = clip(r?.mensaje, 700) || L('…la señal se corta un momento. «Repetid eso.»', '…signal breaks for a moment. "Say that again."');
  c.msgs.push({ who: 'ellos', text: t, turn: g.turn });
  save();
  return t;
}

/** Charla libre con un caudillo, sin propuesta: te juzga y la relación se ahonda (para bien o para mal). */
export async function talkLeader(f: Rival, text: string): Promise<{ text: string; delta: number; why?: string; closed?: boolean } | null> {
  const g0 = gstate();
  if (!g0 || !dip(g0).rel[f].contact) return null;
  if (dip(g0).rel[f].closed === g0.turn)
    return {
      text: L(`${LEADER[f].name} ha cortado el intercom. Volverá a escucharte el próximo turno.`, `${LEADER[f].name} cut the intercom. They will listen again next turn.`),
      delta: 0,
      closed: true,
    };
  const r0 = dip(g0).rel[f];
  (r0.talk ??= []).push({ who: 'tu', text: clip(text, 500), turn: g0.turn });
  save();
  const r = await ask(
    `${L(
      `${core()}\nTú eres ${LEADER[f].name}. El Rey Anarquista te habla por el comunicador sin proponerte ningún trato. Contesta en tu estilo, recordando lo que habéis hablado ("charla_reciente"). Cuanto más hondo el vínculo ("vinculo_0_100"), más personal es tu respuesta (amistad o enemistad). Una charla larga y agradable no te cansa. No saques a relucir los recursos del Rey (lo que tiene o le falta) salvo que él saque el tema o venga muy a cuento.`,
      `${core()}\nYou are ${LEADER[f].name}. The Anarchist King speaks to you over comms with no deal proposed. Reply in character, recalling your conversation ("charla_reciente"). The deeper your bond ("vinculo_0_100"), the more personal your response (friendship or enmity). A long, pleasant chat does not tire you. Do not bring up the King's resources (what he has or lacks) unless he raises the topic or it is truly relevant.`,
    )}\n${almaPrompt(CAUDILLOS[f], almaDe(g0, f), { claves: L('"motivo": "por qué te ha gustado o molestado (breve)"', '"motivo": "why it pleased or annoyed you (brief)"') })}\n${contextoRed(g0, f)}\n${MEM_PROMPT()} ${CLOSE_PROMPT()}`,
    {
      ...(() => {
        // charla libre: sin el inventario del Rey (solo hace falta para negociar)
        const c = context(g0, f);
        const { recursos: _r, ...ea } = c.estado_anarquista;
        void _r;
        return { ...c, estado_anarquista: ea };
      })(),
      lo_que_sabes_del_rey: r0.mem ?? [],
      vinculo_0_100: r0.bond?.depth ?? 0,
      charla_reciente: r0.talk.slice(-8).map((m) => `${m.who === 'tu' ? L('Rey', 'King') : L('Tú', 'You')}${m.tono ? ` (${m.tono})` : ''}: ${m.text}`),
      mensaje_del_rey: text,
    },
    900,
  );
  const g = gstate();
  if (!g) return null;
  const rel = dip(g).rel[f];
  const pen = trivialPenalty((rel.bond ??= freshBond()), text, g.turn);
  const lect = aplicar(CAUDILLOS[f], almaDe(g, f), r, g.turn, pen.pen);
  const delta = settle(rel.bond, Math.round(lect.favor * 1.5) + pen.pen, 10);
  rel.att = clamp(rel.att + delta);
  rel.mem = remember(rel.mem, r?.recuerdo);
  trasCharla(g, f, lect);
  const t = clip(lect.texto, 700) || L('…estática. «No tengo tiempo para esto.»', '…static. "I have no time for this."');
  rel.talk = [
    ...(rel.talk ?? []),
    { who: 'ellos' as const, text: t, turn: g.turn, ...extraMsg(lect) },
  ].slice(-30);
  const closed = r?.cerrar === true;
  if (closed) rel.closed = g.turn;
  save();
  return { text: t, delta, closed, why: pen.why ?? (typeof r?.motivo === 'string' ? clip(r.motivo, 140) : undefined) };
}

/** Cada pocos turnos, cada caudillo con contacto puede abrirte el intercom por su cuenta (si a DeepSeek le apetece). */
export const TALK_GAP = 4;
export async function leadersSpeak(): Promise<string[]> {
  const g0 = gstate();
  if (!g0) return [];
  const notes: string[] = [];
  for (const f of RIVALS) {
    const r0 = dip(g0).rel[f];
    const gap = TALK_GAP + ((g0.seed + RIVALS.indexOf(f) * 7 + g0.turn) % 3);
    if (!r0.contact || g0.turn - (r0.lastTalk ?? 0) < gap) continue;
    if (dip(g0).calls.some((c) => c.fac === f && c.state === 'pendiente')) continue;
    r0.lastTalk = g0.turn;
    const memSnippet = MEM_PROMPT().split(L('Si en este mensaje', 'If in this message'))[0];
    const r = await ask(
      L(
        `${core()}\nTú eres ${LEADER[f].name}. Puedes abrir el intercom con el Rey Anarquista POR INICIATIVA PROPIA, sin proponer ningún trato: provocarle, tantearle, presumir de algo, advertirle, burlarte de un revés suyo, felicitarle con veneno, contarle algo de ti, o preguntarle por él o por algo que te contó. Decide si TE APETECE hablar ahora según tu carácter, tu actitud y lo que ha pasado últimamente; a veces no. ${memSnippet}\nResponde SOLO con JSON: {"hablar":true|false,"mensaje":"..."}`,
        `${core()}\nYou are ${LEADER[f].name}. You may open the intercom to the Anarchist King ON YOUR OWN INITIATIVE, proposing no deal: provoke, probe, boast, warn, mock a setback, offer poisoned praise, share something about yourself, or ask about him. Decide whether you FEEL LIKE speaking now based on your character, attitude, and recent events; sometimes skip. ${memSnippet}\nRespond ONLY with JSON (keep JSON keys in Spanish, write "mensaje" in English): {"hablar":true|false,"mensaje":"..."}`,
      ) + `\n${L('Tu alma ahora mismo (actúa según ella):', 'Your soul right now (act on it):')} ${almaResumen(CAUDILLOS[f], almaDe(g0, f))}\n${contextoRed(g0, f)}`,
      {
        ...context(g0, f),
        lo_que_sabes_del_rey: r0.mem ?? [],
        vinculo_0_100: r0.bond?.depth ?? 0,
        charla_reciente: (r0.talk ?? []).slice(-6).map((m) => `${m.who === 'tu' ? L('Rey', 'King') : L('Tú', 'You')}: ${m.text}`),
      },
    );
    const g = gstate();
    if (!g) break;
    const t = clip(r?.mensaje, 700);
    if (r?.hablar !== true || !t) continue;
    const rel = dip(g).rel[f];
    rel.talk = [...(rel.talk ?? []), { who: 'ellos' as const, text: t, turn: g.turn, new: true }].slice(-30);
    notes.push(L(`📡 ${LEADER[f].name} te habla por el intercom.`, `📡 ${LEADER[f].name} hails you on the intercom.`));
    save();
  }
  return notes;
}
export const unreadTalk = (g: GState) => RIVALS.reduce((a, f) => a + (dip(g).rel[f].talk ?? []).filter((m) => m.new).length, 0);
/** Al abrir su canal: lo marcas como leído y devuelves lo que no habías oído. */
export function readTalk(g: GState, f: Rival): string[] {
  const out = (dip(g).rel[f].talk ?? []).filter((m) => m.new);
  out.forEach((m) => delete m.new);
  if (out.length) save();
  return out.map((m) => m.text);
}

/** Aceptas o rechazas una propuesta suya. */
export function answer(id: string, yes: boolean): string[] {
  const g = gstate();
  const c = g && dip(g).calls.find((x) => x.id === id);
  if (!g || !c || c.state !== 'pendiente') return [];
  const rel = dip(g).rel[c.fac];
  const Ld = LEADER[c.fac];
  const notes: string[] = [];
  if (yes && (c.p.kind === 'tregua' || c.p.kind === 'comercio' || c.p.kind === 'alianza')) {
    // una oferta antigua no puede igualar ni empeorar el tratado que ya rige: caduca sin cobrar nada
    const rank: Record<Treaty, number> = { guerra: 0, tregua: 1, comercio: 2, alianza: 3 };
    if (rank[c.p.kind as Treaty] <= rank[rel.treaty]) {
      c.state = 'expirada';
      save();
      return [L(`${Ld.sign} La oferta de ${Ld.name} ha caducado: ya rige ${TREATY_INFO[rel.treaty].name}. No se cobra nada.`, `${Ld.sign} ${Ld.name}'s offer has lapsed: ${TREATY_INFO[rel.treaty].name} already applies. Nothing was charged.`)];
    }
  }
  if (yes) {
    if (!canPay(g, c.p.take)) return [L(`No tienes ${bagText(c.p.take)}.`, `You don't have ${bagText(c.p.take)}.`)];
    pay(g, c.p.take);
    pay(g, c.p.give, 1);
    c.state = 'aceptada';
    rel.att = clamp(rel.att + 10);
    if (c.p.kind === 'tregua' || c.p.kind === 'comercio' || c.p.kind === 'alianza') setTreaty(g, c.fac, c.p.kind as Treaty, notes);
    if (c.p.kind === 'tributo' || c.p.kind === 'ultimatum')
      notes.push(L(`${Ld.sign} ${Ld.name} acepta tu pago. Por ahora.`, `${Ld.sign} ${Ld.name} accepts your payment. For now.`));
    if (c.p.kind === 'informacion') {
      const theirs = galaxy(g).systems.filter((s) => ownerOf(g, s.id) !== 'anarquia' && !g.explored.includes(s.id));
      const pick = theirs.filter((_, i) => (hash(c.id, i) & 3) === 0).slice(0, 12);
      for (const s of pick) {
        g.explored.push(s.id);
        g.known[s.id] = ownerOf(g, s.id);
      }
      notes.push(L(`🗺 ${Ld.name} te pasa sus cartas: ${pick.length} sistemas nuevos en tu mapa.`, `🗺 ${Ld.name} sends star charts: ${pick.length} new systems on your map.`));
    }
    if (c.p.kind === 'intercambio')
      notes.push(L(`🤝 Intercambio con ${Ld.name}: das ${bagText(c.p.take)}, recibes ${bagText(c.p.give)}.`, `🤝 Exchange with ${Ld.name}: you give ${bagText(c.p.take)}, receive ${bagText(c.p.give)}.`));
  } else {
    c.state = 'rechazada';
    rel.att = clamp(rel.att - (c.p.kind === 'tributo' || c.p.kind === 'ultimatum' ? 15 : 5));
    if (c.p.kind === 'ultimatum' || (c.p.kind === 'tributo' && rel.att <= -55)) {
      if (rel.treaty !== 'guerra') setTreaty(g, c.fac, 'guerra', notes);
      g.threat += c.fac === 'imperio' ? 3 : 1;
      notes.push(L(`${Ld.sign} ${Ld.name}: «Lo lamentaréis». ${c.fac === 'imperio' ? '+3 Amenaza.' : ''}`, `${Ld.sign} ${Ld.name}: "You will regret this." ${c.fac === 'imperio' ? '+3 Threat.' : ''}`));
    } else notes.push(L(`${Ld.sign} ${Ld.name} corta la comunicación.`, `${Ld.sign} ${Ld.name} cuts comms.`));
  }
  const stWord = c.state === 'aceptada' ? L('aceptada', 'accepted') : L('rechazada', 'rejected');
  log(g, 'sistema', `📡 ${Ld.name}: ${PKIND[c.p.kind]} ${stWord}.`);
  save();
  return notes;
}

function setTreaty(g: GState, f: Rival, t: Treaty, notes: string[]) {
  const rel = dip(g).rel[f];
  rel.treaty = t;
  rel.since = g.turn;
  notes.push(
    t === 'guerra'
      ? L(`⚔ Guerra con ${LEADER[f].name}.`, `⚔ War with ${LEADER[f].name}.`)
      : L(`${LEADER[f].sign} ${TREATY_INFO[t].name} con ${LEADER[f].name}: ${TREATY_INFO[t].text}`, `${LEADER[f].sign} ${TREATY_INFO[t].name} with ${LEADER[f].name}: ${TREATY_INFO[t].text}`),
  );
  // los demás toman nota
  for (const o of RIVALS) if (o !== f && t === 'alianza') dip(g).ai[pairKey(f, o)] = clamp(dip(g).ai[pairKey(f, o)] - 15);
}

/** Lo que tú puedes proponer a una facción. */
/** Los tres tratados que se ofrecen siempre en el comunicador (pacto de no agresión, derechos de comercio, alianza). */
export const TREATY_OFFERS: PKind[] = ['tregua', 'comercio', 'alianza'];
/** Por qué no se puede ofrecer ese tratado ahora (null: se puede). Se puede saltar escalones: cuesta más convencerles. */
export function treatyOfferBlock(g: GState, f: Rival, k: PKind): string | null {
  const r = dip(g).rel[f];
  const t = k as Treaty;
  if (lvl(t) <= lvl(r.treaty)) return L(`Ya tenéis ${TREATY_INFO[r.treaty].name.toLowerCase()}: esto ya lo incluye.`, `You already have ${TREATY_INFO[r.treaty].name.toLowerCase()}: it already covers this.`);
  if (lvl(t) > lvl(MAX_TREATY[f])) return L(`${LEADER[f].name} jamás firmará eso con el Caos: como mucho, ${PKIND[MAX_TREATY[f] as PKind].toLowerCase()}.`, `${LEADER[f].name} will never sign that with Chaos: at most, ${PKIND[MAX_TREATY[f] as PKind].toLowerCase()}.`);
  return null;
}
export function myOptions(g: GState, f: Rival): PKind[] {
  const r = dip(g).rel[f];
  const out: PKind[] = TREATY_OFFERS.filter((k) => !treatyOfferBlock(g, f, k));
  out.push('intercambio');
  if (r.treaty !== 'guerra') out.push('romper');
  return out;
}
/** Cuánto le gusta una propuesta tuya (lo que DeepSeek no puede saltarse). */
export function inclination(g: GState, f: Rival, p: Proposal): number {
  const r = dip(g).rel[f];
  const offer = (bagValue(p.give) - bagValue(p.take) * 1.2) / ECO; // give = lo que ofreces TÚ aquí
  const need: Record<PKind, number> = { tregua: -45, comercio: -10, alianza: 25, intercambio: -60, tributo: 0, ultimatum: 0, informacion: 0, romper: -999 };
  // saltarse escalones (de la guerra a la alianza de golpe) cuesta 20 por cada escalón saltado
  const skip = (TREATIES as string[]).includes(p.kind) ? Math.max(0, lvl(p.kind as Treaty) - lvl(r.treaty) - 1) * 20 : 0;
  return Math.round(r.att - need[p.kind] - skip + offer / 2 + (f === 'orkos' ? 10 : 0) - (f === 'imperio' ? g.threat : 0) + personaBias(g, f, p.kind));
}
const inflight = new Set<string>(); // llamadas esperando ahora mismo a su interlocutor (no sobreviven a una recarga)
const sameTerms = (c: Call, kind: PKind, give: Bag, take: Bag) =>
  c.p.kind === kind && JSON.stringify(c.p.give) === JSON.stringify(give) && JSON.stringify(c.p.take) === JSON.stringify(take);
/** Tú llamas: propones algo, DeepSeek decide (dentro de límites) y contesta. Si una recarga cortó la espera de esta
 *  misma propuesta, se reanuda la llamada existente; si cambian los términos, la interrumpida se cancela expresamente. */
export async function propose(f: Rival, kind: PKind, give: Bag, take: Bag, text: string): Promise<{ ok: boolean; text: string; notes: string[] }> {
  const g0 = gstate();
  if (!g0) return { ok: false, text: '', notes: [] };
  if (!myOptions(g0, f).includes(kind)) return { ok: false, text: L('Eso no se puede proponer ahora.', 'Cannot propose that right now.'), notes: [] };
  let resumed: Call | undefined;
  const open = kind === 'romper' ? undefined : dip(g0).calls.find((c) => c.fac === f && c.mine && c.turn === g0.turn && c.state === 'pendiente');
  if (open) {
    if (inflight.has(open.id)) return { ok: false, text: L('Ya hay una propuesta tuya esperando respuesta.', 'One of your proposals is already awaiting a reply.'), notes: [] };
    if (sameTerms(open, kind, give, take) && !open.msgs.some((m) => m.who === 'ellos')) resumed = open;
    else {
      open.state = 'expirada';
      open.msgs.push({ who: 'tu', text: L('Propuesta interrumpida y sustituida por otra.', 'Interrupted proposal replaced by another.'), turn: g0.turn });
    }
  }
  if (!canPay(g0, give)) return { ok: false, text: L(`No tienes ${bagText(give)}.`, `You don't have ${bagText(give)}.`), notes: [] };
  const Ld = LEADER[f];
  if (kind === 'romper') {
    const notes: string[] = [];
    setTreaty(g0, f, 'guerra', notes);
    const rel = dip(g0).rel[f];
    rel.att = clamp(rel.att - 40);
    for (const o of RIVALS) if (o !== f) dip(g0).rel[o].att = clamp(dip(g0).rel[o].att - 10); // perfidia: los demás desconfían
    const c: Call = {
      id: `m${g0.turn}-${f}-${dip(g0).calls.length}`,
      fac: f,
      turn: g0.turn,
      mine: true,
      p: { kind, give: {}, take: {} },
      msgs: [{ who: 'tu', text: text || L('Se acabó el tratado.', 'The treaty is over.'), turn: g0.turn }],
      state: 'aceptada',
      replies: 0,
    };
    dip(g0).calls.push(c);
    save();
    return {
      ok: true,
      text: '',
      notes: [...notes, L('Los demás líderes toman nota de tu perfidia (−10 de actitud).', 'Other leaders note your treachery (−10 attitude).')],
    };
  }
  const p: Proposal = { kind, give, take };
  const inc = inclination(g0, f, p);
  const { treaty, since } = dip(g0).rel[f];
  const c: Call = resumed ?? {
    id: `m${g0.turn}-${f}-${dip(g0).calls.length}`,
    fac: f,
    turn: g0.turn,
    mine: true,
    p,
    msgs: [{ who: 'tu', text: text || L(`Propongo: ${PKIND[kind]}.`, `I propose: ${PKIND[kind]}.`), turn: g0.turn }],
    state: 'pendiente',
    replies: 0,
  };
  if (!resumed) dip(g0).calls.push(c);
  dip(g0).rel[f].lastCall = g0.turn;
  save();
  inflight.add(c.id);
  const r = await ask(
    L(
      `${core()}\nTú eres ${Ld.name}. El Rey Anarquista te llama y te propone: ${PKIND[kind]}${bagValue(give) ? `; te ofrece ${bagText(give)}` : ''}${bagValue(take) ? `; te pide ${bagText(take)}` : ''}. Tu inclinación a aceptar es ${inc} (por encima de 0, tiendes a aceptar; por debajo, a rechazar). Decide y contesta en tu estilo, reaccionando a sus palabras.\nResponde SOLO con JSON: {"acepta":true|false,"mensaje":"..."}`,
      `${core()}\nYou are ${Ld.name}. The Anarchist King hails you and proposes: ${PKIND[kind]}${bagValue(give) ? `; offers ${bagText(give)}` : ''}${bagValue(take) ? `; asks ${bagText(take)}` : ''}. Your inclination to accept is ${inc} (above 0, lean toward accepting; below, rejecting). Decide and reply in character, reacting to his words.\nRespond ONLY with JSON (keep JSON keys in Spanish, write "mensaje" in English): {"acepta":true|false,"mensaje":"..."}`,
    ),
    { ...context(g0, f), mensaje_del_rey: text },
  ).finally(() => inflight.delete(c.id));
  const g = gstate();
  if (g !== g0 || !dip(g).calls.includes(c) || c.state !== 'pendiente')
    return { ok: false, text: L('La negociación ya no está activa.', 'The negotiation is no longer active.'), notes: [] };
  const cc = c;
  const rel = dip(g).rel[f];
  if (rel.treaty !== treaty || rel.since !== since) {
    cc.state = 'expirada';
    save();
    return { ok: false, text: L('El tratado cambió mientras se esperaba la respuesta.', 'The treaty changed while awaiting a reply.'), notes: [] };
  }
  // límites duros: DeepSeek decide en la zona gris
  const modelAccepts = typeof r?.acepta === 'boolean' ? r.acepta : undefined;
  let ok = modelAccepts ?? inc > 0;
  if (inc <= -25) ok = false;
  if (inc >= 30) ok = true;
  const t = (ok === modelAccepts ? clip(r?.mensaje, 700) : '') || (ok ? L('Acepto. No me hagáis arrepentirme.', 'Agreed. Do not make me regret it.') : L('No.', 'No.'));
  cc.msgs.push({ who: 'ellos', text: t, turn: g.turn });
  const notes: string[] = [];
  if (ok && !canPay(g, give)) {
    cc.state = 'expirada';
    const note = L(`No se cerró el acuerdo: ya no tienes ${bagText(give)}.`, `The agreement was not closed: you no longer have ${bagText(give)}.`);
    log(g, 'sistema', note);
    save();
    return { ok: false, text: '', notes: [note] };
  }
  if (ok) {
    pay(g, give);
    pay(g, take, 1);
    cc.state = 'aceptada';
    if (kind === 'tregua' || kind === 'comercio' || kind === 'alianza') setTreaty(g, f, kind as Treaty, notes);
    else notes.push(L(`🤝 Intercambio con ${Ld.name}: das ${bagText(give)}, recibes ${bagText(take)}.`, `🤝 Exchange with ${Ld.name}: you give ${bagText(give)}, receive ${bagText(take)}.`));
  } else {
    cc.state = 'rechazada';
    dip(g).rel[f].att = clamp(dip(g).rel[f].att - 2);
    notes.push(L(`${Ld.sign} ${Ld.name} rechaza tu propuesta.`, `${Ld.sign} ${Ld.name} rejects your proposal.`));
  }
  const stWord = cc.state === 'aceptada' ? L('aceptada', 'accepted') : L('rechazada', 'rejected');
  log(g, 'sistema', L(`📡 Propuesta a ${Ld.name}: ${PKIND[kind]} ${stWord}.`, `📡 Proposal to ${Ld.name}: ${PKIND[kind]} ${stWord}.`));
  save();
  return { ok, text: t, notes };
}

/** DeepSeek escribe una intercepción (cuando la puedes leer). */
export async function writeIntercept(idx: number, pay_ = false): Promise<string | null> {
  const g0 = gstate();
  const i0 = g0 && dip(g0).inter[idx];
  if (!g0 || !i0 || i0.text) return null;
  if (!canRead(g0, i0)) {
    if (!pay_) return null;
    if (emp(g0).research < DECIPHER_COST)
      return L(`Necesitas ${DECIPHER_COST} de conocimiento para descifrarla.`, `You need ${DECIPHER_COST} knowledge to decrypt it.`);
    emp(g0).research -= DECIPHER_COST;
  }
  const what: Record<Intercept['kind'], string> = {
    coalicion: L('están coordinando un ataque contra los anarquistas, desconfiando el uno del otro', 'coordinating an attack against the anarchists while distrusting each other'),
    guerra: L('se acusan y se amenazan por un choque en su frontera', 'accusing and threatening each other over a border clash'),
    comercio: L('negocian un acuerdo frío y pragmático', 'negotiating a cold, pragmatic deal'),
    rumor: L('intercambian rumores sobre los anarquistas y se tantean', 'exchanging rumors about the anarchists and probing each other'),
    pacto: L('sellan un pacto de no agresión entre ellos, sin fiarse del todo', 'sealing a non-aggression pact while not quite trusting each other'),
    paz: L('firman la paz tras una guerra entre ellos, con rencor y condiciones', 'signing peace after a war between them, with bitterness and terms'),
  };
  const r = await ask(
    L(
      `${core()}\nEscribe una transmisión INTERCEPTADA entre ${LEADER[i0.a].name} y ${LEADER[i0.b].name}: ${what[i0.kind]}. Formato de diálogo de 2 a 4 líneas, cada una con el nombre del que habla, cada uno en su estilo (${LEADER[i0.a].persona} / ${LEADER[i0.b].persona}). Que se note que no saben que les escuchan.\nResponde SOLO con JSON: {"transmision":"..."}`,
      `${core()}\nWrite an INTERCEPTED transmission between ${LEADER[i0.a].name} and ${LEADER[i0.b].name}: ${what[i0.kind]}. Dialogue format of 2 to 4 lines, prefixed with speaker name, each in character (${LEADER[i0.a].persona} / ${LEADER[i0.b].persona}). Make clear they do not know they are overheard.\nRespond ONLY with JSON (keep JSON key in Spanish, write dialogue in English): {"transmision":"..."}`,
    ),
    { turno: g0.turn, amenaza_anarquista: g0.threat },
  );
  const g = gstate();
  const i = g && dip(g).inter[idx];
  if (!g || !i) return null;
  i.text = clip(r?.transmision, 900) || L(`${LEADER[i.a].name}: …señal degradada… ${LEADER[i.b].name}: …los anarquistas…`, `${LEADER[i.a].name}: …signal degraded… ${LEADER[i.b].name}: …the anarchists…`);
  save();
  return null;
}

/** DeepSeek decide las doctrinas pendientes de las facciones (su árbol tecnológico), según cómo luchas. */
export async function resolveDoctrines(): Promise<string[]> {
  const g0 = gstate();
  if (!g0 || !dip(g0).docPending.length) return [];
  const notes: string[] = [];
  for (const f of [...dip(g0).docPending]) {
    const g1 = gstate();
    if (!g1) break;
    const x = g1 as GState & { fl?: { fleets: { ships: Record<string, number>; mods?: Record<string, number> }[] } };
    const ships: Record<string, number> = {};
    const mods: Record<string, number> = {};
    for (const fl_ of x.fl?.fleets ?? []) {
      for (const [k, v] of Object.entries(fl_.ships)) ships[k] = (ships[k] ?? 0) + (v ?? 0);
      for (const [k, v] of Object.entries(fl_.mods ?? {})) mods[k] = Math.max(mods[k] ?? 0, v ?? 0);
    }
    const r = await ask(
      L(
        `${core()}\nTú eres el alto mando de la facción «${f}» (${LEADER[f].name}). Tus ingenieros han dado un salto tecnológico y debes elegir UNA doctrina para tus flotas, pensando en cómo lucha el enemigo anarquista (te paso su flota, sus módulos y tus doctrinas previas). Opciones: ${Object.entries(
          DOC,
        )
          .map(([k, v]) => `${k} (${v})`)
          .join(
            '; ',
          )}. Pon un nombre propio a la doctrina, en el estilo de tu facción, y una frase de justificación.\nResponde SOLO con JSON: {"doctrina":"una de la lista","nombre":"...","razon":"..."}`,
        `${core()}\nYou are the high command of "${f}" (${LEADER[f].name}). Your engineers achieved a breakthrough and must choose ONE fleet doctrine countering how the anarchists fight (their fleet, mods, and your prior doctrines are provided). Options: ${Object.entries(
          DOC,
        )
          .map(([k, v]) => `${k} (${v})`)
          .join(
            '; ',
          )}. Give the doctrine a proper faction-flavored name and a one-sentence justification.\nRespond ONLY with JSON (keep JSON keys and "doctrina" ID in Spanish, write "nombre" and "razon" in English): {"doctrina":"one from the list","nombre":"...","razon":"..."}`,
      ),
      { flota_anarquista: ships, modulos_anarquistas: mods, doctrinas_previas: docsOf(f, g1), tecnologias_anarquistas: emp(g1).techs },
    );
    const g = gstate();
    if (!g) break;
    const d = dip(g);
    if (!d.docPending.includes(f)) continue;
    const fbOrder: DocKind[] = f === 'imperio' ? ['blindaje', 'fortificacion', 'artilleria'] : f === 'tau' ? ['escudos', 'sigilo', 'artilleria'] : ['enjambre', 'artilleria', 'blindaje'];
    const kind = (Object.keys(DOC) as DocKind[]).includes(r?.doctrina as DocKind) ? (r!.doctrina as DocKind) : fbOrder[docsOf(f, g).length % 3];
    const doc: Doctrine = { fac: f, kind, name: clip(r?.nombre, 60) || L(`Doctrina ${docsOf(f, g).length + 1}`, `Doctrine ${docsOf(f, g).length + 1}`), text: clip(r?.razon, 250), turn: g.turn };
    d.docs.push(doc);
    d.docPending.splice(d.docPending.indexOf(f), 1);
    notes.push(L(`${LEADER[f].sign} ${LEADER[f].name} adopta «${doc.name}»: ${DOC[kind]}.`, `${LEADER[f].sign} ${LEADER[f].name} adopts “${doc.name}”: ${DOC[kind]}.`));
    log(g, 'imperio', L(`${LEADER[f].name} adopta la doctrina «${doc.name}».`, `${LEADER[f].name} adopts doctrine “${doc.name}”.`));
    save();
  }
  return notes;
}

/** Llamadas sin mensaje todavía (DeepSeek las escribe tras el turno). */
export const unwritten = (g: GState) => dip(g).calls.filter((c) => c.state === 'pendiente' && !c.mine && !c.msgs.length);
export const pendingCalls = (g: GState) => dip(g).calls.filter((c) => c.state === 'pendiente' && !c.mine);

/** Lo que Circe y los dioses ven de la diplomacia. */
export function dipSnapshot(g: GState) {
  const d = dip(g);
  return {
    relaciones: Object.fromEntries(RIVALS.map((f) => [LEADER[f].name, d.rel[f].contact ? `${TREATY_INFO[d.rel[f].treaty].name}, ${L('actitud', 'attitude')} ${d.rel[f].att}` : L('sin contacto', 'no contact')])),
    llamadas_pendientes: pendingCalls(g).map((c) => `${LEADER[c.fac].name}: ${propText(c.p)}`),
    doctrinas_enemigas: d.docs.map((x) => `${x.fac}: ${x.name} (${DOC[x.kind]})`),
  };
}
