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
import { CLOSE_PROMPT, freshBond, MEM_PROMPT, remember, settle, trivialPenalty, type Bond } from './vinculos';
import { galaxy, GRES, GRES_INFO, log, ownerOf, save, gstate, type GRes, type GState } from './estado';
import { ECO, x100 } from './escala';
import { personaBias, personaContext } from './agentes';
import { emp } from './empireo';

type Bag = Partial<Record<GRes, number>>;
export type Rival = 'imperio' | 'tau' | 'orkos';
export const RIVALS: Rival[] = ['imperio', 'tau', 'orkos'];
export type Treaty = 'guerra' | 'tregua' | 'comercio' | 'alianza';
export const TREATIES: Treaty[] = ['guerra', 'tregua', 'comercio', 'alianza'];
export const TREATY_INFO: Record<Treaty, { name: string; color: string; text: string }> = {
  guerra: { name: 'Guerra', color: '#ef4444', text: 'Sus patrullas y defensas te atacan.' },
  tregua: { name: 'Tregua', color: '#facc15', text: 'Sus patrullas y defensas orbitales no te atacan (ni tú a ellos).' },
  comercio: { name: 'Comercio', color: '#4ade80', text: 'Tregua + ingresos cada turno + sus rutas no hacen saltar alarmas.' },
  alianza: { name: 'Alianza', color: '#38bdf8', text: 'Comercio + visión compartida de su territorio + te pasan lo que interceptan.' },
};
export const MAX_TREATY: Record<Rival, Treaty> = { imperio: 'tregua', tau: 'alianza', orkos: 'alianza' };
export const LEADER: Record<Rival, { name: string; title: string; voice: 'bombast' | 'brandt' | 'austral' | 'grakkuz'; sign: string; color: string; persona: string }> = {
  imperio: {
    name: 'Lord Gobernador Augustus Bombast',
    title: 'Lord Gobernador del sector, «el más grande que el sector ha visto jamás» (según él)',
    voice: 'bombast',
    sign: '🦅',
    color: '#E2B865',
    persona:
      'Lord Gobernador imperial carismático, megalómano y caótico (sátira, nunca le des el nombre de nadie real). Lleva un peluquín dorado descomunal que llama «pelo bendecido de la Santa Terra» y un bigote que alguien le pintó a rotulador en el retrato oficial; si alguien lo menciona, se ofende muchísimo y amenaza con la Inquisición. Habla en superlativos («tremendo», «el mejor», «nadie ha visto nunca nada igual», «créeme»), se repite, se va por las ramas y vuelve a sí mismo. Pone motes humillantes a sus enemigos (al Rey Anarquista lo llama cosas como «el Pequeño Rey Pringado» o «el Rey de la Roca»). Presume de hacer «los mejores tratos de la historia del Imperio», pero exige siempre que el otro pague: diezmos, aranceles al comercio del vacío, y un Gran Muro del Vacío que según él pagarán los orkos. Declara victoria aunque pierda, culpa de todo a sus oficiales (su sufrida coronel Ilse Brandt le tapa los desastres), destituye a gente a gritos («¡Estás DESTITUIDO!») y lanza proclamas astropáticas en MAYÚSCULAS. Lo cubre todo de oro y de su propio nombre. Es devoto del Emperador sobre todo cuando le da votos: desprecia al Caos y jamás aceptará una alianza con herejes, pero una tregua puede venderla como «el mejor trato jamás hecho» si le hacen sentir ganador.',
  },
  tau: {
    name: 'Comandante Fuego Austral',
    title: "Comandante de la casta del Fuego, Imperio T'au",
    voice: 'austral',
    sign: '◉',
    color: '#38bdf8',
    persona:
      "Comandante t'au calculador y educado, convencido del Bien Supremo. Ve a los anarquistas como un arma útil contra el Imperio y como futuros súbditos a 'integrar'. Negocia con lógica, porcentajes y paciencia; desconfía del Caos y lo dice con cortesía.",
  },
  orkos: {
    name: 'Kaudillo Grakkuz',
    title: 'Kaudillo del ¡Waaagh! de la zona muerta',
    voice: 'grakkuz',
    sign: '☠',
    color: '#65a30d',
    persona:
      "Kaudillo orko enorme y bruto. Habla en jerga orka en español ('¡WAAAGH!', 'loz umiez', 'chatarra', 'dientez' como dinero, 'ezo ez'), grita, se ríe de todo y respeta solo la fuerza y el botín. Una alianza para él es un 'pakto de zaqueo' contra los umiez del Imperio. Cambia de opinión rápido.",
  },
};
export type PKind = 'tregua' | 'comercio' | 'alianza' | 'tributo' | 'intercambio' | 'ultimatum' | 'informacion' | 'romper';
export const PKIND: Record<PKind, string> = {
  tregua: 'Tregua',
  comercio: 'Tratado de comercio',
  alianza: 'Alianza',
  tributo: 'Tributo',
  intercambio: 'Intercambio',
  ultimatum: 'Ultimátum',
  informacion: 'Venta de información',
  romper: 'Ruptura',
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
  blindaje: '+15 % de casco en sus naves',
  escudos: '+30 % de escudos en sus naves',
  artilleria: '+15 % de daño en sus naves',
  enjambre: 'flotas un 20 % más numerosas',
  sigilo: 'sus naves esquivan mejor (+6 %)',
  fortificacion: '+2 de defensa orbital en sus sistemas',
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
}
export interface DipState {
  rel: Record<Rival, Rel>;
  calls: Call[];
  inter: Intercept[];
  docs: Doctrine[];
  docPending: Rival[];
  ai: Record<'imperio_tau' | 'imperio_orkos' | 'tau_orkos', number>; // cómo se llevan entre ellas (−100..100)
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
  atPeace(fac, g) ? `Tienes ${TREATY_INFO[treatyOf(fac, g)].name.toLowerCase()} con ${LEADER[fac as Rival].name}: rómpela antes desde el Comunicador.` : null;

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
    .join(', ') || 'nada';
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
      notes.push(`📡 Primer contacto con ${LEADER[f].name} (${LEADER[f].title}). Sus canales están abiertos en el Comunicador.`);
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
      notes.push(`🦅 ${LEADER.imperio.name} rompe la tregua: «Vuestra herejía ya es imposible de ignorar».`);
      log(g, 'imperio', 'El Imperio rompe la tregua.');
    }
    // llamadas sin contestar
    for (const c of d.calls) if (c.fac === f && c.state === 'pendiente' && !c.mine && g.turn - c.turn >= 5) ((c.state = 'expirada'), (r.att = clamp(r.att - 6)));
    // ¿llama este turno?
    const pend = d.calls.some((c) => c.fac === f && c.state === 'pendiente');
    if (!pend && g.turn - r.lastCall >= 14 && hash(g.seed, g.turn, f) % 100 < 30) {
      const c = newCall(g, f);
      d.calls.push(c);
      r.lastCall = g.turn;
      notes.push(`📡 Llamada entrante: ${LEADER[f].name} (${PKIND[c.p.kind].toLowerCase()}).`);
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
    notes.push(`⚠ Tus augures captan tráfico cifrado entre ${LEADER[a].name} y ${LEADER[b].name}. Algo traman contra ti (+3 Amenaza).`);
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
      `⚔ ${a === 'imperio' ? 'El Imperio' : a === 'tau' ? "Los t'au" : 'Los orkos'} y ${b === 'imperio' ? 'el Imperio' : b === 'tau' ? "los t'au" : 'los orkos'} se desangran en su frontera: menos patrullas para ti.`,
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
const CORE = `Estás en Warhammer 40.000, en una galaxia de la Gran Cruzada de The Anarchist Wind: Marines del Caos anarquistas (su líder es «el Rey Anarquista») que liberan mundos del Imperio, los t'au y los orkos, y dejan que los pueblos elijan. Hablas por un comunicador de largo alcance. Mensajes breves (2 a 4 frases), con personalidad fuerte, en español, sin nombres de personas reales.`;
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
      .map((c) => ({ propuesta: c.p.kind, resultado: c.state, mensajes: c.msgs.slice(-4).map((m) => `${m.who === 'tu' ? 'Rey' : 'Tú'}: ${m.text}`) })),
  };
}
const propText = (p: Proposal) => `${PKIND[p.kind]}${bagValue(p.give) ? ` · ofrece ${bagText(p.give)}` : ''}${bagValue(p.take) ? ` · pide ${bagText(p.take)}` : ''}`;

/** DeepSeek escribe el mensaje de una llamada entrante (si aún no lo tiene). */
export async function writeCall(id: string): Promise<string | null> {
  const g0 = gstate();
  const c0 = g0 && dip(g0).calls.find((c) => c.id === id);
  if (!g0 || !c0 || c0.msgs.length) return null;
  const r = await ask(
    `${CORE}\nTú eres ${LEADER[c0.fac].name}. Abres una llamada al Rey Anarquista para hacerle ESTA propuesta (no la cambies): ${propText(c0.p)}. Explica qué quieres y por qué, en tu estilo. Si es un ultimátum o un tributo, amenaza; si es una venta de información, insinúa lo que sabes sin decirlo.\nResponde SOLO con JSON: {"mensaje":"..."}`,
    context(g0, c0.fac),
  );
  const g = gstate();
  const c = g && dip(g).calls.find((x) => x.id === id);
  if (!g || !c || c.msgs.length) return null;
  const fb: Record<PKind, string> = {
    tregua: 'Os propongo un alto el fuego. No por simpatía: por aritmética.',
    comercio: 'Mis cargueros pueden cruzar vuestras rutas y los vuestros las mías. Todos ganamos.',
    alianza: 'Tenemos un enemigo común. Luchemos juntos mientras dure.',
    tributo: 'Vuestra paz tiene un precio. Pagadlo.',
    intercambio: 'Tengo algo que necesitáis. Vos tenéis algo que necesito.',
    ultimatum: 'Pagad, o vuestros mundos arderán. No habrá segunda llamada.',
    informacion: 'Sé cosas de vuestros vecinos que os interesan. Por un precio.',
    romper: 'Se acabó.',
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
    `${CORE}\nTú eres ${LEADER[c0.fac].name}. Estás negociando: ${propText(c0.p)}. El Rey Anarquista te acaba de contestar. Responde en tu estilo. Puedes ablandarte (si te convence, te halaga con inteligencia o te ofrece algo) o endurecerte (si te insulta o te amenaza sin fuerza). Puedes ajustar lo que pides o lo que ofreces como mucho un 50 %. Si te cuenta algo nuevo de sí mismo, resúmelo en "recuerdo".\nResponde SOLO con JSON: {"mensaje":"...","recuerdo":"","actitud":número entre -15 y 15,"pide":{"recurso":cantidad},"ofrece":{"recurso":cantidad}}  (recursos posibles: ${GRES.join(', ')}; omite pide/ofrece si no cambian)`,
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
  const t = clip(r?.mensaje, 700) || '…la señal se corta un momento. «Repetid eso.»';
  c.msgs.push({ who: 'ellos', text: t, turn: g.turn });
  save();
  return t;
}

/** Charla libre con un caudillo, sin propuesta: te juzga y la relación se ahonda (para bien o para mal). */
export async function talkLeader(f: Rival, text: string): Promise<{ text: string; delta: number; why?: string; closed?: boolean } | null> {
  const g0 = gstate();
  if (!g0 || !dip(g0).rel[f].contact) return null;
  if (dip(g0).rel[f].closed === g0.turn) return { text: `${LEADER[f].name} ha cortado el intercom. Volverá a escucharte el próximo turno.`, delta: 0, closed: true };
  const r0 = dip(g0).rel[f];
  (r0.talk ??= []).push({ who: 'tu', text: clip(text, 500), turn: g0.turn });
  save();
  const r = await ask(
    `${CORE}\nTú eres ${LEADER[f].name}. El Rey Anarquista te habla por el comunicador sin proponerte ningún trato. Contesta en tu estilo, recordando lo que habéis hablado ("charla_reciente"). ${MEM_PROMPT} Juzga sus palabras según TU carácter: si te interesan, te respetan, te intrigan o te dan información útil, tu actitud mejora; si te hace perder el tiempo con trivialidades, te insulta sin fuerza o te amenaza en vano, empeora. Cuanto más hondo el vínculo ("vinculo_0_100"), más personal es tu respuesta (amistad o enemistad).\n${CLOSE_PROMPT}\nResponde SOLO con JSON: {"mensaje":"...","actitud":número entre -10 y 10,"motivo":"(breve)","recuerdo":"","cerrar":false}`,
    {
      ...context(g0, f),
      lo_que_sabes_del_rey: r0.mem ?? [],
      vinculo_0_100: r0.bond?.depth ?? 0,
      charla_reciente: r0.talk.slice(-8).map((m) => `${m.who === 'tu' ? 'Rey' : 'Tú'}: ${m.text}`),
      mensaje_del_rey: text,
    },
  );
  const g = gstate();
  if (!g) return null;
  const rel = dip(g).rel[f];
  const pen = trivialPenalty((rel.bond ??= freshBond()), text, g.turn);
  const delta = settle(rel.bond, (Number(r?.actitud) || 0) + pen.pen * 2, 10);
  rel.att = clamp(rel.att + delta);
  rel.mem = remember(rel.mem, r?.recuerdo);
  const t = clip(r?.mensaje, 700) || '…estática. «No tengo tiempo para esto.»';
  rel.talk = [...(rel.talk ?? []), { who: 'ellos' as const, text: t, turn: g.turn }].slice(-30);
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
    const r = await ask(
      `${CORE}\nTú eres ${LEADER[f].name}. Puedes abrir el intercom con el Rey Anarquista POR INICIATIVA PROPIA, sin proponer ningún trato: provocarle, tantearle, presumir de algo, advertirle, burlarte de un revés suyo, felicitarle con veneno, contarle algo de ti, o preguntarle por él o por algo que te contó. Decide si TE APETECE hablar ahora según tu carácter, tu actitud y lo que ha pasado últimamente; a veces no. ${MEM_PROMPT.split('Si en este mensaje')[0]}\nResponde SOLO con JSON: {"hablar":true|false,"mensaje":"..."}`,
      {
        ...context(g0, f),
        lo_que_sabes_del_rey: r0.mem ?? [],
        vinculo_0_100: r0.bond?.depth ?? 0,
        charla_reciente: (r0.talk ?? []).slice(-6).map((m) => `${m.who === 'tu' ? 'Rey' : 'Tú'}: ${m.text}`),
      },
    );
    const g = gstate();
    if (!g) break;
    const t = clip(r?.mensaje, 700);
    if (r?.hablar !== true || !t) continue;
    const rel = dip(g).rel[f];
    rel.talk = [...(rel.talk ?? []), { who: 'ellos' as const, text: t, turn: g.turn, new: true }].slice(-30);
    notes.push(`📡 ${LEADER[f].name} te habla por el intercom.`);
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
  const L = LEADER[c.fac];
  const notes: string[] = [];
  if (yes) {
    if (!canPay(g, c.p.take)) return [`No tienes ${bagText(c.p.take)}.`];
    pay(g, c.p.take);
    pay(g, c.p.give, 1);
    c.state = 'aceptada';
    rel.att = clamp(rel.att + 10);
    if (c.p.kind === 'tregua' || c.p.kind === 'comercio' || c.p.kind === 'alianza') setTreaty(g, c.fac, c.p.kind as Treaty, notes);
    if (c.p.kind === 'tributo' || c.p.kind === 'ultimatum') notes.push(`${L.sign} ${L.name} acepta tu pago. Por ahora.`);
    if (c.p.kind === 'informacion') {
      const theirs = galaxy(g).systems.filter((s) => ownerOf(g, s.id) !== 'anarquia' && !g.explored.includes(s.id));
      const pick = theirs.filter((_, i) => (hash(c.id, i) & 3) === 0).slice(0, 12);
      for (const s of pick) {
        g.explored.push(s.id);
        g.known[s.id] = ownerOf(g, s.id);
      }
      notes.push(`🗺 ${L.name} te pasa sus cartas: ${pick.length} sistemas nuevos en tu mapa.`);
    }
    if (c.p.kind === 'intercambio') notes.push(`🤝 Intercambio con ${L.name}: das ${bagText(c.p.take)}, recibes ${bagText(c.p.give)}.`);
  } else {
    c.state = 'rechazada';
    rel.att = clamp(rel.att - (c.p.kind === 'tributo' || c.p.kind === 'ultimatum' ? 15 : 5));
    if (c.p.kind === 'ultimatum' || (c.p.kind === 'tributo' && rel.att <= -55)) {
      if (rel.treaty !== 'guerra') setTreaty(g, c.fac, 'guerra', notes);
      g.threat += c.fac === 'imperio' ? 3 : 1;
      notes.push(`${L.sign} ${L.name}: «Lo lamentaréis». ${c.fac === 'imperio' ? '+3 Amenaza.' : ''}`);
    } else notes.push(`${L.sign} ${L.name} corta la comunicación.`);
  }
  log(g, 'sistema', `📡 ${L.name}: ${PKIND[c.p.kind]} ${c.state}.`);
  save();
  return notes;
}

function setTreaty(g: GState, f: Rival, t: Treaty, notes: string[]) {
  const rel = dip(g).rel[f];
  rel.treaty = t;
  rel.since = g.turn;
  notes.push(t === 'guerra' ? `⚔ Guerra con ${LEADER[f].name}.` : `${LEADER[f].sign} ${TREATY_INFO[t].name} con ${LEADER[f].name}: ${TREATY_INFO[t].text}`);
  // los demás toman nota
  for (const o of RIVALS) if (o !== f && t === 'alianza') dip(g).ai[pairKey(f, o)] = clamp(dip(g).ai[pairKey(f, o)] - 15);
}

/** Lo que tú puedes proponer a una facción. */
export function myOptions(g: GState, f: Rival): PKind[] {
  const r = dip(g).rel[f];
  const out: PKind[] = [];
  const next = TREATIES[lvl(r.treaty) + 1] as Treaty | undefined;
  if (next && lvl(next) <= lvl(MAX_TREATY[f])) out.push(next as PKind);
  out.push('intercambio');
  if (r.treaty !== 'guerra') out.push('romper');
  return out;
}
/** Cuánto le gusta una propuesta tuya (lo que DeepSeek no puede saltarse). */
export function inclination(g: GState, f: Rival, p: Proposal): number {
  const r = dip(g).rel[f];
  const offer = (bagValue(p.give) - bagValue(p.take) * 1.2) / ECO; // give = lo que ofreces TÚ aquí
  const need: Record<PKind, number> = { tregua: -45, comercio: -10, alianza: 25, intercambio: -60, tributo: 0, ultimatum: 0, informacion: 0, romper: -999 };
  return Math.round(r.att - need[p.kind] + offer / 2 + (f === 'orkos' ? 10 : 0) - (f === 'imperio' ? g.threat : 0) + personaBias(g, f, p.kind));
}
/** Tú llamas: propones algo, DeepSeek decide (dentro de límites) y contesta. */
export async function propose(f: Rival, kind: PKind, give: Bag, take: Bag, text: string): Promise<{ ok: boolean; text: string; notes: string[] }> {
  const g0 = gstate();
  if (!g0) return { ok: false, text: '', notes: [] };
  if (!myOptions(g0, f).includes(kind)) return { ok: false, text: 'Eso no se puede proponer ahora.', notes: [] };
  if (!canPay(g0, give)) return { ok: false, text: `No tienes ${bagText(give)}.`, notes: [] };
  const L = LEADER[f];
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
      msgs: [{ who: 'tu', text: text || 'Se acabó el tratado.', turn: g0.turn }],
      state: 'aceptada',
      replies: 0,
    };
    dip(g0).calls.push(c);
    save();
    return { ok: true, text: '', notes: [...notes, 'Los demás líderes toman nota de tu perfidia (−10 de actitud).'] };
  }
  const p: Proposal = { kind, give, take };
  const inc = inclination(g0, f, p);
  const c: Call = {
    id: `m${g0.turn}-${f}-${dip(g0).calls.length}`,
    fac: f,
    turn: g0.turn,
    mine: true,
    p,
    msgs: [{ who: 'tu', text: text || `Propongo: ${PKIND[kind]}.`, turn: g0.turn }],
    state: 'pendiente',
    replies: 0,
  };
  dip(g0).calls.push(c);
  dip(g0).rel[f].lastCall = g0.turn;
  save();
  const r = await ask(
    `${CORE}\nTú eres ${L.name}. El Rey Anarquista te llama y te propone: ${PKIND[kind]}${bagValue(give) ? `; te ofrece ${bagText(give)}` : ''}${bagValue(take) ? `; te pide ${bagText(take)}` : ''}. Tu inclinación a aceptar es ${inc} (por encima de 0, tiendes a aceptar; por debajo, a rechazar). Decide y contesta en tu estilo, reaccionando a sus palabras.\nResponde SOLO con JSON: {"acepta":true|false,"mensaje":"..."}`,
    { ...context(g0, f), mensaje_del_rey: text },
  );
  const g = gstate();
  const cc = g && dip(g).calls.find((x) => x.id === c.id);
  if (!g || !cc) return { ok: false, text: '', notes: [] };
  // límites duros: DeepSeek decide en la zona gris
  let ok = typeof r?.acepta === 'boolean' ? (r.acepta as boolean) : inc > 0;
  if (inc <= -25) ok = false;
  if (inc >= 30) ok = true;
  const t = clip(r?.mensaje, 700) || (ok ? 'Acepto. No me hagáis arrepentirme.' : 'No.');
  cc.msgs.push({ who: 'ellos', text: t, turn: g.turn });
  const notes: string[] = [];
  if (ok && canPay(g, give)) {
    pay(g, give);
    pay(g, take, 1);
    cc.state = 'aceptada';
    if (kind === 'tregua' || kind === 'comercio' || kind === 'alianza') setTreaty(g, f, kind as Treaty, notes);
    else notes.push(`🤝 Intercambio con ${L.name}: das ${bagText(give)}, recibes ${bagText(take)}.`);
  } else {
    cc.state = 'rechazada';
    dip(g).rel[f].att = clamp(dip(g).rel[f].att - 2);
    notes.push(`${L.sign} ${L.name} rechaza tu propuesta.`);
  }
  log(g, 'sistema', `📡 Propuesta a ${L.name}: ${PKIND[kind]} ${cc.state}.`);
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
    if (emp(g0).research < DECIPHER_COST) return `Necesitas ${DECIPHER_COST} de conocimiento para descifrarla.`;
    emp(g0).research -= DECIPHER_COST;
  }
  const what: Record<Intercept['kind'], string> = {
    coalicion: 'están coordinando un ataque contra los anarquistas, desconfiando el uno del otro',
    guerra: 'se acusan y se amenazan por un choque en su frontera',
    comercio: 'negocian un acuerdo frío y pragmático',
    rumor: 'intercambian rumores sobre los anarquistas y se tantean',
    pacto: 'sellan un pacto de no agresión entre ellos, sin fiarse del todo',
    paz: 'firman la paz tras una guerra entre ellos, con rencor y condiciones',
  };
  const r = await ask(
    `${CORE}\nEscribe una transmisión INTERCEPTADA entre ${LEADER[i0.a].name} y ${LEADER[i0.b].name}: ${what[i0.kind]}. Formato de diálogo de 2 a 4 líneas, cada una con el nombre del que habla, cada uno en su estilo (${LEADER[i0.a].persona} / ${LEADER[i0.b].persona}). Que se note que no saben que les escuchan.\nResponde SOLO con JSON: {"transmision":"..."}`,
    { turno: g0.turn, amenaza_anarquista: g0.threat },
  );
  const g = gstate();
  const i = g && dip(g).inter[idx];
  if (!g || !i) return null;
  i.text = clip(r?.transmision, 900) || `${LEADER[i.a].name}: …señal degradada… ${LEADER[i.b].name}: …los anarquistas…`;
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
      `${CORE}\nTú eres el alto mando de la facción «${f}» (${LEADER[f].name}). Tus ingenieros han dado un salto tecnológico y debes elegir UNA doctrina para tus flotas, pensando en cómo lucha el enemigo anarquista (te paso su flota, sus módulos y tus doctrinas previas). Opciones: ${Object.entries(
        DOC,
      )
        .map(([k, v]) => `${k} (${v})`)
        .join(
          '; ',
        )}. Pon un nombre propio a la doctrina, en el estilo de tu facción, y una frase de justificación.\nResponde SOLO con JSON: {"doctrina":"una de la lista","nombre":"...","razon":"..."}`,
      { flota_anarquista: ships, modulos_anarquistas: mods, doctrinas_previas: docsOf(f, g1), tecnologias_anarquistas: emp(g1).techs },
    );
    const g = gstate();
    if (!g) break;
    const d = dip(g);
    if (!d.docPending.includes(f)) continue;
    const fbOrder: DocKind[] = f === 'imperio' ? ['blindaje', 'fortificacion', 'artilleria'] : f === 'tau' ? ['escudos', 'sigilo', 'artilleria'] : ['enjambre', 'artilleria', 'blindaje'];
    const kind = (Object.keys(DOC) as DocKind[]).includes(r?.doctrina as DocKind) ? (r!.doctrina as DocKind) : fbOrder[docsOf(f, g).length % 3];
    const doc: Doctrine = { fac: f, kind, name: clip(r?.nombre, 60) || `Doctrina ${docsOf(f, g).length + 1}`, text: clip(r?.razon, 250), turn: g.turn };
    d.docs.push(doc);
    d.docPending.splice(d.docPending.indexOf(f), 1);
    notes.push(`${LEADER[f].sign} ${LEADER[f].name} adopta «${doc.name}»: ${DOC[kind]}.`);
    log(g, 'imperio', `${LEADER[f].name} adopta la doctrina «${doc.name}».`);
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
    relaciones: Object.fromEntries(RIVALS.map((f) => [LEADER[f].name, d.rel[f].contact ? `${d.rel[f].treaty}, actitud ${d.rel[f].att}` : 'sin contacto'])),
    llamadas_pendientes: pendingCalls(g).map((c) => `${LEADER[c.fac].name}: ${propText(c.p)}`),
    doctrinas_enemigas: d.docs.map((x) => `${x.fac}: ${x.name} (${DOC[x.kind]})`),
  };
}
