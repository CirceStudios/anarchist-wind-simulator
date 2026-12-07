// 🔮 EL EMPÍREO (fase F). La disformidad como ciencia y como tentación:
//  · Conocimiento (🔮): lo generan los laboratorios sobre anomalías y las naves científicas que las estudian.
//  · Árbol de la Anarquía: cuatro ramas (logística, economía, guerra, empíreo) con efectos reales en la cruzada.
//  · Hallazgos: la primera vez que una nave científica estudia un fenómeno aparece un hallazgo. Al investigarlo,
//    DeepSeek escribe una misión secundaria con un dilema; a veces con un Dios Menor de por medio.
//  · Revelaciones: con cada hito de conocimiento, el Empíreo revela una tecnología ÚNICA inventada por DeepSeek
//    (cinco en toda la cruzada), con nombre y leyenda propios y un efecto de una lista cerrada.
//  · Las facciones enemigas también avanzan: su nivel tecnológico endurece patrullas y defensas.
// Todo lo que llega de DeepSeek se valida y se recorta; si no contesta, hay respaldos escritos a mano.
import { budgetMult } from './politica';
import { postsResearch } from './logistica';
import { PHENOMENA, type Phenomenon } from './gen';
import { ECO, x100 } from './escala';
import { tzeentchResearch } from './obras';
import { galaxy, GRES, GRES_INFO, log, ownerOf, save, type GRes, type GState, gstate } from './estado';
import { fl, shipCount, type ShipCls } from './flotas';
import { network, instOf } from './economia';

type Bag = Partial<Record<GRes, number>>;
export type Branch = 'logistica' | 'economia' | 'guerra' | 'empireo';
export const BRANCHES: Record<Branch, { name: string; sign: string; color: string }> = {
  logistica: { name: 'Logística', sign: '🛰', color: '#38bdf8' },
  economia: { name: 'Economía', sign: '⚙', color: '#a3e635' },
  guerra: { name: 'Guerra', sign: '⚔', color: '#f87171' },
  empireo: { name: 'Empíreo', sign: '🔮', color: '#c084fc' },
};
export interface Tech {
  id: string;
  branch: Branch;
  tier: number; // 1..4: en cada rama se investiga en orden
  name: string;
  text: string;
  cost: number;
}
export const TECHS: Tech[] = [
  { id: 'rutas_ocultas', branch: 'logistica', tier: 1, name: 'Rutas ocultas', text: 'Tus flotas levantan 1 punto menos de alarma por ruta.', cost: 20 },
  { id: 'bodegas', branch: 'logistica', tier: 2, name: 'Bodegas comunales', text: '+30 % de bodega en todos los cargueros.', cost: 45 },
  { id: 'red_segura', branch: 'logistica', tier: 3, name: 'Red de enlaces seguros', text: 'La red interna acepta rutas con Amenaza hasta 5 (en vez de 3).', cost: 90 },
  { id: 'motores', branch: 'logistica', tier: 4, name: 'Motores de deriva disforme', text: '+15 % de velocidad para todas las flotas.', cost: 160 },
  { id: 'hidroponia', branch: 'economia', tier: 1, name: 'Hidroponía de la colmena', text: '+25 % de alimentos y agua.', cost: 20 },
  { id: 'mineria', branch: 'economia', tier: 2, name: 'Minería profunda', text: '+25 % de ceramita, adamantium, oro y diamantes.', cost: 45 },
  { id: 'comunas', branch: 'economia', tier: 3, name: 'Comunas libres', text: '+30 % de voluntarios cada turno.', cost: 90 },
  { id: 'astilleros_libres', branch: 'economia', tier: 4, name: 'Astilleros autogestionados', text: 'Las naves cuestan un 20 % menos.', cost: 160 },
  { id: 'blindaje', branch: 'guerra', tier: 1, name: 'Blindaje ablativo', text: '+15 % de casco en combate naval.', cost: 20 },
  { id: 'punteria', branch: 'guerra', tier: 2, name: 'Cogitadores de puntería', text: '+8 % de precisión en combate naval.', cost: 45 },
  { id: 'capsulas', branch: 'guerra', tier: 3, name: 'Cápsulas de asalto', text: 'Una unidad más en cada asalto o abordaje.', cost: 90 },
  { id: 'guerrilla', branch: 'guerra', tier: 4, name: 'Doctrina guerrillera', text: '+12 % en las batallas resueltas al instante.', cost: 160 },
  { id: 'sondas_disformes', branch: 'empireo', tier: 1, name: 'Sondas disformes', text: 'Las sondas duran 10 turnos, cuestan la mitad, viajan 3 saltos por turno y sondean en 1 turno.', cost: 20 },
  { id: 'lectura', branch: 'empireo', tier: 2, name: 'Lectura del Empíreo', text: '+40 % de conocimiento.', cost: 45 },
  { id: 'pactos', branch: 'empireo', tier: 3, name: 'Pactos menores', text: 'Los Dioses Menores te tratan mejor: +1 de favor en cada trato.', cost: 90 },
  { id: 'velo', branch: 'empireo', tier: 4, name: 'El Velo', text: 'La Amenaza baja 1 punto más cada turno.', cost: 160 },
];
export const techById = Object.fromEntries(TECHS.map((t) => [t.id, t])) as Record<string, Tech>;

/** Efectos posibles de las tecnologías únicas y de los dilemas (lista cerrada: lo que DeepSeek no puede inventar). */
export type UEffect = 'produccion' | 'casco' | 'velo' | 'voluntarios' | 'velocidad' | 'conocimiento' | 'tierra' | 'bodega';
export const UEFFECT: Record<UEffect, { text: (v: number) => string; max: number }> = {
  produccion: { text: (v) => `+${v} % a toda la producción`, max: 15 },
  casco: { text: (v) => `+${v} % de casco en combate naval`, max: 20 },
  velo: { text: (v) => `la Amenaza baja ${v} más por turno`, max: 2 },
  voluntarios: { text: (v) => `+${v} voluntarios por turno`, max: 4 },
  velocidad: { text: (v) => `+${v} % de velocidad de las flotas`, max: 20 },
  conocimiento: { text: (v) => `+${v} % de conocimiento`, max: 40 },
  tierra: { text: (v) => `+${v} % en las batallas al instante`, max: 15 },
  bodega: { text: (v) => `+${v} % de bodega`, max: 30 },
};
export interface Unique {
  name: string;
  text: string;
  effect: UEffect;
  value: number;
  turn: number;
}
export interface MinorGod {
  id: string;
  name: string;
  domain: string;
  wants: string;
  color: string;
}
export const MINOR_GODS: MinorGod[] = [
  { id: 'vharul', name: 'Vharul, el Que Susurra en las Rutas', domain: 'los caminos ocultos y los contrabandistas', wants: 'secretos y rutas nuevas', color: '#a78bfa' },
  { id: 'ossiara', name: 'Ossiara de las Mil Bocas', domain: 'el hambre y la abundancia', wants: 'banquetes y sacrificios de grano', color: '#f472b6' },
  { id: 'kethrax', name: 'Kethrax, Herrero del Vacío', domain: 'el metal que canta y las naves', wants: 'adamantium y naves rotas', color: '#fb923c' },
  { id: 'lumen', name: 'La Llama Sin Nombre', domain: 'la memoria de los mundos muertos', wants: 'conocimiento y ruinas', color: '#facc15' },
  { id: 'mordrae', name: 'Mordrae, Madre de las Tormentas', domain: 'las tormentas disformes', wants: 'caos y naves perdidas', color: '#38bdf8' },
  { id: 'sennach', name: 'Sennach el Encadenado', domain: 'las cadenas rotas y los esclavos liberados', wants: 'que liberes mundos', color: '#ef4444' },
];
export interface Option {
  label: string;
  res?: Bag;
  research?: number;
  threat?: number;
  labor?: number;
  favor?: number;
  ship?: ShipCls;
  text: string; // lo que pasa
}
export interface Finding {
  id: string;
  sys: string;
  phen: Phenomenon;
  turn: number;
  god?: string;
  mission?: { title: string; text: string; options: Option[] };
  done?: string; // opción elegida
}
export interface EmpState {
  research: number; // conocimiento disponible
  total: number; // conocimiento acumulado (para las revelaciones)
  techs: string[];
  unique: Unique[];
  revelations: number; // revelaciones ganadas (hitos alcanzados)
  findings: Finding[];
  studied: string[]; // sistemas cuyo fenómeno ya se estudió
  gods: Record<string, number>; // favor de los Dioses Menores
  foe: Record<'imperio' | 'tau' | 'orkos', number>; // nivel tecnológico enemigo
  income?: number;
  goal?: string; // investigación en curso
  prog?: number; // puntos acumulados en ella
}
export function emp(g: GState): EmpState {
  const e = g as GState & { emp?: EmpState };
  e.emp ??= { research: 0, total: 0, techs: [], unique: [], revelations: 0, findings: [], studied: [], gods: {}, foe: { imperio: 0, tau: 0, orkos: 0 } };
  return e.emp;
}
export const has = (id: string, g: GState | null = gstate()) => !!g && emp(g).techs.includes(id);
export const uniq = (effect: UEffect, g: GState | null = gstate()) =>
  g
    ? emp(g)
        .unique.filter((u) => u.effect === effect)
        .reduce((a, u) => a + u.value, 0)
    : 0;
export const REVELATIONS = [60, 160, 320, 540, 820];
export const MAX_UNIQUE = 5;

// ───────── multiplicadores que usan los demás módulos ─────────
export function prodMult(k: GRes, g: GState | null = gstate()): number {
  let m = 1 + uniq('produccion', g) / 100;
  if ((k === 'alimentos' || k === 'agua') && has('hidroponia', g)) m += 0.25;
  if ((k === 'ceramita' || k === 'adamantium' || k === 'oro' || k === 'diamantes') && has('mineria', g)) m += 0.25;
  return m;
}
export const workersMult = (g: GState | null = gstate()) => 1 + (has('comunas', g) ? 0.3 : 0);
export const workersFlat = (g: GState | null = gstate()) => uniq('voluntarios', g);
export const cargoMult = (g: GState | null = gstate()) => 1 + (has('bodegas', g) ? 0.3 : 0) + uniq('bodega', g) / 100;
export const speedMult = (g: GState | null = gstate()) => 1 + (has('motores', g) ? 0.15 : 0) + uniq('velocidad', g) / 100;
export const shipCostMult = (g: GState | null = gstate()) => (has('astilleros_libres', g) ? 0.8 : 1);
export const safeLane = (g: GState | null = gstate()) => (has('red_segura', g) ? 5 : 3);
export const alarmCut = (g: GState | null = gstate()) => (has('rutas_ocultas', g) ? 1 : 0);
export const threatDecay = (g: GState | null = gstate()) => 1 + (has('velo', g) ? 1 : 0) + uniq('velo', g);
export const navalBonus = (g: GState | null = gstate()) => ({ hp: (has('blindaje', g) ? 15 : 0) + uniq('casco', g), hit: has('punteria', g) ? 8 : 0 });
export const groundBonus = (g: GState | null = gstate()) => (has('guerrilla', g) ? 0.12 : 0) + uniq('tierra', g) / 100;
export const armyBonus = (g: GState | null = gstate()) => (has('capsulas', g) ? 1 : 0);
export const probeTurns = (g: GState | null = gstate()) => (has('sondas_disformes', g) ? 10 : 5);
export const probeCostMult = (g: GState | null = gstate()) => (has('sondas_disformes', g) ? 0.5 : 1);
export const foeLevel = (fac: string, g: GState | null = gstate()) => (g && (fac === 'imperio' || fac === 'tau' || fac === 'orkos') ? emp(g).foe[fac] : 0);

// ───────── conocimiento ─────────
const PHEN_K: Record<Phenomenon, number> = { grieta: 3, veta: 2, ruina: 2.5, nebulosa: 1.5, pecio: 2 };
/** Fuentes de conocimiento por turno. */
export function researchSources(g: GState): { labs: number; ships: number; total: number } {
  const gal = galaxy(g);
  let labs = 0;
  const net = network(g);
  const goldOk = (g.res.oro ?? 0) > 0;
  const goodsOk = (g.res.bienes ?? 0) > 0;
  for (const s of gal.systems) {
    if (ownerOf(g, s.id) !== 'anarquia') continue;
    let sys = 0;
    let libs = 0;
    for (const b of s.bodies)
      for (const i of instOf(g, s.id, b.id)) {
        if (i.k === 'laboratorio') sys += i.lvl * 2 * (b.phenomenon ? PHEN_K[b.phenomenon] : 1);
        // el centro rinde según lo que le llega: fuera de la red, o sin oro o sin bienes, mucho menos
        if (i.k === 'centro') sys += i.lvl * 4 * (net.has(s.id) ? 1 : 0.4) * (goldOk ? 1 : 0.5) * (goodsOk ? 1 : 0.6);
        if (i.k === 'biblioteca') ((sys += i.lvl * 2), (libs += i.lvl));
      }
    labs += sys * (1 + Math.min(0.75, 0.25 * libs)) * budgetMult(g, 'ciencia');
  }
  labs += postsResearch(g); // puestos avanzados y tecnología xenos
  let ships = 0;
  for (const f of fl(g).fleets) {
    const n = f.ships.cientifica ?? 0;
    if (!n || f.prog) continue;
    const an = gal.byId[f.at].bodies.find((b) => b.kind === 'anomalia');
    ships += n * (an?.phenomenon ? 1.5 * PHEN_K[an.phenomenon] : 1);
  }
  const mult = 1 + (has('lectura', g) ? 0.4 : 0) + uniq('conocimiento', g) / 100;
  const tz = tzeentchResearch(g);
  return { labs: Math.round(labs + tz), ships: Math.round(ships), total: Math.round((labs + tz + ships) * mult) };
}

/** Puntos que cuesta una investigación: crece con cada tecnología que ya tienes. */
export const techCost = (t: Tech, g: GState | null = gstate()) => Math.round(t.cost * 1.2 * (1 + 0.3 * (g ? emp(g).techs.length : 0)));
export function researchBlock(g: GState, id: string): string | null {
  const t = techById[id];
  const e = emp(g);
  if (e.techs.includes(id)) return 'Ya la tienes.';
  if (e.goal === id) return 'Ya está en curso.';
  const prev = TECHS.find((x) => x.branch === t.branch && x.tier === t.tier - 1);
  if (prev && !e.techs.includes(prev.id)) return `Primero: ${prev.name}.`;
  return null;
}
/** Elige la investigación en curso. Si cambias a mitad, conservas la mitad de los puntos. */
export function research(id: string): string | null {
  const g = gstate();
  if (!g) return 'No hay cruzada.';
  const why = researchBlock(g, id);
  if (why) return why;
  const e = emp(g);
  if (e.goal && e.prog) e.prog = Math.floor(e.prog / 2);
  e.goal = id;
  e.prog ??= 0;
  log(g, 'sistema', `🔮 Investigación en curso: ${techById[id].name}.`);
  save();
  return null;
}
/** La investigación en curso: puntos, coste y turnos que faltan al ritmo actual. */
export function researchNow(g: GState) {
  const e = emp(g);
  const t = e.goal ? techById[e.goal] : null;
  if (!t) return null;
  const cost = techCost(t, g);
  const inc = researchSources(g).total;
  const prog = e.prog ?? 0;
  return { tech: t, prog, cost, inc, eta: inc ? Math.max(1, Math.ceil((cost - prog) / inc)) : null };
}
/** ¿Hay alguna investigación disponible para elegir? */
export const researchOptions = (g: GState) => TECHS.filter((t) => !researchBlock(g, t.id));

/** Fin de turno del Empíreo: conocimiento, hallazgos, revelaciones y avance enemigo. */
export function empireoTurn(g: GState): string[] {
  const notes: string[] = [];
  const e = emp(g);
  const gal = galaxy(g);
  const inc = researchSources(g).total;
  e.income = inc;
  e.total += inc;
  // el conocimiento llena la investigación en curso; sin ninguna elegida, solo va a la reserva (descifrar, misiones)
  const goal = e.goal ? techById[e.goal] : null;
  if (goal && !e.techs.includes(goal.id)) {
    e.prog = (e.prog ?? 0) + inc;
    const cost = techCost(goal, g);
    if (e.prog >= cost) {
      e.research += e.prog - cost;
      e.techs.push(goal.id);
      e.goal = undefined;
      e.prog = 0;
      notes.push(`🔮 Investigación completada: ${goal.name}. ${goal.text} Elige la siguiente en el Empíreo.`);
      log(g, 'sistema', `🔮 Investigada: ${goal.name}.`);
    }
  } else {
    e.goal = undefined;
    e.research += inc;
  }
  // hallazgos: la primera vez que una nave científica estudia un fenómeno
  for (const f of fl(g).fleets) {
    if (!f.ships.cientifica || f.prog || e.studied.includes(f.at)) continue;
    const an = gal.byId[f.at].bodies.find((b) => b.kind === 'anomalia');
    if (!an?.phenomenon) continue;
    e.studied.push(f.at);
    let h = g.seed ^ g.turn;
    for (const ch of f.at) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
    const god = h % 100 < 45 ? MINOR_GODS[h % MINOR_GODS.length].id : undefined;
    e.findings.push({ id: `h${g.turn}-${f.at}`, sys: f.at, phen: an.phenomenon, turn: g.turn, god });
    notes.push(`🔭 La nave científica de ${f.name} hace un hallazgo en ${gal.byId[f.at].name} (${PHENOMENA[an.phenomenon].name})${god ? '. Algo te observa desde el otro lado.' : '.'}`);
    log(g, 'sistema', `🔭 Hallazgo en ${gal.byId[f.at].name}.`);
  }
  // revelaciones
  while (e.revelations < REVELATIONS.length && e.total >= REVELATIONS[e.revelations]) {
    e.revelations += 1;
    notes.push('✨ El Empíreo se abre: hay una REVELACIÓN esperándote (menú Empíreo).');
  }
  // las facciones enemigas avanzan: con el tiempo y con tu Amenaza
  if (g.turn % 40 === 0)
    for (const k of ['imperio', 'tau', 'orkos'] as const) {
      e.foe[k] += 1 + (k === 'imperio' && g.threat >= 20 ? 1 : 0);
      if (k === 'imperio') notes.push(`⚙ Los Adeptus Mechanicus refuerzan al Imperio: nivel tecnológico ${e.foe[k]}.`);
    }
  return notes;
}
export const pendingRevelations = (g: GState) => emp(g).revelations - emp(g).unique.length;

// ───────── DeepSeek ─────────
async function ask(system: string, user: unknown, max = 700): Promise<Record<string, unknown> | null> {
  try {
    const r = await fetch('/api/cogitador', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ system, user: JSON.stringify(user), max }),
      signal: AbortSignal.timeout(90000),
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
const num = (v: unknown, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(Number(v) || 0)));

const UNIQUE_SYSTEM = `Eres el EMPÍREO, la disformidad de Warhammer 40.000, revelando una tecnología ÚNICA e irrepetible a The Anarchist Wind, una legión de Marines del Caos anarquistas que libera mundos del Imperio, los T'au y los orkos. Inventa una tecnología original, con nombre evocador y una leyenda breve (2 frases) que mezcle ciencia arcana, disformidad y anarquismo. Elige su efecto SOLO de esta lista: produccion, casco, velo, voluntarios, velocidad, conocimiento, tierra, bodega. Tenla en cuenta: el estado de la cruzada que te pasan y las tecnologías únicas que ya existen (no repitas efecto si puedes evitarlo). Nunca uses nombres reales. Español.
Responde SOLO con JSON: {"nombre":"...","leyenda":"...","efecto":"una de la lista"}`;
const FALLBACK_UNIQUE: { nombre: string; leyenda: string; efecto: UEffect }[] = [
  { nombre: 'El Telar de las Asambleas', leyenda: 'Un cogitador que teje las decisiones de mil comunas en un solo pulso. Nadie manda; todo funciona.', efecto: 'produccion' },
  { nombre: 'Casco de Hueso Cantor', leyenda: 'Aleación crecida en la disformidad que se cierra sobre sus heridas entonando himnos prohibidos.', efecto: 'casco' },
  { nombre: 'El Silencio de Vharul', leyenda: 'Las naves aprenden a no existir para los augures imperiales. Solo un murmullo en los registros.', efecto: 'velo' },
  { nombre: 'La Llamada de las Cadenas Rotas', leyenda: 'Una onda psíquica que despierta a los oprimidos en mil mundos. Vienen sin que nadie les llame.', efecto: 'voluntarios' },
  { nombre: 'Velas de Tormenta', leyenda: 'Las corrientes del Empíreo empujan a quien no tiene amo. La tiranía, siempre a contraviento.', efecto: 'velocidad' },
];
/** Revela una tecnología única (DeepSeek). Devuelve la tecnología o un error. */
export async function reveal(snapshot: unknown): Promise<Unique | string> {
  const g0 = gstate();
  if (!g0) return 'No hay cruzada.';
  if (pendingRevelations(g0) <= 0) return 'No hay revelaciones pendientes.';
  if (emp(g0).unique.length >= MAX_UNIQUE) return 'El Empíreo ya ha dicho todo lo que tenía que decir.';
  const existing = emp(g0).unique.map((u) => ({ nombre: u.name, efecto: u.effect }));
  const r = await ask(UNIQUE_SYSTEM, { estado: snapshot, ya_reveladas: existing });
  const g = gstate();
  if (!g || pendingRevelations(g) <= 0) return 'No hay revelaciones pendientes.';
  const fb = FALLBACK_UNIQUE[emp(g).unique.length % FALLBACK_UNIQUE.length];
  const eff = (r && (Object.keys(UEFFECT) as UEffect[]).includes(r.efecto as UEffect) ? r.efecto : fb.efecto) as UEffect;
  const u: Unique = { name: clip(r?.nombre, 60) || fb.nombre, text: clip(r?.leyenda, 300) || fb.leyenda, effect: eff, value: UEFFECT[eff].max, turn: g.turn };
  emp(g).unique.push(u);
  log(g, 'sistema', `✨ Revelación: ${u.name} (${UEFFECT[eff].text(u.value)}).`);
  save();
  return u;
}

const MISSION_SYSTEM = `Eres el narrador de la Gran Cruzada de The Anarchist Wind (Marines del Caos anarquistas, Warhammer 40.000). Una nave científica ha hecho un hallazgo en un fenómeno de la disformidad. Escribe una misión secundaria breve con un DILEMA moral o estratégico interesante (nada de opciones obvias): un título, una situación (3 o 4 frases, tono grimdark, con ironía) y 2 o 3 opciones. Si te pasan un Dios Menor, inclúyelo: quiere algo y ofrece algo. Cada opción tiene consecuencias SOLO de esta lista, con números pequeños: recursos (ceramita, alimentos, agua, armas, explosivos, oro, diamantes, adamantium, materia; entre -30 y +40 cada uno), conocimiento (-20..+40), amenaza (-5..+8), mano_de_obra (-5..+8), favor (del Dios Menor, -3..+3) y nave (opcional: corbeta, destructor o cientifica). Ninguna opción debe ser gratis: lo bueno cuesta algo. Nunca uses nombres reales. Español.
Responde SOLO con JSON: {"titulo":"...","texto":"...","opciones":[{"etiqueta":"...","consecuencia":"lo que pasa, 1 frase","recursos":{"oro":10},"conocimiento":0,"amenaza":0,"mano_de_obra":0,"favor":0,"nave":null}]}`;
function fallbackMission(f: Finding, god?: MinorGod): Finding['mission'] {
  const where = PHENOMENA[f.phen].name.toLowerCase();
  return god
    ? {
        title: `La voz en la ${where}`,
        text: `${god.name}, señor de ${god.domain}, se asoma desde la ${where}. Ofrece un don a cambio de ${god.wants}. Los tripulantes ya sueñan con su voz.`,
        options: [
          { label: 'Aceptar el trato', res: x100({ materia: 10, oro: -15 }), research: 25, favor: 2, threat: 1, text: 'El dios sonríe con demasiados dientes.' },
          { label: 'Rechazarlo y sellar la grieta', research: 10, favor: -2, labor: -2 * ECO, text: 'Algunos tripulantes no despiertan del sueño.' },
        ],
      }
    : {
        title: `Ecos en la ${where}`,
        text: `Los sensores captan una estructura imposible dentro de la ${where}. Estudiarla a fondo exige tiempo, gente y riesgo; venderla, solo discreción.`,
        options: [
          { label: 'Estudiarla a fondo', research: 30, labor: -3 * ECO, text: 'Tres técnicos no vuelven a ser los mismos.' },
          { label: 'Vender los datos a contrabandistas', res: x100({ oro: 25 }), threat: 2, text: 'El oro llega; los rumores, también.' },
        ],
      };
}
/** DeepSeek escribe la misión de un hallazgo. */
export async function investigate(id: string, snapshot: unknown): Promise<string | null> {
  const g0 = gstate();
  const f0 = g0 && emp(g0).findings.find((x) => x.id === id);
  if (!g0 || !f0) return 'Ese hallazgo ya no está.';
  if (f0.mission) return null;
  const god = MINOR_GODS.find((x) => x.id === f0.god);
  const gal = galaxy(g0);
  const r = await ask(MISSION_SYSTEM, {
    sistema: gal.byId[f0.sys].name,
    fenomeno: PHENOMENA[f0.phen].name,
    descripcion: PHENOMENA[f0.phen].text,
    dios_menor: god ? { nombre: god.name, dominio: god.domain, quiere: god.wants, favor_actual: emp(g0).gods[god.id] ?? 0 } : null,
    estado: snapshot,
  });
  const g = gstate();
  const f = g && emp(g).findings.find((x) => x.id === id);
  if (!g || !f) return 'Ese hallazgo ya no está.';
  const opts = Array.isArray(r?.opciones) ? (r!.opciones as Record<string, unknown>[]).slice(0, 3) : [];
  if (r && opts.length >= 2) {
    f.mission = {
      title: clip(r.titulo, 80) || 'Un hallazgo',
      text: clip(r.texto, 700),
      options: opts.map((o) => {
        const res: Bag = {};
        const rr = (o.recursos ?? {}) as Record<string, unknown>;
        for (const k of GRES) if (rr[k] !== undefined) res[k] = num(rr[k], -30, 40) * ECO;
        const ship = ['corbeta', 'destructor', 'cientifica'].includes(String(o.nave)) ? (String(o.nave) as ShipCls) : undefined;
        return {
          label: clip(o.etiqueta, 80) || 'Elegir',
          text: clip(o.consecuencia, 200),
          res,
          research: num(o.conocimiento, -20, 40),
          threat: num(o.amenaza, -5, 8),
          labor: num(o.mano_de_obra, -5, 8) * ECO,
          favor: god ? num(o.favor, -3, 3) : 0,
          ship,
        };
      }),
    };
  } else f.mission = fallbackMission(f, god);
  save();
  return null;
}
/** Elige una opción del dilema y aplica sus consecuencias. */
export function choose(id: string, idx: number, addShip: (sys: string, cls: ShipCls) => void): string[] {
  const g = gstate();
  const f = g && emp(g).findings.find((x) => x.id === id);
  if (!g || !f?.mission || f.done) return [];
  const o = f.mission.options[idx];
  if (!o) return [];
  const e = emp(g);
  const notes = [`${f.mission.title}: «${o.label}». ${o.text}`];
  for (const [k, v] of Object.entries(o.res ?? {})) g.res[k as GRes] = Math.max(0, g.res[k as GRes] + (v ?? 0));
  if (o.research) ((e.research = Math.max(0, e.research + o.research)), (e.total += Math.max(0, o.research)));
  if (o.threat) g.threat = Math.max(0, g.threat + o.threat);
  const ex = g as GState & { eco?: { labor: number } };
  if (o.labor && ex.eco) ex.eco.labor = Math.max(0, ex.eco.labor + o.labor);
  if (f.god && o.favor) e.gods[f.god] = (e.gods[f.god] ?? 0) + o.favor + (o.favor > 0 && has('pactos', g) ? 1 : 0);
  if (o.ship) addShip(f.sys, o.ship);
  const parts = [
    ...Object.entries(o.res ?? {})
      .filter(([, v]) => v)
      .map(([k, v]) => `${(v ?? 0) > 0 ? '+' : ''}${v} ${GRES_INFO[k as GRes].sign}`),
    o.research ? `${o.research > 0 ? '+' : ''}${o.research} 🔮` : '',
    o.threat ? `${o.threat > 0 ? '+' : ''}${o.threat} Amenaza` : '',
    o.labor ? `${o.labor > 0 ? '+' : ''}${o.labor} 👥` : '',
    f.god && o.favor ? `${o.favor > 0 ? '+' : ''}${o.favor} favor de ${MINOR_GODS.find((x) => x.id === f.god)?.name.split(',')[0]}` : '',
    o.ship ? `+1 ${o.ship}` : '',
  ].filter(Boolean);
  if (parts.length) notes.push(parts.join(' · '));
  f.done = o.label;
  // los Dioses Menores con mucho favor dan un regalo; con poco, una maldición
  if (f.god) {
    const fav = e.gods[f.god] ?? 0;
    const god = MINOR_GODS.find((x) => x.id === f.god)!;
    if (fav >= 5) {
      e.gods[f.god] = 1;
      e.research += 40;
      notes.push(`🎁 ${god.name} te bendice: +40 🔮.`);
    } else if (fav <= -4) {
      e.gods[f.god] = 0;
      g.threat += 4;
      notes.push(`🩸 ${god.name} te maldice: tus rutas brillan en los augures imperiales (+4 Amenaza).`);
    }
  }
  log(g, 'sistema', notes[0]);
  save();
  return notes;
}

/** Lo que Circe y los dioses ven del Empíreo. */
export function empSnapshot(g: GState) {
  const e = emp(g);
  return {
    conocimiento: e.research,
    conocimiento_por_turno: e.income ?? 0,
    tecnologias: e.techs.map((id) => techById[id].name),
    tecnologias_unicas: e.unique.map((u) => `${u.name}: ${UEFFECT[u.effect].text(u.value)}`),
    hallazgos_sin_resolver: e.findings.filter((f) => !f.done).length,
    dioses_menores: Object.entries(e.gods).map(([id, v]) => `${MINOR_GODS.find((x) => x.id === id)?.name}: favor ${v}`),
    nivel_tecnologico_enemigo: e.foe,
  };
}
export const shipsWithScience = (g: GState) => fl(g).fleets.filter((f) => (f.ships.cientifica ?? 0) > 0 && shipCount(f));
