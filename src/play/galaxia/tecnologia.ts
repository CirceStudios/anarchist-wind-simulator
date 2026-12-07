// 🌳 Árbol tecnológico sinérgico (según el «Tratado del Árbol Tecnológico»): plantilla canónica, estadísticas reales del
// motor, sinergias multiplicativas acotadas, desbloqueos utilizables (políticas por sector, mejoras de vehículos y
// herramientas, armas), validador de balance y forja de tecnologías nuevas con DeepSeek.
import { galaxy, GRES, gstate, ownerOf, type GRes, type GState } from './estado';
import { ECO } from './escala';

type Bag = Partial<Record<GRes, number>>;

// ───────── ramas ─────────
export type Rama = 'gobierno' | 'logistica' | 'economia' | 'armamento' | 'empireo';
export const RAMAS: Record<Rama, { name: string; sign: string; color: string; text: string }> = {
  gobierno: { name: 'Gobierno', sign: '⚖', color: '#fbbf24', text: 'Leyes vivas: políticas que se asignan a cada sector.' },
  logistica: { name: 'Logística', sign: '🛰', color: '#38bdf8', text: 'Vehículos de transporte, rutas y herramientas de muelle.' },
  economia: { name: 'Minería e industria', sign: '⚙', color: '#a3e635', text: 'Extracción, cosechas, forjas y herramientas de trabajo.' },
  armamento: { name: 'Armamento', sign: '⚔', color: '#f87171', text: 'Penetración, cadencia, blindaje y armas nuevas.' },
  empireo: { name: 'Empíreo', sign: '🔮', color: '#c084fc', text: 'Conocimiento, sigilo y pactos con la disformidad.' },
};

// ───────── estadísticas reales (lista cerrada: cada una mueve un cálculo del juego) ─────────
export type Stat =
  | 'extraccion'
  | 'agro'
  | 'industria'
  | 'conocimiento'
  | 'construccion'
  | 'estabilidad'
  | 'mantenimiento'
  | 'reclutamiento'
  | 'carga'
  | 'velocidad'
  | 'voluntarios'
  | 'casco'
  | 'punteria'
  | 'asalto'
  | 'sigilo'
  | 'coste_naves';
export const STATS: Record<Stat, { name: string; text: string; sector?: boolean; less?: boolean }> = {
  extraccion: { name: 'Extracción', text: 'ceramita, adamantium, oro, diamantes y materia oscura', sector: true },
  agro: { name: 'Cosechas', text: 'alimentos y agua', sector: true },
  industria: { name: 'Industria', text: 'armas, explosivos y bienes de consumo', sector: true },
  conocimiento: { name: 'Conocimiento', text: 'puntos de investigación por turno' },
  construccion: { name: 'Construcción', text: 'velocidad de las obras planetarias', sector: true },
  estabilidad: { name: 'Estabilidad', text: 'menos malestar cuando falta algo y más rápida recuperación', sector: true },
  mantenimiento: { name: 'Mantenimiento', text: 'sueldos y mantenimiento en oro', less: true },
  reclutamiento: { name: 'Reclutamiento', text: 'coste de escuadras y legiones', less: true },
  carga: { name: 'Carga', text: 'bodega de cargueros, barcazas y convoyes' },
  velocidad: { name: 'Velocidad', text: 'velocidad de las flotas' },
  voluntarios: { name: 'Voluntarios', text: 'mano de obra que llega cada turno' },
  casco: { name: 'Blindaje', text: 'casco de tus naves en combate naval' },
  punteria: { name: 'Puntería', text: 'precisión en combate naval' },
  asalto: { name: 'Asalto', text: 'probabilidad de victoria en las batallas terrestres al instante' },
  sigilo: { name: 'Sigilo', text: 'alarma que levantan tus flotas', less: true },
  coste_naves: { name: 'Astilleros', text: 'coste de las naves', less: true },
};
export const STAT_IDS = Object.keys(STATS) as Stat[];
export type Modo = 'aditivo' | 'multiplicativo';
export interface Efecto {
  stat: Stat;
  valor: number; // en puntos porcentuales (+3 = +3 %); en «menos es mejor», +3 = un 3 % más barato
  modo: Modo;
}
export type Condicion = 'siempre' | 'ruta_activa' | 'sector_con_politica' | 'colonia';
export const CONDICIONES: Record<Condicion, string> = {
  siempre: 'siempre',
  ruta_activa: 'solo en convoyes con ruta activa',
  sector_con_politica: 'en sectores con una política activa',
  colonia: 'en sectores con colonia',
};
/** Sinergia: cada 1 % de bono en la estadística fuente multiplica la objetivo por (1 + factor). */
export interface Sinergia {
  fuente: Stat;
  objetivo: Stat;
  factor: number;
  condicion: Condicion;
}
export type UsoTipo = 'politica' | 'mejora' | 'herramienta' | 'arma' | 'regla';
export const USO_TIPOS: Record<UsoTipo, string> = {
  politica: '⚖ Política de sector',
  mejora: '🚚 Mejora de vehículos',
  herramienta: '🔧 Herramienta de trabajo',
  arma: '🗡 Arma nueva',
  regla: '📜 Regla',
};
export interface Uso {
  tipo: UsoTipo;
  id: string;
  nombre: string;
  texto: string;
  efectos: Efecto[]; // política: sobre el sector (salvo estadísticas de imperio); mejora/arma: sobre todo el imperio al equiparla
  coste?: Bag; // coste de equiparla (mejora, herramienta, arma)
}
/** Ficha canónica de una tecnología (plantilla del Tratado). */
export interface TechDef {
  id: string; // id_tec
  rama: Rama;
  tier: number; // 1..5
  unica: boolean; // es_unica (los megaproyectos llegarán en la fase 6)
  prereq: string[];
  efectos: Efecto[];
  sinergias: Sinergia[];
  usos: Uso[];
  coste: { conocimiento: number; recursos: Bag; turnos: number };
  narr: { titulo: string; lema: string; descripcion: string };
  pilar?: boolean; // tronco original del árbol (anterior al Tratado)
  origen?: 'base' | 'deepseek' | 'forja';
  // lo que usa la interfaz antigua
  branch: Rama;
  name: string;
  text: string;
  cost: number;
}

// ───────── límites del validador ─────────
export const TIER_CAP = [0, 6, 7, 8, 10, 12]; // máximo de un efecto estándar por tier
export const TIER_SUM = [0, 8, 10, 13, 16, 20]; // suma de bonos positivos de una tecnología estándar
export const TIER_KNOW = [0, 20, 45, 90, 160, 260];
export const TIER_RES = [0, 0, 15, 30, 60, 100].map((n) => n * ECO); // recursos x100 máximos por tier
export const PENALTY_MIN = -10;
export const SYN_FACTOR_MAX = 0.03;
export const SYN_CAP = 1.25; // ninguna estadística se multiplica por sinergias más de un 25 %
export const POLICY_DELAY = 2; // turnos de asamblea antes de que una política surta efecto

const fx = (stat: Stat, valor: number, modo: Modo = 'aditivo'): Efecto => ({ stat, valor, modo });
const fmtV = (e: Efecto) => `${e.valor > 0 ? '+' : ''}${e.valor}${e.modo === 'multiplicativo' ? ' % (×)' : ' %'}`;
export const efText = (e: Efecto) => `${fmtV(e)} ${STATS[e.stat].name.toLowerCase()}${STATS[e.stat].less ? ' (más barato)' : ''}`;
export const synText = (s: Sinergia) =>
  `cada 1 % de ${STATS[s.fuente].name.toLowerCase()} multiplica ${STATS[s.objetivo].name.toLowerCase()} ×${(1 + s.factor).toFixed(2)} (${CONDICIONES[s.condicion]}, tope ×${SYN_CAP})`;
function describe(t: Omit<TechDef, 'branch' | 'name' | 'text' | 'cost'>): string {
  const parts = [...t.efectos.map(efText), ...t.sinergias.map(synText), ...t.usos.map((u) => `${USO_TIPOS[u.tipo]}: ${u.nombre}`)];
  return parts.join(' · ');
}
function mk(t: Omit<TechDef, 'branch' | 'name' | 'text' | 'cost' | 'sinergias' | 'usos' | 'unica' | 'coste'> & Partial<Pick<TechDef, 'sinergias' | 'usos' | 'coste'>> & { text?: string }): TechDef {
  const base = { unica: false, sinergias: [], usos: [], coste: { conocimiento: TIER_KNOW[t.tier], recursos: {}, turnos: 1 }, origen: 'base' as const, ...t };
  return { ...base, branch: base.rama, name: base.narr.titulo, text: t.text ?? describe(base), cost: base.coste.conocimiento };
}
const N = (titulo: string, lema: string, descripcion: string) => ({ titulo, lema, descripcion });

// ───────── árbol base ─────────
export const BASE_TECHS: TechDef[] = [
  // Gobierno (nuevo: leyes vivas por sector)
  mk({
    id: 'consejos_forja',
    rama: 'gobierno',
    tier: 1,
    prereq: [],
    efectos: [fx('construccion', 4), fx('industria', 2)],
    usos: [
      {
        tipo: 'politica',
        id: 'fragua_continua',
        nombre: 'Turnos de Fragua Continua',
        texto: 'El sector prioriza edificios industriales y extractores: obras más rápidas y forjas encendidas, a costa del desgaste de quien trabaja.',
        efectos: [fx('construccion', 15), fx('industria', 6), fx('estabilidad', -8)],
      },
    ],
    narr: N('Consejos de Forja y Gremio', 'El yunque decide.', 'Los talleres eligen delegados entre chispas: nadie manda, pero nadie descansa.'),
  }),
  mk({
    id: 'asamblea_barrio',
    rama: 'gobierno',
    tier: 1,
    prereq: [],
    efectos: [fx('estabilidad', 5), fx('mantenimiento', 3)],
    usos: [
      {
        tipo: 'politica',
        id: 'autogestion_distrito',
        nombre: 'Autogestión de Distrito',
        texto: 'Asambleas en cada muelle: el malestar se disuelve y las crisis se superan antes, aunque las decisiones tardan (las obras van más lentas).',
        efectos: [fx('estabilidad', 25), fx('construccion', -5)],
      },
    ],
    narr: N('Asamblea de Barrio y Muelles', 'Nadie habla por nosotros.', 'En las dársenas oxidadas se vota a mano alzada; el que no escucha, descarga.'),
  }),
  mk({
    id: 'ley_marcial',
    rama: 'gobierno',
    tier: 2,
    prereq: ['asamblea_barrio'],
    efectos: [fx('asalto', 3), fx('reclutamiento', 3)],
    usos: [
      {
        tipo: 'politica',
        id: 'toque_queda',
        nombre: 'Toque de Queda y Cuartel',
        texto: 'El sector se convierte en bastión: tropas más baratas y asaltos más firmes, pero la producción civil se resiente.',
        efectos: [fx('reclutamiento', 8), fx('asalto', 4), fx('agro', -5), fx('industria', -5)],
      },
    ],
    narr: N('Ley Marcial de Frontera', 'Hasta que el último corsario arda.', 'Sirenas al anochecer, fusiles en cada esquina: la libertad también se defiende.'),
  }),
  mk({
    id: 'carta_autonomia',
    rama: 'gobierno',
    tier: 2,
    prereq: ['consejos_forja'],
    efectos: [fx('estabilidad', 3), fx('mantenimiento', 3)],
    usos: [
      {
        tipo: 'politica',
        id: 'pacto_independencia',
        nombre: 'Pacto de Independencia Local',
        texto: 'El consejo del sector decide sin esperar órdenes lentas de la capital: extrae y cosecha más, pero obedece menos (malestar).',
        efectos: [fx('extraccion', 6), fx('agro', 6), fx('estabilidad', -4)],
      },
    ],
    narr: N('Carta de Autonomía Sectorial', 'Lejos del trono, cerca del fuego.', 'Cada mundo firma su propia carta con tinta de óxido; la capital solo la archiva.'),
  }),
  // Logística (tronco original + ejemplo del Tratado)
  mk({
    id: 'rutas_ocultas',
    rama: 'logistica',
    tier: 1,
    prereq: [],
    efectos: [],
    pilar: true,
    usos: [{ tipo: 'regla', id: 'r_alarma', nombre: '−1 alarma por ruta', texto: 'Tus flotas levantan 1 punto menos de alarma por ruta.', efectos: [] }],
    narr: N('Rutas ocultas', '', ''),
    text: 'Tus flotas levantan 1 punto menos de alarma por ruta.',
  }),
  mk({ id: 'bodegas', rama: 'logistica', tier: 2, prereq: ['rutas_ocultas'], efectos: [fx('carga', 30)], pilar: true, narr: N('Bodegas comunales', '', '') }),
  mk({
    id: 'red_segura',
    rama: 'logistica',
    tier: 3,
    prereq: ['bodegas'],
    efectos: [],
    pilar: true,
    usos: [{ tipo: 'regla', id: 'r_red', nombre: 'Red con Amenaza 5', texto: 'La red interna acepta rutas con Amenaza hasta 5 (en vez de 3).', efectos: [] }],
    narr: N('Red de enlaces seguros', '', ''),
    text: 'La red interna acepta rutas con Amenaza hasta 5 (en vez de 3).',
  }),
  mk({ id: 'motores', rama: 'logistica', tier: 4, prereq: ['red_segura'], efectos: [fx('velocidad', 15)], pilar: true, narr: N('Motores de deriva disforme', '', '') }),
  mk({
    id: 'logistica_corredores_sincronizados',
    rama: 'logistica',
    tier: 2,
    prereq: ['rutas_ocultas'],
    efectos: [fx('carga', 4)],
    sinergias: [{ fuente: 'extraccion', objetivo: 'carga', factor: 0.02, condicion: 'ruta_activa' }],
    narr: N('Corredores Sincronizados', 'Cada veta empuja a su carguero.', 'Balizas que laten al ritmo de las minas: cuanto más se arranca, más se carga en cada ruta viva.'),
  }),
  mk({
    id: 'bodegas_reforzadas',
    rama: 'logistica',
    tier: 3,
    prereq: ['logistica_corredores_sincronizados'],
    efectos: [fx('carga', 3)],
    usos: [
      {
        tipo: 'mejora',
        id: 'compartimentos_modulares',
        nombre: 'Bodegas Reforzadas y Compartimentos Modulares',
        texto: 'Se equipa en toda la flota civil: +8 % de carga en cargueros, grandes cargueros y barcazas.',
        efectos: [fx('carga', 8)],
        coste: { ceramita: 30 * ECO, adamantium: 5 * ECO },
      },
    ],
    coste: { conocimiento: TIER_KNOW[3], recursos: { ceramita: 20 * ECO }, turnos: 2 },
    narr: N('Bodegas de Carga Reforzada', 'Remaches calientes, vientres hondos.', 'Cuadernas dobles y mamparos que se pliegan: donde cabía un convoy caben dos.'),
  }),
  mk({
    id: 'toberas_vectoriales',
    rama: 'logistica',
    tier: 3,
    prereq: ['logistica_corredores_sincronizados'],
    efectos: [fx('velocidad', 3)],
    usos: [
      {
        tipo: 'mejora',
        id: 'nucleos_impulso',
        nombre: 'Toberas Vectoriales y Núcleos de Impulso',
        texto: 'Se equipa en todas las flotas: +6 % de velocidad entre sistemas.',
        efectos: [fx('velocidad', 6)],
        coste: { ceramita: 25 * ECO, materia: 4 * ECO },
      },
    ],
    coste: { conocimiento: TIER_KNOW[3], recursos: { ceramita: 15 * ECO }, turnos: 2 },
    narr: N('Toberas de Salto', 'Llegar antes que el miedo.', 'Toberas que escupen fuego azul en ángulos imposibles: los refuerzos llegan humeando.'),
  }),
  mk({
    id: 'gruas_magneticas',
    rama: 'logistica',
    tier: 4,
    prereq: ['bodegas_reforzadas'],
    efectos: [fx('carga', 4)],
    sinergias: [{ fuente: 'industria', objetivo: 'carga', factor: 0.015, condicion: 'ruta_activa' }],
    usos: [
      {
        tipo: 'herramienta',
        id: 'exoherramientas_muelle',
        nombre: 'Exoherramientas y Grúas Magnéticas de Muelle',
        texto: 'Se equipa en todos los puertos: carga y descarga más rápidas (+7 % de carga) y obras algo más ágiles.',
        efectos: [fx('carga', 7), fx('construccion', 3)],
        coste: { ceramita: 30 * ECO, armas: 5 * ECO },
      },
    ],
    coste: { conocimiento: TIER_KNOW[4], recursos: { ceramita: 30 * ECO, adamantium: 10 * ECO }, turnos: 3 },
    narr: N('Grúas Magnéticas de Muelle', 'Que el metal vuele solo.', 'Brazos de hierro que chirrían en la órbita: los muelles industriales tragan y escupen carga sin pausa.'),
  }),
  // Minería e industria
  mk({ id: 'hidroponia', rama: 'economia', tier: 1, prereq: [], efectos: [fx('agro', 25)], pilar: true, narr: N('Hidroponía de la colmena', '', '') }),
  mk({ id: 'mineria', rama: 'economia', tier: 2, prereq: ['hidroponia'], efectos: [fx('extraccion', 25)], pilar: true, narr: N('Minería profunda', '', '') }),
  mk({ id: 'comunas', rama: 'economia', tier: 3, prereq: ['mineria'], efectos: [fx('voluntarios', 30)], pilar: true, narr: N('Comunas libres', '', '') }),
  mk({ id: 'astilleros_libres', rama: 'economia', tier: 4, prereq: ['comunas'], efectos: [fx('coste_naves', 20)], pilar: true, narr: N('Astilleros autogestionados', '', '') }),
  mk({
    id: 'mineria_fractura_termica',
    rama: 'economia',
    tier: 2,
    prereq: ['hidroponia'],
    efectos: [fx('extraccion', 3)],
    usos: [
      {
        tipo: 'herramienta',
        id: 'cinceles_choque_termico',
        nombre: 'Cinceles de Choque Térmico',
        texto: 'Se reparten a las cuadrillas mineras: +5 % de extracción en todo el imperio.',
        efectos: [fx('extraccion', 5)],
        coste: { ceramita: 20 * ECO, explosivos: 5 * ECO },
      },
    ],
    narr: N('Fractura Térmica', 'La roca también tiene miedo.', 'Calor y frío alternos hasta que la veta grita y se abre.'),
  }),
  mk({
    id: 'taladros_microfisura',
    rama: 'economia',
    tier: 3,
    prereq: ['mineria_fractura_termica'],
    efectos: [fx('extraccion', 4), fx('construccion', 2)],
    sinergias: [{ fuente: 'construccion', objetivo: 'extraccion', factor: 0.01, condicion: 'sector_con_politica' }],
    usos: [
      {
        tipo: 'herramienta',
        id: 'taladros_taller',
        nombre: 'Taladros de Microfisura de Taller',
        texto: 'Herramientas para extraer y ensamblar: +3 % de extracción y +4 % de construcción.',
        efectos: [fx('extraccion', 3), fx('construccion', 4)],
        coste: { ceramita: 25 * ECO, adamantium: 5 * ECO },
      },
    ],
    coste: { conocimiento: TIER_KNOW[3], recursos: { ceramita: 20 * ECO }, turnos: 2 },
    narr: N('Taladros de Microfisura', 'Una grieta basta.', 'Puntas finas como un rumor: abren la roca sin derrumbar el túnel.'),
  }),
  mk({
    id: 'forjas_comunales',
    rama: 'economia',
    tier: 3,
    prereq: ['mineria_fractura_termica'],
    efectos: [fx('industria', 6)],
    sinergias: [{ fuente: 'extraccion', objetivo: 'industria', factor: 0.01, condicion: 'colonia' }],
    coste: { conocimiento: TIER_KNOW[3], recursos: { ceramita: 20 * ECO }, turnos: 2 },
    narr: N('Forjas Comunales', 'Lo que sale de la tierra vuelve como arma.', 'Altos hornos que comparten turno con las minas: el mineral entra rojo y sale fusil.'),
  }),
  // Armamento
  mk({ id: 'blindaje', rama: 'armamento', tier: 1, prereq: [], efectos: [fx('casco', 15)], pilar: true, narr: N('Blindaje ablativo', '', '') }),
  mk({ id: 'punteria', rama: 'armamento', tier: 2, prereq: ['blindaje'], efectos: [fx('punteria', 8)], pilar: true, narr: N('Cogitadores de puntería', '', '') }),
  mk({
    id: 'capsulas',
    rama: 'armamento',
    tier: 3,
    prereq: ['punteria'],
    efectos: [],
    pilar: true,
    usos: [{ tipo: 'regla', id: 'r_capsulas', nombre: 'Una unidad más por asalto', texto: 'Una unidad más en cada asalto o abordaje.', efectos: [] }],
    narr: N('Cápsulas de asalto', '', ''),
    text: 'Una unidad más en cada asalto o abordaje.',
  }),
  mk({ id: 'guerrilla', rama: 'armamento', tier: 4, prereq: ['capsulas'], efectos: [fx('asalto', 12)], pilar: true, narr: N('Doctrina guerrillera', '', '') }),
  mk({
    id: 'canones_estriados',
    rama: 'armamento',
    tier: 2,
    prereq: ['blindaje'],
    efectos: [fx('punteria', 4), fx('casco', 2)],
    narr: N('Cañones Estriados de Alta Presión', 'El ánima canta antes del impacto.', 'Estrías talladas a mano en cañones que aún humean: el proyectil sale girando y entra sin pedir permiso.'),
  }),
  mk({
    id: 'refrigeracion_disipacion',
    rama: 'armamento',
    tier: 2,
    prereq: ['blindaje'],
    efectos: [fx('punteria', 3), fx('asalto', 2)],
    narr: N('Refrigeración por Disipación', 'Fuego sostenido, manos frías.', 'Aletas de cobre que lloran vapor: las ráfagas no se cortan nunca.'),
  }),
  mk({
    id: 'cuchillas_plasma',
    rama: 'armamento',
    tier: 3,
    prereq: ['refrigeracion_disipacion'],
    efectos: [fx('asalto', 3)],
    usos: [
      {
        tipo: 'arma',
        id: 'hachas_choque_termico',
        nombre: 'Espadas y Hachas de Choque Térmico',
        texto: 'Armas de asalto y abordaje: +6 % en las batallas terrestres al instante.',
        efectos: [fx('asalto', 6)],
        coste: { armas: 20 * ECO, adamantium: 5 * ECO },
      },
    ],
    coste: { conocimiento: TIER_KNOW[3], recursos: { armas: 15 * ECO }, turnos: 2 },
    narr: N('Forja de Cuchillas de Plasma', 'Que corten hasta la duda.', 'Filos que brillan como estrellas moribundas; el blindaje se abre como papel mojado.'),
  }),
  mk({
    id: 'lanzadores_sismicos',
    rama: 'armamento',
    tier: 4,
    prereq: ['canones_estriados'],
    efectos: [fx('punteria', 3), fx('asalto', 3)],
    usos: [
      {
        tipo: 'arma',
        id: 'morteros_fractura',
        nombre: 'Morteros y Cañones de Fractura',
        texto: 'Rompen trincheras y cascos: +5 % de asalto y +5 % de blindaje efectivo en combate naval.',
        efectos: [fx('asalto', 5), fx('casco', 5)],
        coste: { explosivos: 20 * ECO, armas: 10 * ECO },
      },
    ],
    coste: { conocimiento: TIER_KNOW[4], recursos: { explosivos: 20 * ECO, armas: 10 * ECO }, turnos: 3 },
    narr: N('Lanzadores de Carga Sísmica', 'La tierra también lucha.', 'Proyectiles que no explotan: hacen temblar el suelo hasta que las murallas se arrodillan.'),
  }),
  // Empíreo
  mk({
    id: 'sondas_disformes',
    rama: 'empireo',
    tier: 1,
    prereq: [],
    efectos: [],
    pilar: true,
    usos: [{ tipo: 'regla', id: 'r_sondas', nombre: 'Sondas disformes', texto: 'Las sondas duran 10 turnos, cuestan la mitad, viajan 3 saltos por turno y sondean en 1 turno.', efectos: [] }],
    narr: N('Sondas disformes', '', ''),
    text: 'Las sondas duran 10 turnos, cuestan la mitad, viajan 3 saltos por turno y sondean en 1 turno.',
  }),
  mk({ id: 'lectura', rama: 'empireo', tier: 2, prereq: ['sondas_disformes'], efectos: [fx('conocimiento', 40)], pilar: true, narr: N('Lectura del Empíreo', '', '') }),
  mk({
    id: 'pactos',
    rama: 'empireo',
    tier: 3,
    prereq: ['lectura'],
    efectos: [],
    pilar: true,
    usos: [{ tipo: 'regla', id: 'r_pactos', nombre: '+1 favor', texto: 'Los Dioses Menores te tratan mejor: +1 de favor en cada trato.', efectos: [] }],
    narr: N('Pactos menores', '', ''),
    text: 'Los Dioses Menores te tratan mejor: +1 de favor en cada trato.',
  }),
  mk({
    id: 'velo',
    rama: 'empireo',
    tier: 4,
    prereq: ['pactos'],
    efectos: [fx('sigilo', 10)],
    pilar: true,
    usos: [{ tipo: 'regla', id: 'r_velo', nombre: 'Amenaza −1/turno', texto: 'La Amenaza baja 1 punto más cada turno.', efectos: [] }],
    narr: N('El Velo', '', ''),
    text: 'La Amenaza baja 1 punto más cada turno y tus flotas levantan un 10 % menos de alarma.',
  }),
];

// ───────── estado ─────────
export interface PolSlot {
  id: string; // id del uso de tipo política
  since: number; // turno en que se asignó (surte efecto tras POLICY_DELAY)
}
export interface TecState {
  custom: TechDef[]; // forjadas
  equipped: string[]; // ids de usos equipados (mejoras, herramientas, armas)
  pols: Record<string, PolSlot[]>; // políticas por sector
  forged?: number; // último turno en que se forjó
}
export function tec(g: GState): TecState {
  const e = g as GState & { tec?: TecState };
  e.tec ??= { custom: [], equipped: [], pols: {} };
  return e.tec;
}
const techsOf = (g: GState) => (g as GState & { emp?: { techs: string[] } }).emp?.techs ?? [];
export const allTechs = (g: GState | null = gstate()): TechDef[] => (g ? [...BASE_TECHS, ...tec(g).custom] : BASE_TECHS);
export const techDef = (id: string, g: GState | null = gstate()) => allTechs(g).find((t) => t.id === id);
export const ownedTechs = (g: GState) =>
  techsOf(g)
    .map((id) => techDef(id, g))
    .filter(Boolean) as TechDef[];
export const allUsos = (g: GState) => ownedTechs(g).flatMap((t) => t.usos);
export const usoById = (g: GState, id: string) =>
  allTechs(g)
    .flatMap((t) => t.usos)
    .find((u) => u.id === id);

// ───────── políticas por sector ─────────
const hasColonyIn = (g: GState, sys: string) =>
  Object.entries((g as GState & { eco?: { inst: Record<string, { k: string }[]> } }).eco?.inst ?? {}).some(([k, l]) => k.startsWith(`${sys}:`) && l.some((i) => i.k === 'colonia'));
/** Ranuras de política de un sector: la capital 2, una colonia 1, un puesto de avanzada ninguna. */
export const policySlots = (g: GState, sys: string) => (sys === galaxy(g).home ? 2 : hasColonyIn(g, sys) ? 1 : 0);
export const policiesAt = (g: GState, sys: string) => tec(g).pols[sys] ?? [];
export const policyActive = (g: GState, p: PolSlot) => g.turn >= p.since + POLICY_DELAY;
export const availablePolicies = (g: GState) => allUsos(g).filter((u) => u.tipo === 'politica');
export function policyBlock(g: GState, sys: string, id: string): string | null {
  if (ownerOf(g, sys) !== 'anarquia') return 'Solo en sectores tuyos.';
  const u = usoById(g, id);
  if (!u || u.tipo !== 'politica' || !availablePolicies(g).includes(u)) return 'Esa política no está desbloqueada.';
  const cur = policiesAt(g, sys);
  if (cur.some((p) => p.id === id)) return 'Ya está asignada aquí.';
  if (cur.length >= policySlots(g, sys)) return policySlots(g, sys) ? `Sin ranuras libres (${policySlots(g, sys)}): retira otra antes.` : 'Un puesto de avanzada no tiene gobierno propio.';
  return null;
}
export function setPolicy(g: GState, sys: string, id: string, on: boolean): string | null {
  const t = tec(g);
  if (!on) {
    t.pols[sys] = policiesAt(g, sys).filter((p) => p.id !== id);
    return null;
  }
  const why = policyBlock(g, sys, id);
  if (why) return why;
  (t.pols[sys] ??= []).push({ id, since: g.turn });
  return null;
}

// ───────── equipar mejoras, herramientas y armas ─────────
export const equipable = (g: GState) => allUsos(g).filter((u) => u.tipo === 'mejora' || u.tipo === 'herramienta' || u.tipo === 'arma');
export const isEquipped = (g: GState, id: string) => tec(g).equipped.includes(id);

// ───────── agregación de efectos ─────────
export interface Ctx {
  sys?: string; // efectos de sector (políticas, condiciones de colonia)
  ruta?: boolean; // convoy con ruta activa
}
function effectsFor(g: GState, stat: Stat, ctx: Ctx): Efecto[] {
  const out: Efecto[] = [];
  for (const t of ownedTechs(g)) for (const e of t.efectos) if (e.stat === stat) out.push(e);
  const eq = tec(g).equipped;
  for (const u of equipable(g)) if (eq.includes(u.id)) for (const e of u.efectos) if (e.stat === stat) out.push(e);
  // políticas: las de estadísticas de sector, solo en su sector; las de imperio, desde cualquier sector
  for (const [sys, list] of Object.entries(tec(g).pols)) {
    if (ownerOf(g, sys) !== 'anarquia') continue;
    for (const p of list) {
      if (!policyActive(g, p)) continue;
      const u = usoById(g, p.id);
      if (!u) continue;
      for (const e of u.efectos) if (e.stat === stat && (STATS[stat].sector ? ctx.sys === sys : true)) out.push(e);
    }
  }
  return out;
}
/** Bono porcentual de una estadística (sin sinergias): aditivos sumados y multiplicativos encadenados. */
export function statPct(g: GState | null, stat: Stat, ctx: Ctx = {}): number {
  if (!g) return 0;
  const ef = effectsFor(g, stat, ctx);
  const add = ef.filter((e) => e.modo === 'aditivo').reduce((a, e) => a + e.valor, 0);
  const mul = ef.filter((e) => e.modo === 'multiplicativo').reduce((a, e) => a * (1 + e.valor / 100), 1);
  return Math.round(((1 + add / 100) * mul - 1) * 10000) / 100;
}
const condOk = (g: GState, c: Condicion, ctx: Ctx) =>
  c === 'siempre' ||
  (c === 'ruta_activa' && !!ctx.ruta) ||
  (c === 'colonia' && !!ctx.sys && hasColonyIn(g, ctx.sys)) ||
  (c === 'sector_con_politica' && !!ctx.sys && policiesAt(g, ctx.sys).some((p) => policyActive(g, p)));
/** Multiplicador de sinergias sobre una estadística (encadenado, con tope SYN_CAP). */
export function synergyMult(g: GState | null, stat: Stat, ctx: Ctx = {}): number {
  if (!g) return 1;
  let m = 1;
  for (const t of ownedTechs(g))
    for (const s of t.sinergias) {
      if (s.objetivo !== stat || !condOk(g, s.condicion, ctx)) continue;
      const src = Math.max(0, statPct(g, s.fuente, s.condicion === 'ruta_activa' ? {} : ctx));
      m *= Math.pow(1 + s.factor, src);
    }
  return Math.min(SYN_CAP, m);
}
/** Multiplicador total de una estadística (1 = sin cambios). En «menos es mejor», úsalo como divisor o con lessMult. */
export const statMult = (g: GState | null, stat: Stat, ctx: Ctx = {}) => Math.max(0.1, (1 + statPct(g, stat, ctx) / 100) * synergyMult(g, stat, ctx));
/** Para costes («menos es mejor»): 0,97 = un 3 % más barato. Nunca baja de la mitad. */
export const lessMult = (g: GState | null, stat: Stat, ctx: Ctx = {}) => Math.max(0.5, 1 - (statMult(g, stat, ctx) - 1));
/** Estadística de producción de cada recurso. */
export const statOfRes = (k: GRes): Stat => (k === 'alimentos' || k === 'agua' ? 'agro' : k === 'armas' || k === 'explosivos' || k === 'bienes' ? 'industria' : 'extraccion');

// ───────── validador de plantillas (DeepSeek o forja local) ─────────
export interface Validation {
  ok: boolean;
  def?: TechDef;
  errors: string[];
  fixes: string[];
}
const RAMA_IDS = Object.keys(RAMAS) as Rama[];
const num = (v: unknown) => (typeof v === 'number' ? v : Number(String(v ?? '').replace(/[^0-9.\-]/g, '')));
const clip = (s: unknown, n: number) =>
  String(s ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, n);
const snake = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 48);
/** Revisa (y acota) una ficha en bruto según las reglas del Tratado: límites por tier, prerrequisitos sin ciclos, estadísticas reales, utilidad garantizada. */
export function validateTech(raw: unknown, g: GState | null = gstate()): Validation {
  const errors: string[] = [];
  const fixes: string[] = [];
  const r = (raw ?? {}) as Record<string, unknown>;
  const known = allTechs(g);
  // rama y tier
  let rama = String(r.rama ?? '') as Rama;
  if (!RAMA_IDS.includes(rama)) {
    if (r.rama === 'ingenieria_megaproyectos' || r.rama === 'terraformacion') errors.push('Los megaproyectos y la terraformación llegan en la fase 6.');
    else errors.push(`Rama desconocida: ${String(r.rama)}.`);
    rama = 'economia';
  }
  let tier = Math.round(num(r.tier));
  if (!(tier >= 1 && tier <= 5)) {
    fixes.push(`tier ${String(r.tier)} → 3`);
    tier = 3;
  }
  if (r.es_unica === true) fixes.push('es_unica → false (las tecnologías únicas de megaproyecto llegan en la fase 6)');
  // id
  const nar = (r.semilla_narrativa ?? {}) as Record<string, unknown>;
  const titulo = clip(nar.titulo, 60) || clip(r.id_tec, 60);
  let id = snake(String(r.id_tec ?? titulo));
  if (!id) errors.push('Sin id_tec ni título.');
  const ids = new Set(known.map((t) => t.id));
  if (ids.has(id)) {
    let n = 2;
    while (ids.has(`${id}_${n}`)) n++;
    fixes.push(`id ${id} repetido → ${id}_${n}`);
    id = `${id}_${n}`;
  }
  // prerrequisitos: existen, de tier menor, sin ciclos (los nuevos solo apuntan a nodos ya existentes)
  const pre = (Array.isArray(r.prerrequisitos) ? r.prerrequisitos : []).map((p) => snake(String(typeof p === 'object' && p ? ((p as Record<string, unknown>).id_tec ?? '') : p)));
  const prereq: string[] = [];
  for (const p of pre) {
    const t = known.find((x) => x.id === p);
    if (!t) fixes.push(`prerrequisito inexistente descartado: ${p}`);
    else if (t.tier >= tier) fixes.push(`prerrequisito ${p} de tier ${t.tier} descartado (debe ser menor que ${tier})`);
    else if (!prereq.includes(p)) prereq.push(p);
  }
  if (tier > 1 && !prereq.length) {
    const cand = known.filter((t) => t.rama === rama && t.tier < tier).sort((a, b) => b.tier - a.tier)[0];
    if (cand) {
      prereq.push(cand.id);
      fixes.push(`sin prerrequisitos válidos: se ancla a ${cand.id}`);
    } else errors.push('Un tier mayor que 1 necesita un prerrequisito.');
  }
  // efectos
  const cap = TIER_CAP[tier];
  const efectos: Efecto[] = [];
  for (const e of Array.isArray(r.efectos_estadisticos) ? r.efectos_estadisticos : []) {
    const o = (e ?? {}) as Record<string, unknown>;
    const stat = String(o.stat ?? '') as Stat;
    if (!STAT_IDS.includes(stat)) {
      fixes.push(`estadística inexistente descartada: ${String(o.stat)}`);
      continue;
    }
    let v = num(o.valor);
    if (!Number.isFinite(v) || v === 0) {
      fixes.push(`valor inválido en ${stat}: descartado`);
      continue;
    }
    if (Math.abs(v) < 1 && v !== 0) ((v = v * 100), fixes.push(`${stat}: valor en tanto por uno → ${v} %`));
    const nv = Math.max(PENALTY_MIN, Math.min(cap, Math.round(v)));
    if (nv !== Math.round(v)) fixes.push(`${stat}: ${v} % → ${nv} % (límite del tier ${tier})`);
    efectos.push({ stat, valor: nv, modo: o.modo === 'multiplicativo' ? 'multiplicativo' : 'aditivo' });
  }
  // suma de bonos positivos
  let sum = efectos.filter((e) => e.valor > 0).reduce((a, e) => a + e.valor, 0);
  while (sum > TIER_SUM[tier]) {
    const big = efectos.filter((e) => e.valor > 0).sort((a, b) => b.valor - a.valor)[0];
    big.valor -= 1;
    sum -= 1;
    if (!fixes.includes(`suma de bonos recortada al límite del tier (${TIER_SUM[tier]} %)`)) fixes.push(`suma de bonos recortada al límite del tier (${TIER_SUM[tier]} %)`);
  }
  // sinergias
  const sinergias: Sinergia[] = [];
  for (const s of Array.isArray(r.sinergias_activadas) ? r.sinergias_activadas.slice(0, 2) : []) {
    const o = (s ?? {}) as Record<string, unknown>;
    const fuente = String(o.fuente_stat ?? o.fuente ?? '') as Stat;
    const objetivo = String(o.stat_objetivo ?? o.objetivo ?? '') as Stat;
    if (!STAT_IDS.includes(fuente) || !STAT_IDS.includes(objetivo) || fuente === objetivo) {
      fixes.push('sinergia con estadísticas inexistentes descartada');
      continue;
    }
    let f = num(o.factor_mult ?? o.factor);
    if (f > 1) f = Math.round((f - 1) * 1000) / 1000; // ×1,02 → 0,02
    if (!(f > 0)) {
      fixes.push('sinergia sin factor descartada');
      continue;
    }
    const nf = Math.min(SYN_FACTOR_MAX, Math.round(f * 1000) / 1000);
    if (nf !== f) fixes.push(`factor de sinergia ${f} → ${nf}`);
    const condicion = (Object.keys(CONDICIONES) as Condicion[]).includes(o.condicion as Condicion) ? (o.condicion as Condicion) : 'siempre';
    sinergias.push({ fuente, objetivo, factor: nf, condicion });
  }
  // desbloqueos de uso
  const usos: Uso[] = [];
  for (const u of Array.isArray(r.desbloqueos_uso) ? r.desbloqueos_uso.slice(0, 2) : []) {
    const o = (u ?? {}) as Record<string, unknown>;
    const tipo = String(o.tipo ?? '') as UsoTipo;
    if (!['politica', 'mejora', 'herramienta', 'arma'].includes(tipo)) {
      fixes.push(`desbloqueo de tipo ${String(o.tipo)} descartado`);
      continue;
    }
    const ue: Efecto[] = [];
    for (const e of Array.isArray(o.efectos) ? o.efectos.slice(0, 4) : []) {
      const x = (e ?? {}) as Record<string, unknown>;
      const stat = String(x.stat ?? '') as Stat;
      if (!STAT_IDS.includes(stat)) continue;
      const lim = tipo === 'politica' ? cap * 2 : cap + 2;
      const v = Math.max(PENALTY_MIN, Math.min(lim, Math.round(num(x.valor))));
      if (v) ue.push({ stat, valor: v, modo: 'aditivo' });
    }
    if (!ue.some((e) => e.valor > 0)) {
      fixes.push(`desbloqueo «${clip(o.descripcion ?? o.id_objeto, 30)}» sin efecto real: descartado`);
      continue;
    }
    // una política sin coste en algo es una trampa: si no trae penalización, se le pone una
    if (tipo === 'politica' && !ue.some((e) => e.valor < 0)) {
      ue.push({ stat: 'estabilidad', valor: -3, modo: 'aditivo' });
      fixes.push('política sin fricción: se añade −3 % de estabilidad');
    }
    const coste: Bag = {};
    if (tipo !== 'politica') {
      for (const [k, v] of Object.entries((o.coste_x100 ?? {}) as Record<string, unknown>))
        if (GRES.includes(k as GRes) && k !== 'oro') coste[k as GRes] = Math.max(1, Math.min(40, Math.round(num(v)))) * ECO;
      if (!Object.keys(coste).length) coste.ceramita = (10 + tier * 5) * ECO;
    }
    usos.push({
      tipo,
      id: `${id}__${snake(String(o.id_objeto ?? o.nombre ?? tipo)) || tipo}`,
      nombre: clip(o.nombre ?? o.id_objeto, 60) || 'Desbloqueo',
      texto: clip(o.descripcion, 220),
      efectos: ue,
      coste: tipo === 'politica' ? undefined : coste,
    });
  }
  if (!efectos.length && !usos.length) errors.push('Utilidad garantizada: necesita al menos un efecto estadístico real o un desbloqueo utilizable.');
  // coste y turnos
  const ct = (r.coste_y_turnos ?? {}) as Record<string, unknown>;
  const recursos: Bag = {};
  let tot = 0;
  for (const [k, v] of Object.entries((ct.recursos_x100 ?? {}) as Record<string, unknown>)) {
    if (!GRES.includes(k as GRes)) continue;
    const n = Math.max(0, Math.round(num(v))) * ECO;
    if (n) ((recursos[k as GRes] = n), (tot += n));
  }
  if (tot > TIER_RES[tier] && tot > 0) {
    const k_ = TIER_RES[tier] / tot;
    for (const k of Object.keys(recursos) as GRes[]) recursos[k] = Math.floor(((recursos[k] ?? 0) * k_) / ECO) * ECO;
    fixes.push(`recursos recortados al límite del tier (${TIER_RES[tier]})`);
  }
  const turnos = Math.max(1, Math.min(2 + tier, Math.round(num(ct.turnos_base)) || tier));
  const narr = { titulo: titulo || id, lema: clip(nar.lema, 80), descripcion: clip(nar.descripcion_oscura ?? nar.descripcion, 400) };
  if (errors.length) return { ok: false, errors, fixes };
  const base = { id, rama, tier, unica: false, prereq, efectos, sinergias, usos, coste: { conocimiento: TIER_KNOW[tier], recursos, turnos }, narr, origen: 'deepseek' as const };
  return { ok: true, def: { ...base, branch: rama, name: narr.titulo, text: describe(base), cost: base.coste.conocimiento }, errors, fixes };
}

// ───────── forja: petición a DeepSeek y alternativa local ─────────
export const forgeCost = (tier: number) => ({ oro: 3 * tier * ECO });
export const FORGE_SYSTEM = `Eres la FRAGUA DEL REY ANARQUISTA: forjas tecnologías nuevas para The Anarchist Wind, una legión de Marines del Caos anarquistas (Warhammer 40.000). Devuelves SOLO un objeto JSON con la plantilla canónica, en español y con estas claves exactas:
{"id_tec": snake_case, "rama": la pedida, "tier": el pedido, "es_unica": false, "prerrequisitos": [id_tec existentes de tier menor],
 "efectos_estadisticos": [{"stat", "valor" (puntos porcentuales, normalmente +2 a +6), "modo": "aditivo"|"multiplicativo"}],
 "sinergias_activadas": [{"fuente_stat", "stat_objetivo", "factor_mult" (por cada 1 % de la fuente, p. ej. 1.02), "condicion": "siempre"|"ruta_activa"|"sector_con_politica"|"colonia"}],
 "desbloqueos_uso": [{"tipo": "politica"|"mejora"|"herramienta"|"arma", "id_objeto", "nombre", "descripcion", "efectos": [{"stat","valor"}], "coste_x100": {recurso: número}}],
 "coste_y_turnos": {"recursos_x100": {recurso: número}, "turnos_base": número},
 "semilla_narrativa": {"titulo", "lema", "descripcion_oscura" (2 frases, grimdark, anarquista, apta para leer en voz alta)}}
Reglas: usa SOLO las estadísticas del catálogo que te pasan; cada tecnología debe tener al menos un efecto real o un desbloqueo utilizable; una política siempre tiene una contrapartida negativa; sin nombres reales; no repitas tecnologías existentes.`;
export function forgeRequest(g: GState, rama: Rama, tier: number, intent: string) {
  return {
    rama,
    tier,
    intencion: intent,
    limites: { maximo_por_efecto: TIER_CAP[tier], suma_maxima: TIER_SUM[tier], factor_sinergia_max: 1 + SYN_FACTOR_MAX, recursos_x100_max: TIER_RES[tier] / ECO, turnos_max: 2 + tier },
    estadisticas: Object.fromEntries(STAT_IDS.map((s) => [s, `${STATS[s].name}: ${STATS[s].text}${STATS[s].less ? ' (valor positivo = más barato)' : ''}`])),
    recursos: GRES.filter((k) => k !== 'oro'),
    tecnologias_existentes: allTechs(g).map((t) => ({ id_tec: t.id, rama: t.rama, tier: t.tier, titulo: t.name, investigada: techsOf(g).includes(t.id) })),
  };
}
const LOCAL_WORDS: Record<Rama, { a: string[]; b: string[]; stats: Stat[]; uso: UsoTipo }> = {
  gobierno: {
    a: ['Consejo', 'Carta', 'Asamblea', 'Pacto', 'Fuero'],
    b: ['de los Muelles', 'del Hollín', 'de la Fragua', 'de los Sin Amo', 'del Óxido'],
    stats: ['estabilidad', 'mantenimiento', 'construccion'],
    uso: 'politica',
  },
  logistica: {
    a: ['Balizas', 'Cuadernas', 'Toberas', 'Grúas', 'Corredores'],
    b: ['de Ceniza', 'Sincronizadas', 'del Vacío Lento', 'de Remache Caliente', 'Errantes'],
    stats: ['carga', 'velocidad'],
    uso: 'mejora',
  },
  economia: {
    a: ['Taladros', 'Hornos', 'Cribas', 'Cosechas', 'Fuelles'],
    b: ['de Escoria Viva', 'Comunales', 'del Pozo Hondo', 'de la Veta Roja', 'Hambrientos'],
    stats: ['extraccion', 'industria', 'agro'],
    uso: 'herramienta',
  },
  armamento: {
    a: ['Cañones', 'Hojas', 'Morteros', 'Placas', 'Proyectiles'],
    b: ['de Sierra', 'Estriados', 'de Fractura', 'del Martillo Rojo', 'Ablativos'],
    stats: ['asalto', 'punteria', 'casco'],
    uso: 'arma',
  },
  empireo: { a: ['Lecturas', 'Velos', 'Susurros', 'Glifos', 'Ecos'], b: ['de la Grieta', 'del Otro Lado', 'Sin Nombre', 'de Medianoche', 'Torcidos'], stats: ['conocimiento', 'sigilo'], uso: 'regla' },
};
/** Ficha en bruto generada sin DeepSeek (determinista por semilla y turno): pasa por el mismo validador. */
export function localForge(g: GState, rama: Rama, tier: number): Record<string, unknown> {
  const w = LOCAL_WORDS[rama];
  let h = (g.seed ^ (g.turn * 2654435761) ^ (tier * 97) ^ (tec(g).custom.length * 131)) >>> 0;
  const rnd = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0), h / 4294967296);
  const titulo = `${w.a[Math.floor(rnd() * w.a.length)]} ${w.b[Math.floor(rnd() * w.b.length)]}`;
  const s1 = w.stats[Math.floor(rnd() * w.stats.length)];
  const v = Math.max(2, Math.min(TIER_CAP[tier], 2 + tier + Math.floor(rnd() * 2)));
  const pre = allTechs(g)
    .filter((t) => t.rama === rama && t.tier < tier)
    .sort((a, b) => b.tier - a.tier)
    .slice(0, 1)
    .map((t) => t.id);
  const usos =
    w.uso === 'regla'
      ? []
      : [
          {
            tipo: w.uso,
            id_objeto: snake(titulo),
            nombre: titulo,
            descripcion: w.uso === 'politica' ? 'Una ley del sector con su precio.' : 'Se equipa en todo el imperio.',
            efectos:
              w.uso === 'politica'
                ? [
                    { stat: s1, valor: v * 2 },
                    { stat: 'industria', valor: -4 },
                  ]
                : [{ stat: s1, valor: v }],
            coste_x100: { ceramita: 10 + tier * 5 },
          },
        ];
  return {
    id_tec: snake(titulo),
    rama,
    tier,
    es_unica: false,
    prerrequisitos: pre,
    efectos_estadisticos: [{ stat: s1, valor: Math.max(2, v - 1), modo: 'aditivo' }],
    sinergias_activadas: [],
    desbloqueos_uso: usos,
    coste_y_turnos: { recursos_x100: tier >= 2 ? { ceramita: tier * 5 } : {}, turnos_base: tier },
    semilla_narrativa: {
      titulo,
      lema: 'Lo que se forja juntos no se rompe solo.',
      descripcion_oscura: 'Nació en un taller sin dueño, entre humo y discusiones. Nadie firmó la patente: la firmó el martillo.',
    },
  };
}
