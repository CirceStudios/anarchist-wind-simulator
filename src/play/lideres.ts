// 📡 LOS LÍDERES DE FACCIÓN Y LA LIGA SECRETA.
// Cada turno de campaña, los cuatro líderes del sector (Varn, Brandt, Fuego Austral y Grakkuz) dan sus órdenes con
// DeepSeek: refuerzan guarniciones y escoltas, empujan el frente, contraatacan tus mundos o asaltan rutas. La Radio
// Libre intercepta sus partes. La Liga Secreta abre un canal de vox con el Kaudillo Grakkuz: tratos, tributos… y
// traiciones, porque un orko es un orko. Sin DeepSeek, las órdenes se eligen al azar y los partes son de plantilla.
import {
  allRoutes,
  canPay,
  crusade,
  crusadeGain,
  crusadePay,
  crusadeSave,
  crusadeSay,
  escortOf,
  mine,
  P,
  planetName,
  PLANETS,
  routeById,
  TARGETS,
  THREAT_LEVELS,
  threatLevel,
  type CState,
  type Res,
} from './cruzada';
import type { VoiceRole } from './voice';

type Bag = Partial<Record<Res, number>>;
type LeaderId = 'varn' | 'brandt' | 'austral' | 'grakkuz';

export interface Leader {
  id: LeaderId;
  fac: 'imperio' | 'tau' | 'orkos';
  voice: VoiceRole;
  persona: string;
  successor: string;
}
export const LEADERS: Leader[] = [
  {
    id: 'varn',
    fac: 'imperio',
    voice: 'varn',
    successor: 'Teniente Corvin Hale',
    persona: 'Capitán de Space Marines del sector: orgulloso, frío, solemne; habla de deber, purga y del Emperador; desprecia a los herejes.',
  },
  {
    id: 'brandt',
    fac: 'imperio',
    voice: 'brandt',
    successor: 'Mayor Dace Orlov',
    persona: 'Coronel cadiana del Astra Militarum: pragmática, seca, obsesionada con la logística y harta de perder convoyes; sarcasmo de cuartel.',
  },
  {
    id: 'austral',
    fac: 'tau',
    voice: 'austral',
    successor: "Shas'o Vior'la Kais",
    persona: "Comandante T'au: cortés, calculador, habla del Bien Supremo; ve a los anarquistas como una herramienta útil contra el Imperio… por ahora.",
  },
  {
    id: 'grakkuz',
    fac: 'orkos',
    voice: 'grakkuz',
    successor: 'Kaudillo Snagrot',
    persona: 'Kaudillo orko: brutal, fanfarrón, escribe con zetas y faltas ("ezoz umiez", "¡WAAAGH!"); adora pelear, respeta la fuerza y es traicionero por naturaleza.',
  },
];
export const LD = Object.fromEntries(LEADERS.map((l) => [l.id, l])) as Record<LeaderId, Leader>;

export interface Report {
  who: LeaderId;
  name: string;
  text: string;
  effect: string;
}
export interface LigaMsg {
  who: 'rey' | 'grakkuz';
  text: string;
  turn: number;
}
type Ext = CState & {
  leaders?: { turn: number; reports: Report[]; history: { turn: number; reports: Report[] }[] };
  liga?: { bonus: number; chat: LigaMsg[]; deals: number; betrayals: number; truce?: number; dealTurn?: number };
};
const ext = (c: CState) => c as Ext;

export const leaderName = (c: CState, id: LeaderId) => ((c.killed ?? []).includes(id) ? LD[id].successor : TARGETS.find((t) => t.id === id)!.who);
const stunned = (c: CState, fac: string) => (c.stunned?.[fac] ?? 0) > c.turn;

// ───────── órdenes ─────────
interface Order {
  id: string;
  label: string;
}
const shuffle = <T>(a: T[]) =>
  a
    .map((x) => [Math.random(), x] as const)
    .sort((p, q) => p[0] - q[0])
    .map((x) => x[1]);

export function validOrders(c: CState, l: Leader): Order[] {
  const out: Order[] = [];
  const planets = PLANETS.filter((p) => c.owner[p.id] === l.fac && (c.garrison[p.id] ?? p.garrison) < 3);
  const routes = allRoutes(c).filter((r) => r.owner === l.fac && !r.temp && (c.escort[r.id] ?? r.escort) < 3);
  for (const p of shuffle(planets).slice(0, 3)) out.push({ id: `guarnicion:${p.id}`, label: `reforzar la guarnición de ${planetName(c, p.id)}` });
  if (l.id !== 'varn') for (const r of shuffle(routes).slice(0, 2)) out.push({ id: `escolta:${r.id}`, label: `más escoltas en la ${r.name}` });
  if (l.fac !== 'orkos') out.push({ id: 'ofensiva', label: l.fac === 'tau' ? 'ofensiva contra el Imperio en el frente' : 'ofensiva contra los T’au en el frente' });
  if (l.id === 'varn' && threatLevel(c.threat) >= 2 && !c.defense) {
    for (const p of shuffle(mine(c).filter((p) => p.id !== 'roca')).slice(0, 2)) out.push({ id: `contraataque:${p.id}`, label: `contraatacar ${planetName(c, p.id)} (mundo de los anarquistas)` });
  }
  if (l.fac === 'orkos') {
    for (const r of shuffle(allRoutes(c).filter((r) => (r.owner === 'imperio' || r.owner === 'tau') && !r.temp)).slice(0, 3)) out.push({ id: `saqueo:${r.id}`, label: `asaltar la ${r.name}` });
    const lg = liga(c);
    if (respect(c) < 45 && !(lg.truce && lg.truce > c.turn) && c.conquests) out.push({ id: 'robo', label: 'robar en los almacenes de los anarquistas (traición)' });
  }
  out.push({ id: 'esperar', label: 'esperar y vigilar' });
  return out;
}

function applyOrder(c: CState, l: Leader, id: string): string {
  const [kind, target] = id.split(':');
  const name = leaderName(c, l.id);
  if (kind === 'guarnicion' && P[target]) {
    c.garrison[target] = Math.min(3, (c.garrison[target] ?? P[target].garrison) + 1);
    return `refuerza la guarnición de ${planetName(c, target)}`;
  }
  if (kind === 'escolta') {
    const r = routeById(c, target);
    if (!r) return '';
    c.escort[r.id] = Math.min(3, (c.escort[r.id] ?? r.escort) + 1);
    return `más escoltas en la ${r.name}`;
  }
  if (kind === 'ofensiva') {
    c.front = Math.max(-100, Math.min(100, c.front + (l.fac === 'tau' ? 12 : -12)));
    return `ofensiva en el frente T'au–Imperio`;
  }
  if (kind === 'contraataque' && P[target] && c.owner[target] === 'anarquia' && !c.defense) {
    c.defense = target;
    crusadeSay('imperio', `${name} ordena un contraataque contra ${planetName(c, target)}. Tu próxima batalla será su defensa.`);
    return `⚠ contraataque contra ${planetName(c, target)}`;
  }
  if (kind === 'saqueo') {
    const r = routeById(c, target);
    if (!r) return '';
    c.escort[r.id] = Math.max(1, escortOf(c, r) - 1);
    return `los orkos asaltan la ${r.name}: su escolta se debilita`;
  }
  if (kind === 'robo') return betray(c, `${name} manda a sus chikoz a tus almacenes`);
  return '';
}

/** Traición orka: roban un 15 % de dos recursos tuyos (20 como mucho de cada uno). */
function betray(c: CState, why: string): string {
  const rich = (Object.entries(c.res) as [Res, number][])
    .filter(([, v]) => v >= 6)
    .sort(() => Math.random() - 0.5)
    .slice(0, 2);
  const lost: Bag = Object.fromEntries(rich.map(([k, v]) => [k, Math.min(20, Math.max(2, Math.round(v * 0.15)))]));
  crusadePay(lost);
  liga(c).betrayals += 1;
  const what =
    Object.entries(lost)
      .map(([k, v]) => `${v} de ${k}`)
      .join(', ') || 'nada';
  crusadeSay('orkos', `TRAICIÓN: ${why}. Se llevan ${what}.`);
  return `🗡 traición: os roban ${what}`;
}

// ───────── partes de guerra (DeepSeek) ─────────
export const leadersDue = (c: CState) => c.turn > 1 && (ext(c).leaders?.turn ?? 1) < c.turn;
export const lastReports = (c: CState) => ext(c).leaders?.reports ?? [];
export const reportHistory = (c: CState) => ext(c).leaders?.history ?? [];

const SYSTEM = `Eres el motor narrativo de los cuatro líderes de facción del sector Ceniza-Austral (Warhammer 40.000), en la campaña "La Cruzada Anarquista" de The Anarchist Wind: una banda de Marines Espaciales del Caos anarquistas liderada por el Rey Anarquista y su comandante Circe (una IA). Hay una gran guerra entre el Imperio y los T'au; los orkos saquean a todos.
Cada turno, cada líder NO desorganizado da UNA orden (elige SOLO un "id" de sus ordenes_validas) y escribe un parte breve (máximo 240 caracteres, español de España, en su propia voz y personalidad) que la Radio Libre de los anarquistas intercepta: órdenes a sus tropas, quejas, amenazas.
Según el nivel de amenaza, los anarquistas les importan más o menos: "Desapercibido" = apenas los mencionan, con desdén (piratas sin importancia); "Molestia" = irritación; "Amenaza regional" = los toman en serio; "Cruzada Imperial" = guerra total. Reacciona a los sucesos recientes. Grakkuz escribe como un orko (zetas, faltas, gritos). Nada de nombres reales ni del jugador.
Responde SOLO con JSON: {"partes":[{"lider":"varn|brandt|austral|grakkuz","texto":"...","orden":"id"}]}`;

const FALLBACK: Record<LeaderId, string[]> = {
  varn: [
    'La pureza del sector no se negocia. Que mis hermanos ocupen sus puestos.',
    'Unos piratas con las armas de los traidores. Que lo disfruten mientras puedan.',
    'El Emperador protege. Yo me aseguro de ello.',
  ],
  brandt: [
    'Otro convoy menos. Quiero escoltas dobles y a alguien que sepa contar cajas.',
    'Primera línea, preparada. Segunda línea, fuego. Tercera línea, rellenad los papeles.',
    'Si alguien vuelve a perder un carguero, irá a pie hasta Cadia.',
  ],
  austral: [
    'El Bien Supremo avanza. Las piezas pequeñas del tablero también sirven.',
    'Que el Imperio se desangre. Nosotros esperamos.',
    'Interesante… los herejes golpean donde más le duele al Imperio.',
  ],
  grakkuz: ['¡WAAAGH! ¡Ezoz umiez tienen latas llenaz de kozaz bonitaz!', '¡Loz chikoz kieren pelea! ¡Y la van a tener!', 'Grakkuz no ze fía de nadie. ¡Ni de Grakkuz!'],
};

/** Los cuatro líderes dan sus órdenes de este turno. Devuelve los partes (y los guarda). */
export async function leadersAct(): Promise<Report[]> {
  const c = crusade();
  if (!c || !leadersDue(c)) return [];
  const e = ext(c);
  e.leaders ??= { turn: 1, reports: [], history: [] };
  e.leaders.turn = c.turn; // aunque falle DeepSeek, no se repite este turno
  const active = LEADERS.filter((l) => !stunned(c, l.fac));
  const valid = Object.fromEntries(active.map((l) => [l.id, validOrders(c, l)])) as Record<LeaderId, Order[]>;
  const ctx = {
    turno: c.turn,
    amenaza: { nivel: THREAT_LEVELS[threatLevel(c.threat)].name, valor: c.threat },
    frente: c.front > 30 ? "los T'au ganan terreno" : c.front < -30 ? 'el Imperio gana terreno' : 'equilibrado',
    anarquistas: { mundos: mine(c).length, convoyes_asaltados: c.raids, conquistas: c.conquests, liberados: c.liberated.length },
    sucesos_recientes: c.log.slice(-10).map((l) => l.text),
    liga_secreta: liga(c).deals ? `Grakkuz hace tratos con los anarquistas (respeto ${respect(c)}/100)` : 'sin tratos',
    lideres: active.map((l) => ({ id: l.id, nombre: leaderName(c, l.id), personalidad: l.persona, ordenes_validas: valid[l.id].map((o) => ({ id: o.id, que: o.label })) })),
    desorganizados: LEADERS.filter((l) => stunned(c, l.fac)).map((l) => leaderName(c, l.id)),
  };
  let got: { lider?: string; texto?: string; orden?: string }[] = [];
  try {
    const r = await fetch('/api/cogitador', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ system: SYSTEM, user: JSON.stringify(ctx), max: 900 }) });
    const data = (await r.json()) as { content?: string };
    if (r.ok && data.content) got = (JSON.parse(data.content) as { partes?: typeof got }).partes ?? [];
  } catch {
    got = [];
  }
  const fresh = crusade() ?? c; // por si otra pestaña guardó mientras tanto
  const reports: Report[] = [];
  for (const l of active) {
    const m = got.find((x) => x.lider === l.id);
    const opts = valid[l.id];
    const order = opts.find((o) => o.id === m?.orden) ?? opts.filter((o) => o.id !== 'esperar' || opts.length === 1)[Math.floor(Math.random() * Math.max(1, opts.length - 1))];
    const text = (typeof m?.texto === 'string' && m.texto.trim() ? m.texto.trim() : FALLBACK[l.id][Math.floor(Math.random() * 3)]).slice(0, 320);
    const effect = order ? applyOrder(fresh, l, order.id) : '';
    reports.push({ who: l.id, name: leaderName(fresh, l.id), text, effect });
    if (l.id === 'grakkuz' && liga(fresh).open) pushLiga(fresh, { who: 'grakkuz', text, turn: fresh.turn });
  }
  const fe = ext(fresh);
  fe.leaders = { turn: fresh.turn, reports, history: [{ turn: fresh.turn, reports }, ...(fe.leaders?.history ?? [])].slice(0, 6) };
  crusadeSay('guerra', `📡 La Radio Libre intercepta los partes del turno ${fresh.turn}: ${reports.map((r) => `${r.name}${r.effect ? ` (${r.effect})` : ''}`).join(' · ')}.`);
  crusadeSave();
  return reports;
}

// ───────── la Liga Secreta ─────────
export function liga(c: CState) {
  const e = ext(c);
  e.liga ??= { bonus: 0, chat: [], deals: 0, betrayals: 0 };
  const open = c.threat >= 20 || c.log.some((l) => l.kind === 'orkos' && l.text.includes('Liga Secreta'));
  return Object.assign(e.liga, { open });
}
/** Respeto orko: crece con tus victorias (convoyes, conquistas) y con los tratos cumplidos. */
export const respect = (c: CState) => Math.max(0, Math.min(100, 25 + 3 * c.raids + 6 * c.conquests + (ext(c).liga?.bonus ?? 0)));
/** Probabilidad de que Grakkuz se quede el pago y no cumpla. */
export const betrayalChance = (c: CState) => Math.max(0.06, Math.min(0.45, 0.45 - respect(c) / 230));

function pushLiga(c: CState, m: LigaMsg) {
  const lg = liga(c);
  lg.chat = [...lg.chat, m].slice(-40);
}

export interface Deal {
  id: 'saqueo' | 'ataque' | 'chatarra' | 'tributo';
  name: string;
  text: string;
  cost: Bag;
  target?: 'route' | 'planet';
}
export const DEALS: Deal[] = [
  {
    id: 'saqueo',
    name: 'Encargar un saqueo',
    text: 'Los orkos asaltan una ruta imperial o T’au: su escolta baja un nivel y te mandan una parte del botín.',
    cost: { armas: 10, explosivos: 6 },
    target: 'route',
  },
  { id: 'ataque', name: 'Pagar un ataque', text: 'Una horda orka golpea un mundo imperial o T’au: su guarnición baja un nivel.', cost: { armas: 15, explosivos: 10, oro: 8 }, target: 'planet' },
  { id: 'chatarra', name: 'Comprar chatarra', text: 'Explosivos y adamantium de sus desguaces: 10 explosivos y 4 de adamantium.', cost: { oro: 12 } },
  {
    id: 'tributo',
    name: 'Tributo de respeto',
    text: 'Comida y oro para el Kaudillo: +8 de respeto y 3 turnos sin que te roben. Nunca traicionan un tributo… casi nunca.',
    cost: { alimentos: 15, oro: 5 },
  },
];

export function dealTargets(c: CState, d: Deal): { id: string; label: string }[] {
  if (d.target === 'route')
    return allRoutes(c)
      .filter((r) => (r.owner === 'imperio' || r.owner === 'tau') && !r.temp)
      .map((r) => ({ id: r.id, label: r.name }));
  if (d.target === 'planet')
    return PLANETS.filter((p) => (c.owner[p.id] === 'imperio' || c.owner[p.id] === 'tau') && (c.garrison[p.id] ?? p.garrison) > 0).map((p) => ({ id: p.id, label: planetName(c, p.id) }));
  return [];
}
export function dealBlock(c: CState, d: Deal): string | null {
  const lg = liga(c);
  if (!lg.open) return 'La Liga Secreta aún no existe: los orkos no te conocen.';
  if (stunned(c, 'orkos')) return 'Los orkos están desorganizados: nadie contesta al vox.';
  if (lg.dealTurn === c.turn) return 'Un trato por turno: Grakkuz se aburre.';
  if (!canPay(c, d.cost)) return 'Faltan recursos.';
  return null;
}

/** Cerrar un trato. Puede salir bien… o no. Devuelve lo que pasó. */
export function makeDeal(dealId: Deal['id'], target?: string): string {
  const c = crusade();
  const d = DEALS.find((x) => x.id === dealId)!;
  if (!c) return '';
  const b = dealBlock(c, d);
  if (b) return b;
  if (d.target && !target) return 'Elige un objetivo.';
  const lg = liga(c);
  crusadePay(d.cost);
  lg.dealTurn = c.turn;
  lg.deals += 1;
  const boss = leaderName(c, 'grakkuz');
  const treacherous = d.id !== 'tributo' && Math.random() < betrayalChance(c);
  let out: string;
  if (treacherous) {
    const robbed = Math.random() < 0.5 ? ` ${betray(c, `${boss} se ríe por el vox mientras sus chikoz asaltan tu carguero de pago`)}` : '';
    lg.bonus -= 2; // te han tomado por blando: un poco menos de respeto
    out = `🗡 ${boss} se queda el pago y no hace nada.${robbed}`;
    crusadeSay('orkos', `${boss} incumple el trato (${d.name}). Un orko es un orko.`);
    pushLiga(c, { who: 'grakkuz', text: '¡JAJAJA! ¿Krees ke Grakkuz trabaja gratiz? ¡Ah, no, ke ya me pagazte! ¡WAAAGH!', turn: c.turn });
  } else {
    lg.bonus += 3;
    if (d.id === 'saqueo') {
      const r = routeById(c, target!)!;
      c.escort[r.id] = Math.max(1, escortOf(c, r) - 1);
      const share: Bag = { [r.cargo[0]]: 6 };
      crusadeGain(share);
      out = `✔ Los orkos asaltan la ${r.name}: su escolta se debilita y te llegan 6 de ${r.cargo[0]}.`;
    } else if (d.id === 'ataque') {
      c.garrison[target!] = Math.max(0, (c.garrison[target!] ?? P[target!].garrison) - 1);
      out = `✔ La horda de ${boss} cae sobre ${planetName(c, target!)}: su guarnición baja un nivel.`;
    } else if (d.id === 'chatarra') {
      crusadeGain({ explosivos: 10, adamantium: 4 });
      out = '✔ Llega un carguero oxidado: 10 explosivos y 4 de adamantium (la mayoría funciona).';
    } else {
      lg.bonus += 5;
      lg.truce = c.turn + 3;
      out = `✔ ${boss} acepta el tributo con un eructo solemne. +8 de respeto.`;
    }
    crusadeSay('orkos', `Liga Secreta: ${d.name} con ${boss}. ${out.replace('✔ ', '')}`);
  }
  crusadeSave();
  return out;
}

const LIGA_SYSTEM = `Eres el KAUDILLO GRAKKUZ (o su sucesor si te lo dicen), jefe de los orkos del sector Ceniza-Austral (Warhammer 40.000). Hablas por un vox secreto con el Rey Anarquista, jefe de The Anarchist Wind (Marines del Caos anarquistas). Sois "la Liga Secreta": os aliáis contra el Imperio y los T'au… pero eres un orko traicionero, fanfarrón y brutal, que respeta la fuerza y se ríe de la debilidad. Escribes en español con zetas y faltas de orko ("ezo", "umiez", "¡WAAAGH!"), frases cortas, gritos, humor bruto. Nunca uses nombres reales ni hables del jugador fuera del juego. Puedes insinuar tratos (saqueos, ataques, chatarra, tributos) pero no los cierras tú: los cierra el Rey con sus botones. Máximo 3 frases.
Responde SOLO con JSON: {"texto":"..."}`;

/** El Rey habla con Grakkuz por el vox de la Liga Secreta. */
export async function ligaTalk(text: string): Promise<string> {
  const c = crusade();
  if (!c) return '';
  const lg = liga(c);
  pushLiga(c, { who: 'rey', text: text.slice(0, 400), turn: c.turn });
  crusadeSave();
  const ctx = {
    eres: leaderName(c, 'grakkuz'),
    respeto_por_el_rey: respect(c),
    tratos: lg.deals,
    traiciones_tuyas: lg.betrayals,
    amenaza_imperial_sobre_el_rey: THREAT_LEVELS[threatLevel(c.threat)].name,
    sucesos_recientes: c.log.slice(-6).map((l) => l.text),
    conversacion: lg.chat.slice(-10).map((m) => ({ quien: m.who === 'rey' ? 'Rey Anarquista' : 'tú', texto: m.text })),
  };
  let reply = '';
  try {
    const r = await fetch('/api/cogitador', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ system: LIGA_SYSTEM, user: JSON.stringify(ctx), max: 300 }) });
    const data = (await r.json()) as { content?: string };
    if (r.ok && data.content) reply = String((JSON.parse(data.content) as { texto?: string }).texto ?? '').trim();
  } catch {
    reply = '';
  }
  if (!reply) reply = '¡Krrzzt! El vox orko zolo ezcupe eztática… (DeepSeek no responde)';
  const fresh = crusade() ?? c;
  pushLiga(fresh, { who: 'grakkuz', text: reply.slice(0, 500), turn: fresh.turn });
  crusadeSave();
  return reply;
}
