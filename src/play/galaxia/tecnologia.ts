// 🌳 Árbol tecnológico sinérgico (según el «Tratado del Árbol Tecnológico»): plantilla canónica, estadísticas reales del
// motor, sinergias multiplicativas acotadas, desbloqueos utilizables (políticas por sector, mejoras de vehículos y
// herramientas, armas), validador de balance y forja de tecnologías nuevas con DeepSeek.
import { galaxy, GRES, gstate, ownerOf, type GRes, type GState } from './estado';
import { ECO, x100 } from './escala';
import { EFFECT_SOURCES } from './efectos';

type Bag = Partial<Record<GRes, number>>;

// ───────── ramas ─────────
export type Rama = 'gobierno' | 'logistica' | 'economia' | 'armamento' | 'empireo' | 'megaproyectos' | 'terraformacion';
export const RAMAS: Record<Rama, { name: string; sign: string; color: string; text: string }> = {
  gobierno: { name: 'Gobierno', sign: '⚖', color: '#fbbf24', text: 'Leyes vivas: políticas que se asignan a cada sector.' },
  logistica: { name: 'Logística', sign: '🛰', color: '#38bdf8', text: 'Vehículos de transporte, rutas y herramientas de muelle.' },
  economia: { name: 'Minería e industria', sign: '⚙', color: '#a3e635', text: 'Extracción, cosechas, forjas y herramientas de trabajo.' },
  armamento: { name: 'Armamento', sign: '⚔', color: '#f87171', text: 'Penetración, cadencia, blindaje y armas nuevas.' },
  empireo: { name: 'Empíreo', sign: '🔮', color: '#c084fc', text: 'Conocimiento, sigilo y pactos con la disformidad.' },
  megaproyectos: { name: 'Megaproyectos', sign: '🏗', color: '#fb923c', text: 'Cadenas que culminan en la Esfera de Dyson Oscura y los Relés.' },
  terraformacion: { name: 'Terraformación', sign: '🌱', color: '#34d399', text: 'Transformar mundos a cambio de recursos y turnos.' },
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
  velocidad: { name: 'Velocidad', text: 'velocidad de las flotas (las rutas más largas que ella cuestan 2 turnos)' },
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
export type UsoTipo = 'politica' | 'mejora' | 'herramienta' | 'arma' | 'regla' | 'proyecto' | 'terraformacion';
export const USO_TIPOS: Record<UsoTipo, string> = {
  politica: '⚖ Política de sector',
  mejora: '🚚 Mejora de vehículos',
  herramienta: '🔧 Herramienta de trabajo',
  arma: '🗡 Arma nueva',
  regla: '📜 Regla',
  proyecto: '🏗 Megaproyecto',
  terraformacion: '🌱 Terraformación',
};
export interface Uso {
  tipo: UsoTipo;
  id: string;
  nombre: string;
  texto: string;
  efectos: Efecto[]; // política: sobre el sector (salvo estadísticas de imperio); mejora/arma: sobre todo el imperio al equiparla
  coste?: Bag; // coste de equiparla (mejora, herramienta, arma)
  tactico?: string; // arma: efecto en las batallas tácticas (clave de vetFx)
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
  pilar?: boolean; // (ya no se usa: el árbol entero sigue la escala del Tratado)
  minTurn?: number; // no se puede investigar antes de este turno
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
function mk(
  t: Omit<TechDef, 'branch' | 'name' | 'text' | 'cost' | 'sinergias' | 'usos' | 'unica' | 'coste'> & Partial<Pick<TechDef, 'sinergias' | 'usos' | 'coste' | 'unica'>> & { text?: string },
): TechDef {
  const base = { unica: false, sinergias: [], usos: [], coste: { conocimiento: TIER_KNOW[t.tier], recursos: {}, turnos: 1 }, origen: 'base' as const, ...t };
  return { ...base, branch: base.rama, name: base.narr.titulo, text: t.text ?? describe(base), cost: base.coste.conocimiento };
}
const N = (titulo: string, lema: string, descripcion: string) => ({ titulo, lema, descripcion });

// ───────── árbol base (escala del Tratado: +2–6 % por nodo; los saltos grandes, en los megaproyectos) ─────────
const pol = (id: string, nombre: string, texto: string, efectos: Efecto[]): Uso => ({ tipo: 'politica', id, nombre, texto, efectos });
const eqp = (tipo: 'mejora' | 'herramienta' | 'arma', id: string, nombre: string, texto: string, efectos: Efecto[], coste: Bag, tactico?: string): Uso => ({
  tipo,
  id,
  nombre,
  texto,
  efectos,
  coste,
  ...(tactico ? { tactico } : {}),
});
const rule = (id: string, nombre: string, texto: string): Uso => ({ tipo: 'regla', id, nombre, texto, efectos: [] });
const C = (conocimiento: number, recursos: Bag = {}, turnos = 1) => ({ conocimiento, recursos: x100(recursos), turnos });
export const BASE_TECHS: TechDef[] = [
  // ⚖ Gobierno
  mk({
    id: 'asamblea_barrio',
    rama: 'gobierno',
    tier: 1,
    prereq: [],
    efectos: [fx('estabilidad', 5), fx('mantenimiento', 3)],
    usos: [
      pol('autogestion_distrito', 'Autogestión de Distrito', 'Asambleas en cada muelle: el malestar se disuelve y las crisis se superan antes, aunque las decisiones tardan (obras más lentas).', [
        fx('estabilidad', 12),
        fx('construccion', -5),
      ]),
    ],
    narr: N('Asamblea de Barrio y Muelles', 'Nadie habla por nosotros.', 'En las dársenas oxidadas se vota a mano alzada; el que no escucha, descarga.'),
  }),
  mk({
    id: 'consejos_forja',
    rama: 'gobierno',
    tier: 1,
    prereq: [],
    efectos: [fx('construccion', 4), fx('industria', 2)],
    usos: [
      pol('fragua_continua', 'Turnos de Fragua Continua', 'El sector prioriza edificios industriales y extractores: obras más rápidas y forjas encendidas, a costa del desgaste de quien trabaja.', [
        fx('construccion', 12),
        fx('industria', 6),
        fx('estabilidad', -8),
      ]),
    ],
    narr: N('Consejos de Forja y Gremio', 'El yunque decide.', 'Los talleres eligen delegados entre chispas: nadie manda, pero nadie descansa.'),
  }),
  mk({
    id: 'ley_marcial',
    rama: 'gobierno',
    tier: 2,
    prereq: ['asamblea_barrio'],
    efectos: [fx('asalto', 3), fx('reclutamiento', 3)],
    usos: [
      pol('toque_queda', 'Toque de Queda y Cuartel', 'El sector se convierte en bastión: tropas más baratas y asaltos más firmes, pero la producción civil se resiente.', [
        fx('reclutamiento', 10),
        fx('asalto', 6),
        fx('agro', -5),
        fx('industria', -5),
      ]),
    ],
    narr: N('Ley Marcial de Frontera', 'Hasta que el último corsario arda.', 'Sirenas al anochecer, fusiles en cada esquina: la libertad también se defiende.'),
  }),
  mk({
    id: 'carta_autonomia',
    rama: 'gobierno',
    tier: 2,
    prereq: ['consejos_forja'],
    efectos: [fx('estabilidad', 3), fx('mantenimiento', 4)],
    usos: [
      pol('pacto_independencia', 'Pacto de Independencia Local', 'El consejo del sector decide sin esperar órdenes lentas de la capital: extrae y cosecha más, pero obedece menos.', [
        fx('extraccion', 8),
        fx('agro', 8),
        fx('estabilidad', -4),
      ]),
    ],
    narr: N('Carta de Autonomía Sectorial', 'Lejos del trono, cerca del fuego.', 'Cada mundo firma su propia carta con tinta de óxido; la capital solo la archiva.'),
  }),
  mk({
    id: 'tribunales_obreros',
    rama: 'gobierno',
    tier: 3,
    prereq: ['ley_marcial'],
    efectos: [fx('estabilidad', 5), fx('mantenimiento', 5), fx('voluntarios', 3)],
    narr: N('Tribunales Obreros', 'Juzga quien trabaja.', 'Jurados de soldadores y estibadores: las sentencias son cortas y los capataces, escasos.'),
  }),
  mk({
    id: 'federacion_comunas',
    rama: 'gobierno',
    tier: 4,
    prereq: ['tribunales_obreros', 'carta_autonomia'],
    efectos: [fx('voluntarios', 6), fx('estabilidad', 5), fx('mantenimiento', 5)],
    usos: [
      pol('comuna_federada', 'Comuna Federada', 'El sector se federa con sus vecinos: obras compartidas y calma social, pero menos brazos en las minas.', [
        fx('construccion', 10),
        fx('estabilidad', 10),
        fx('extraccion', -5),
      ]),
    ],
    coste: C(TIER_KNOW[4], { bienes: 20 }, 3),
    narr: N('Federación de Comunas', 'Mil mundos, ningún amo.', 'Delegados que viajan en bodegas de carga para votar en asambleas que duran semanas.'),
  }),
  mk({
    id: 'anarquia_galactica',
    rama: 'gobierno',
    tier: 5,
    prereq: ['federacion_comunas'],
    efectos: [fx('voluntarios', 8), fx('estabilidad', 6), fx('mantenimiento', 6)],
    coste: C(TIER_KNOW[5], { bienes: 40, oro: 20 }, 4),
    narr: N('Anarquía Galáctica', 'El vacío tampoco tiene dueño.', 'Ya no hay capital, solo nodos. Cada mundo es un corazón que late por su cuenta y al compás de todos.'),
  }),
  mk({
    id: 'centro_inteligencia',
    rama: 'gobierno',
    tier: 3,
    prereq: ['ley_marcial'],
    efectos: [fx('sigilo', 5), fx('estabilidad', 2)],
    usos: [rule('r_inteligencia', 'Centro de Inteligencia', 'Permite levantar el Centro de Inteligencia en Roca Negra y formar naves espía furtivas (menú Inteligencia).')],
    coste: C(TIER_KNOW[3], { oro: 10 }, 2),
    narr: N('Centro de Inteligencia', 'Saberlo todo, no ser nadie.', 'Una sala sin ventanas bajo los muelles: mapas, cifras robadas y gente que no existe en ningún registro.'),
  }),
  mk({
    id: 'redes_durmientes',
    rama: 'gobierno',
    tier: 4,
    prereq: ['centro_inteligencia'],
    efectos: [fx('sigilo', 7), fx('estabilidad', 3)],
    usos: [rule('r_durmientes', 'Redes durmientes', '+2 plazas de naves espía.')],
    coste: C(TIER_KNOW[4], { oro: 15 }, 3),
    narr: N('Redes Durmientes', 'Ya estamos dentro.', 'Estibadores, escribas y cocineros en mundos enemigos que un día recibirán un mensaje y dejarán de ser quienes eran.'),
  }),
  // 🛰 Logística
  mk({
    id: 'balizas_silenciosas',
    rama: 'logistica',
    tier: 1,
    prereq: [],
    efectos: [fx('sigilo', 5), fx('carga', 3)],
    usos: [rule('r_alarma', '−1 alarma por ruta', 'Tus flotas levantan 1 punto menos de alarma por ruta.')],
    narr: N('Balizas Silenciosas', 'Que nadie oiga nuestros motores.', 'Faros apagados que solo leen los nuestros: rutas que el Imperio no sabe que existen.'),
  }),
  mk({
    id: 'logistica_corredores_sincronizados',
    rama: 'logistica',
    tier: 2,
    prereq: ['balizas_silenciosas'],
    efectos: [fx('carga', 4)],
    sinergias: [{ fuente: 'extraccion', objetivo: 'carga', factor: 0.02, condicion: 'ruta_activa' }],
    narr: N('Corredores Sincronizados', 'Cada veta empuja a su carguero.', 'Balizas que laten al ritmo de las minas: cuanto más se arranca, más se carga en cada ruta viva.'),
  }),
  mk({
    id: 'motores_deriva',
    rama: 'logistica',
    tier: 2,
    prereq: ['balizas_silenciosas'],
    efectos: [fx('velocidad', 6), fx('carga', 2)],
    narr: N('Motores de Deriva', 'Navegar la corriente, no el mapa.', 'Motores que se dejan arrastrar por las mareas del vacío y llegan antes que los que luchan contra ellas.'),
  }),
  mk({
    id: 'bodegas_reforzadas',
    rama: 'logistica',
    tier: 3,
    prereq: ['logistica_corredores_sincronizados'],
    efectos: [fx('carga', 5)],
    usos: [
      eqp(
        'mejora',
        'compartimentos_modulares',
        'Bodegas Reforzadas y Compartimentos Modulares',
        'Se equipa en toda la flota civil: más carga en cargueros, grandes cargueros y barcazas.',
        [fx('carga', 8)],
        { ceramita: 30 * ECO, adamantium: 5 * ECO },
      ),
    ],
    coste: C(TIER_KNOW[3], { ceramita: 20 }, 2),
    narr: N('Bodegas de Carga Reforzada', 'Remaches calientes, vientres hondos.', 'Cuadernas dobles y mamparos que se pliegan: donde cabía un convoy caben dos.'),
  }),
  mk({
    id: 'toberas_vectoriales',
    rama: 'logistica',
    tier: 3,
    prereq: ['motores_deriva'],
    efectos: [fx('velocidad', 5)],
    usos: [
      eqp('mejora', 'nucleos_impulso', 'Toberas Vectoriales y Núcleos de Impulso', 'Se equipa en todas las flotas: más velocidad entre sistemas.', [fx('velocidad', 8)], {
        ceramita: 25 * ECO,
        materia: 4 * ECO,
      }),
    ],
    coste: C(TIER_KNOW[3], { ceramita: 15 }, 2),
    narr: N('Toberas de Salto', 'Llegar antes que el miedo.', 'Toberas que escupen fuego azul en ángulos imposibles: los refuerzos llegan humeando.'),
  }),
  mk({
    id: 'enlaces_blindados',
    rama: 'logistica',
    tier: 3,
    prereq: ['logistica_corredores_sincronizados'],
    efectos: [fx('carga', 3), fx('sigilo', 3)],
    usos: [rule('r_red', 'Red con Amenaza 5', 'La red interna acepta rutas con Amenaza hasta 5 (en vez de 3).')],
    narr: N('Enlaces Blindados', 'La ruta es nuestra aunque arda.', 'Repetidores acorazados en cada salto: los convoyes cruzan donde otros no se atreven.'),
  }),
  mk({
    id: 'gruas_magneticas',
    rama: 'logistica',
    tier: 4,
    prereq: ['bodegas_reforzadas'],
    efectos: [fx('carga', 6)],
    sinergias: [{ fuente: 'industria', objetivo: 'carga', factor: 0.015, condicion: 'ruta_activa' }],
    usos: [
      eqp(
        'herramienta',
        'exoherramientas_muelle',
        'Exoherramientas y Grúas Magnéticas de Muelle',
        'Se equipa en todos los puertos: carga y descarga más rápidas y obras algo más ágiles.',
        [fx('carga', 8), fx('construccion', 4)],
        { ceramita: 30 * ECO, armas: 5 * ECO },
      ),
    ],
    coste: C(TIER_KNOW[4], { ceramita: 30, adamantium: 10 }, 3),
    narr: N('Grúas Magnéticas de Muelle', 'Que el metal vuele solo.', 'Brazos de hierro que chirrían en la órbita: los muelles industriales tragan y escupen carga sin pausa.'),
  }),
  mk({
    id: 'hipervias',
    rama: 'logistica',
    tier: 3,
    prereq: ['motores_deriva'],
    efectos: [fx('velocidad', 4)],
    usos: [rule('r_hipervias', 'Hipervías', 'Por tus sectores y los de la Llama Negra, las flotas recorren 2 saltos por turno (fuera, 1).')],
    coste: C(TIER_KNOW[3], { ceramita: 20, adamantium: 5 }, 2),
    narr: N(
      'Hipervías',
      'Nuestro espacio, nuestras carreteras.',
      'Balizas de salto encadenadas entre los mundos libres: dentro de la red, las flotas cruzan dos sistemas mientras el enemigo cruza uno.',
    ),
  }),
  mk({
    id: 'hipervias_mayores',
    rama: 'logistica',
    tier: 5,
    prereq: ['hipervias', 'toberas_vectoriales'],
    efectos: [fx('velocidad', 6)],
    usos: [rule('r_hipervias2', 'Hipervías mayores', 'Por territorio amigo, las flotas recorren 3 saltos por turno.')],
    coste: C(TIER_KNOW[5], { ceramita: 40, adamantium: 15, materia: 5 }, 4),
    narr: N(
      'Hipervías Mayores',
      'La galaxia se encoge para los libres.',
      'Corredores de salto permanentes, custodiados por las comunas: entre mundos amigos, la distancia es una superstición imperial.',
    ),
  }),
  mk({
    id: 'flota_mercante_libre',
    rama: 'logistica',
    tier: 5,
    prereq: ['gruas_magneticas', 'toberas_vectoriales'],
    efectos: [fx('carga', 8), fx('velocidad', 6), fx('coste_naves', 6)],
    coste: C(TIER_KNOW[5], { ceramita: 50, adamantium: 20 }, 4),
    narr: N('Flota Mercante Libre', 'Ningún puerto nos cierra.', 'Miles de cascos remendados que comercian, contrabandean y votan: la sangre del imperio corre por ellos.'),
  }),
  // ⚙ Minería e industria
  mk({
    id: 'hidroponia_colmena',
    rama: 'economia',
    tier: 1,
    prereq: [],
    efectos: [fx('agro', 6), fx('voluntarios', 2)],
    narr: N('Hidroponía de la Colmena', 'Brotar en la oscuridad.', 'Tanques de fango verde en cada sótano: nadie pasa hambre donde nadie manda.'),
  }),
  mk({
    id: 'pozos_hondos',
    rama: 'economia',
    tier: 1,
    prereq: [],
    efectos: [fx('extraccion', 5), fx('construccion', 2)],
    narr: N('Pozos Hondos', 'Más abajo está lo bueno.', 'Ascensores que bajan tres días; arriba vuelven el mineral y las canciones.'),
  }),
  mk({
    id: 'mineria_fractura_termica',
    rama: 'economia',
    tier: 2,
    prereq: ['pozos_hondos'],
    efectos: [fx('extraccion', 4)],
    usos: [
      eqp('herramienta', 'cinceles_choque_termico', 'Cinceles de Choque Térmico', 'Se reparten a las cuadrillas mineras de todo el imperio.', [fx('extraccion', 6)], {
        ceramita: 20 * ECO,
        explosivos: 5 * ECO,
      }),
    ],
    narr: N('Fractura Térmica', 'La roca también tiene miedo.', 'Calor y frío alternos hasta que la veta grita y se abre.'),
  }),
  mk({
    id: 'granjas_niebla',
    rama: 'economia',
    tier: 2,
    prereq: ['hidroponia_colmena'],
    efectos: [fx('agro', 6), fx('estabilidad', 2)],
    narr: N('Granjas de Niebla', 'Beber el aire.', 'Redes que peinan la niebla tóxica y la convierten en agua y musgo comestible.'),
  }),
  mk({
    id: 'taladros_microfisura',
    rama: 'economia',
    tier: 3,
    prereq: ['mineria_fractura_termica'],
    efectos: [fx('extraccion', 5), fx('construccion', 3)],
    sinergias: [{ fuente: 'construccion', objetivo: 'extraccion', factor: 0.01, condicion: 'sector_con_politica' }],
    usos: [
      eqp('herramienta', 'taladros_taller', 'Taladros de Microfisura de Taller', 'Herramientas para extraer y ensamblar.', [fx('extraccion', 4), fx('construccion', 5)], {
        ceramita: 25 * ECO,
        adamantium: 5 * ECO,
      }),
    ],
    coste: C(TIER_KNOW[3], { ceramita: 20 }, 2),
    narr: N('Taladros de Microfisura', 'Una grieta basta.', 'Puntas finas como un rumor: abren la roca sin derrumbar el túnel.'),
  }),
  mk({
    id: 'forjas_comunales',
    rama: 'economia',
    tier: 3,
    prereq: ['mineria_fractura_termica'],
    efectos: [fx('industria', 7)],
    sinergias: [{ fuente: 'extraccion', objetivo: 'industria', factor: 0.01, condicion: 'colonia' }],
    coste: C(TIER_KNOW[3], { ceramita: 20 }, 2),
    narr: N('Forjas Comunales', 'Lo que sale de la tierra vuelve como arma.', 'Altos hornos que comparten turno con las minas: el mineral entra rojo y sale fusil.'),
  }),
  mk({
    id: 'astilleros_autogestionados',
    rama: 'economia',
    tier: 4,
    prereq: ['forjas_comunales'],
    efectos: [fx('coste_naves', 8), fx('industria', 5)],
    coste: C(TIER_KNOW[4], { ceramita: 30 }, 3),
    narr: N('Astilleros Autogestionados', 'El casco es de quien lo suelda.', 'Gradas sin capataz donde cada remache se discute y ninguno se olvida.'),
  }),
  mk({
    id: 'extraccion_alta_densidad',
    rama: 'economia',
    tier: 4,
    prereq: ['taladros_microfisura'],
    efectos: [fx('extraccion', 8), fx('industria', 4)],
    coste: C(TIER_KNOW[4], { ceramita: 30, explosivos: 10 }, 3),
    narr: N('Extracción de Alta Densidad', 'Exprimir el corazón del mundo.', 'Prensas que comprimen montañas en lingotes; los planetas adelgazan y nosotros engordamos.'),
  }),
  mk({
    id: 'colmenas_sin_amo',
    rama: 'economia',
    tier: 5,
    prereq: ['astilleros_autogestionados', 'extraccion_alta_densidad'],
    efectos: [fx('agro', 7), fx('industria', 7), fx('extraccion', 6)],
    coste: C(TIER_KNOW[5], { ceramita: 50, bienes: 20 }, 4),
    narr: N('Colmenas sin Amo', 'Producir sin obedecer.', 'Ciudades-fábrica que se organizan solas como un enjambre: nadie da órdenes y todo funciona.'),
  }),
  // ⚔ Armamento
  mk({
    id: 'blindaje_ablativo',
    rama: 'armamento',
    tier: 1,
    prereq: [],
    efectos: [fx('casco', 5), fx('asalto', 2)],
    narr: N('Blindaje Ablativo', 'Que se lleve la capa, no la piel.', 'Placas que se desprenden ardiendo a cada impacto: el casco sigue entero.'),
  }),
  mk({
    id: 'cogitadores_punteria',
    rama: 'armamento',
    tier: 1,
    prereq: [],
    efectos: [fx('punteria', 5), fx('casco', 2)],
    narr: N('Cogitadores de Puntería', 'El metal piensa por nosotros.', 'Cerebros de latón que calculan trayectorias mientras sus artilleros cantan.'),
  }),
  mk({
    id: 'canones_estriados',
    rama: 'armamento',
    tier: 2,
    prereq: ['cogitadores_punteria'],
    efectos: [fx('punteria', 4), fx('casco', 2)],
    narr: N('Cañones Estriados de Alta Presión', 'El ánima canta antes del impacto.', 'Estrías talladas a mano en cañones que aún humean: el proyectil sale girando y entra sin pedir permiso.'),
  }),
  mk({
    id: 'refrigeracion_disipacion',
    rama: 'armamento',
    tier: 2,
    prereq: ['blindaje_ablativo'],
    efectos: [fx('punteria', 3), fx('asalto', 3)],
    narr: N('Refrigeración por Disipación', 'Fuego sostenido, manos frías.', 'Aletas de cobre que lloran vapor: las ráfagas no se cortan nunca.'),
  }),
  mk({
    id: 'capsulas_desembarco',
    rama: 'armamento',
    tier: 3,
    prereq: ['refrigeracion_disipacion'],
    efectos: [fx('asalto', 4)],
    usos: [rule('r_capsulas', 'Una unidad más por asalto', 'Una unidad más en cada asalto o abordaje.')],
    narr: N('Cápsulas de Desembarco', 'Caer como una maldición.', 'Ataúdes de hierro que se estrellan en mitad de la plaza y se abren llenos de rabia.'),
  }),
  mk({
    id: 'cuchillas_plasma',
    rama: 'armamento',
    tier: 3,
    prereq: ['refrigeracion_disipacion'],
    efectos: [fx('asalto', 4)],
    usos: [
      eqp(
        'arma',
        'hachas_choque_termico',
        'Espadas y Hachas de Choque Térmico',
        'Armas de asalto y abordaje: en las batallas tácticas, +1 FP en cuerpo a cuerpo.',
        [fx('asalto', 7)],
        { armas: 20 * ECO, adamantium: 5 * ECO },
        'x_sierra',
      ),
    ],
    coste: C(TIER_KNOW[3], { armas: 15 }, 2),
    narr: N('Forja de Cuchillas de Plasma', 'Que corten hasta la duda.', 'Filos que brillan como estrellas moribundas; el blindaje se abre como papel mojado.'),
  }),
  mk({
    id: 'canones_asalto',
    rama: 'armamento',
    tier: 3,
    prereq: ['canones_estriados'],
    efectos: [fx('punteria', 4)],
    usos: [
      eqp(
        'arma',
        'canon_asalto',
        'Cañones de Asalto Rotativos',
        'Volumen de fuego contra infantería: en las batallas tácticas, +1 Fuerza a distancia.',
        [fx('punteria', 6), fx('casco', 2)],
        { armas: 20 * ECO, ceramita: 10 * ECO },
        'x_canon',
      ),
    ],
    coste: C(TIER_KNOW[3], { armas: 15 }, 2),
    narr: N('Cañones de Asalto', 'Que llueva plomo.', 'Seis cañones que giran aullando; detrás de ellos ya no queda nadie de pie.'),
  }),
  mk({
    id: 'lanzadores_sismicos',
    rama: 'armamento',
    tier: 4,
    prereq: ['canones_estriados'],
    efectos: [fx('punteria', 4), fx('asalto', 4)],
    usos: [
      eqp(
        'arma',
        'morteros_fractura',
        'Morteros y Cañones de Fractura',
        'Rompen trincheras y cascos: en las batallas tácticas, +1 FP en armas a distancia de Fuerza 7 o más.',
        [fx('asalto', 6), fx('casco', 6)],
        { explosivos: 20 * ECO, armas: 10 * ECO },
        'x_perfora',
      ),
    ],
    coste: C(TIER_KNOW[4], { explosivos: 20, armas: 10 }, 3),
    narr: N('Lanzadores de Carga Sísmica', 'La tierra también lucha.', 'Proyectiles que no explotan: hacen temblar el suelo hasta que las murallas se arrodillan.'),
  }),
  mk({
    id: 'filos_monomolecular',
    rama: 'armamento',
    tier: 4,
    prereq: ['cuchillas_plasma'],
    efectos: [fx('asalto', 6), fx('casco', 3)],
    usos: [
      eqp(
        'arma',
        'garras_monomolecular',
        'Garras y Filos Monomoleculares',
        'Cortan entre átomos: en las batallas tácticas, +1 Fuerza en cuerpo a cuerpo.',
        [fx('asalto', 8)],
        { adamantium: 10 * ECO, armas: 15 * ECO },
        'x_filo',
      ),
    ],
    coste: C(TIER_KNOW[4], { adamantium: 10 }, 3),
    narr: N('Filos Monomoleculares', 'Más fino que un secreto.', 'Hojas tan delgadas que no se ven: solo se oye el blindaje caer en dos mitades.'),
  }),
  mk({
    id: 'doctrina_guerrillera',
    rama: 'armamento',
    tier: 5,
    prereq: ['capsulas_desembarco', 'lanzadores_sismicos'],
    efectos: [fx('asalto', 10), fx('punteria', 4), fx('sigilo', 4)],
    coste: C(TIER_KNOW[5], { armas: 30, explosivos: 20 }, 4),
    narr: N('Doctrina Guerrillera', 'Golpear y no estar.', 'Cada callejón es una trampa y cada vecino, un soldado. El invasor nunca sabe de dónde le llega el fuego.'),
  }),
  // 🔮 Empíreo
  mk({
    id: 'sondas_del_vacio',
    rama: 'empireo',
    tier: 1,
    prereq: [],
    efectos: [fx('conocimiento', 4)],
    usos: [rule('r_sondas', 'Sondas disformes', 'Las sondas duran 10 turnos, cuestan la mitad, viajan 3 saltos por turno y sondean en 1 turno.')],
    narr: N('Sondas del Vacío', 'Ojos que no parpadean.', 'Cráneos de servidor rellenos de cristal disforme: ven lo que hay y lo que habrá.'),
  }),
  mk({
    id: 'lectura_empireo',
    rama: 'empireo',
    tier: 2,
    prereq: ['sondas_del_vacio'],
    efectos: [fx('conocimiento', 7)],
    narr: N('Lectura del Empíreo', 'Leer las mareas del otro lado.', 'Videntes encadenados a cogitadores: cada pesadilla es una ecuación resuelta.'),
  }),
  mk({
    id: 'pacto_menor',
    rama: 'empireo',
    tier: 3,
    prereq: ['lectura_empireo'],
    efectos: [fx('conocimiento', 5)],
    usos: [rule('r_pactos', '+1 favor', 'Los Dioses Menores te tratan mejor: +1 de favor en cada trato.')],
    narr: N('Pactos Menores', 'Con los pequeños se negocia.', 'No adoramos a nadie, pero tratamos con todos: los dioses pequeños tienen hambre y buen precio.'),
  }),
  mk({
    id: 'cartografia_disforme',
    rama: 'empireo',
    tier: 3,
    prereq: ['lectura_empireo'],
    efectos: [fx('conocimiento', 4), fx('sigilo', 4)],
    narr: N('Cartografía Disforme', 'El mapa sueña.', 'Cartas que cambian solas cada noche; quien sabe leerlas encuentra lo que nadie ha visto.'),
  }),
  mk({
    id: 'velo_del_rey',
    rama: 'empireo',
    tier: 4,
    prereq: ['pacto_menor'],
    efectos: [fx('sigilo', 8)],
    usos: [rule('r_velo', 'Amenaza −1/turno', 'La Amenaza baja 1 punto más cada turno.')],
    coste: C(TIER_KNOW[4], { materia: 10 }, 3),
    narr: N('El Velo del Rey', 'Que nos busquen en sus sueños.', 'Una niebla de la disformidad cubre los mundos libres; los inquisidores se pierden en ella.'),
  }),
  mk({
    id: 'sondeo_automatico',
    rama: 'empireo',
    tier: 4,
    prereq: ['cartografia_disforme'],
    minTurn: 30,
    efectos: [fx('conocimiento', 4)],
    usos: [rule('r_autosondeo', 'Sondeo automático', 'Las naves científicas pueden explorar y sondear solas el sistema sin prospectar más cercano (desde el turno 30).')],
    coste: C(TIER_KNOW[4], { materia: 5 }, 3),
    narr: N('Espíritus Cartógrafos', 'Que la nave elija.', 'Un susurro en el cogitador de navegación decide el rumbo; nunca se equivoca, y nunca explica por qué.'),
  }),
  mk({
    id: 'coro_empireo',
    rama: 'empireo',
    tier: 5,
    prereq: ['velo_del_rey'],
    efectos: [fx('conocimiento', 12), fx('sigilo', 6)],
    coste: C(TIER_KNOW[5], { materia: 20 }, 4),
    narr: N('Coro del Empíreo', 'Mil voces, una respuesta.', 'Videntes de todos los mundos cantan a la vez; la disformidad, por una vez, escucha.'),
  }),
  // 🏗 Megaproyectos
  mk({
    id: 'contencion_flujo_estelar',
    rama: 'megaproyectos',
    tier: 3,
    prereq: ['lectura_empireo'],
    efectos: [fx('conocimiento', 3), fx('industria', 3)],
    coste: C(TIER_KNOW[3], { adamantium: 10 }, 2),
    narr: N('Contención de Flujo Estelar', 'Embotellar el sol.', 'Campos magnéticos que lamen la corona de la estrella y le roban unas gotas de fuego.'),
  }),
  mk({
    id: 'anillos_orbitales',
    rama: 'megaproyectos',
    tier: 4,
    prereq: ['contencion_flujo_estelar'],
    efectos: [fx('construccion', 5), fx('industria', 4)],
    coste: C(TIER_KNOW[4], { ceramita: 30, adamantium: 10 }, 3),
    narr: N('Estabilización de Anillos Orbitales', 'Un cinturón para la estrella.', 'Arcos de metal que giran sin caer: los primeros eslabones de una cadena que rodeará un sol.'),
  }),
  mk({
    id: 'control_termico_nucleo',
    rama: 'megaproyectos',
    tier: 4,
    prereq: ['contencion_flujo_estelar'],
    efectos: [fx('industria', 5), fx('casco', 3)],
    coste: C(TIER_KNOW[4], { diamantes: 5, adamantium: 10 }, 3),
    narr: N('Control Térmico de Núcleo', 'Domar el corazón ardiente.', 'Disipadores del tamaño de lunas que respiran el calor de la estrella sin derretirse.'),
  }),
  mk({
    id: 'proyecto_dyson_oscura',
    rama: 'megaproyectos',
    tier: 5,
    unica: true,
    prereq: ['anillos_orbitales', 'control_termico_nucleo', 'extraccion_alta_densidad'],
    efectos: [],
    usos: [
      {
        tipo: 'proyecto',
        id: 'dyson',
        nombre: 'Esfera de Dyson Oscura',
        texto:
          'Se inicia alrededor de la estrella de un sector tuyo: cuatro etapas que tragan recursos del almacén del sector durante muchos turnos. Cada etapa alimenta sus forjas, el conocimiento y los escudos.',
        efectos: [],
      },
    ],
    coste: C(TIER_KNOW[5] + 100, { adamantium: 40, diamantes: 15, materia: 15 }, 5),
    narr: N(
      'Proyecto de la Esfera de Dyson Oscura',
      'Encerrar una estrella y beber su luz.',
      'Colectores negros que se cierran como un puño alrededor del sol. Cuando la esfera esté completa, la noche será nuestra fábrica.',
    ),
  }),
  mk({
    id: 'cartografia_corredores',
    rama: 'megaproyectos',
    tier: 3,
    prereq: ['motores_deriva'],
    efectos: [fx('velocidad', 4), fx('sigilo', 2)],
    narr: N('Cartografía de Corredores Estelares', 'El vacío tiene atajos.', 'Mapas de las costuras del espacio: donde la realidad está más fina, se puede coser un camino.'),
  }),
  mk({
    id: 'salto_calibrado',
    rama: 'megaproyectos',
    tier: 4,
    prereq: ['cartografia_corredores'],
    efectos: [fx('velocidad', 6)],
    coste: C(TIER_KNOW[4], { materia: 10 }, 3),
    narr: N('Navegación de Salto Calibrada', 'Saltar sin caer.', 'Cálculos que tardan días para un salto que dura un parpadeo; quien se equivoca, no vuelve.'),
  }),
  mk({
    id: 'balizas_transito',
    rama: 'megaproyectos',
    tier: 4,
    prereq: ['cartografia_corredores', 'enlaces_blindados'],
    efectos: [fx('carga', 4), fx('velocidad', 3)],
    coste: C(TIER_KNOW[4], { ceramita: 30 }, 3),
    narr: N('Balizas de Tránsito', 'Faros para los nuestros.', 'Agujas que vibran en la frecuencia de la flota: guían el salto como un hilo en el laberinto.'),
  }),
  mk({
    id: 'reles_transporte',
    rama: 'megaproyectos',
    tier: 5,
    unica: true,
    prereq: ['salto_calibrado', 'balizas_transito'],
    efectos: [],
    usos: [
      {
        tipo: 'proyecto',
        id: 'reles',
        nombre: 'Relés de Transporte Interplanetarios',
        texto: 'Permite levantar relés en tus sectores: una flota parada en un relé salta en un turno a cualquier otro relé tuyo.',
        efectos: [],
      },
    ],
    coste: C(TIER_KNOW[5] + 60, { adamantium: 30, materia: 20 }, 5),
    narr: N('Relés de Transporte Interplanetarios', 'Ningún frente está lejos.', 'Anillos que doblan el espacio entre mundos libres: los refuerzos llegan frescos, rearmados y furiosos.'),
  }),
  // 🌱 Terraformación
  mk({
    id: 'analisis_atmosferico',
    rama: 'terraformacion',
    tier: 2,
    prereq: ['hidroponia_colmena'],
    efectos: [fx('agro', 3), fx('conocimiento', 2)],
    narr: N('Análisis Atmosférico', 'Conocer el veneno.', 'Sondas que tragan el aire de mundos muertos y escupen recetas para resucitarlos.'),
  }),
  mk({
    id: 'sismologia_orbital',
    rama: 'terraformacion',
    tier: 3,
    prereq: ['analisis_atmosferico'],
    efectos: [fx('construccion', 4), fx('extraccion', 3)],
    narr: N('Sismología Orbital', 'Escuchar a la roca.', 'Estetoscopios orbitales sobre la corteza: sabemos dónde va a romperse antes que ella.'),
  }),
  mk({
    id: 'biorremediacion',
    rama: 'terraformacion',
    tier: 3,
    prereq: ['analisis_atmosferico'],
    efectos: [fx('agro', 5), fx('estabilidad', 3)],
    narr: N('Biorremediación', 'Que lo podrido alimente.', 'Hongos que devoran la escoria tóxica y dejan detrás un suelo negro y fértil.'),
  }),
  mk({
    id: 'respirabilidad_basica',
    rama: 'terraformacion',
    tier: 3,
    unica: true,
    prereq: ['analisis_atmosferico'],
    efectos: [],
    usos: [
      { tipo: 'terraformacion', id: 'respirabilidad', nombre: 'Respirabilidad Atmosférica Básica', texto: 'Filtra y sella la atmósfera de un mundo inhóspito hasta hacerlo habitable.', efectos: [] },
    ],
    coste: C(TIER_KNOW[3] + 30, { agua: 20, ceramita: 20 }, 3),
    narr: N('Respirabilidad Atmosférica Básica', 'Darle aliento a la piedra.', 'Cúpulas, filtros y fábricas de gas: el mundo tose durante años hasta que aprende a respirar.'),
  }),
  mk({
    id: 'estabilizacion_tectonica',
    rama: 'terraformacion',
    tier: 4,
    unica: true,
    prereq: ['sismologia_orbital', 'pozos_hondos'],
    efectos: [],
    usos: [{ tipo: 'terraformacion', id: 'tectonica', nombre: 'Estabilización Tectónica y Térmica', texto: 'Calma la corteza: más mineral accesible y obras más seguras en el sector.', efectos: [] }],
    coste: C(TIER_KNOW[4] + 40, { ceramita: 30, explosivos: 15 }, 4),
    narr: N('Estabilización Tectónica', 'Clavar el mundo en su sitio.', 'Agujas de adamantium hasta el manto: los terremotos se callan y las minas bajan sin miedo.'),
  }),
  mk({
    id: 'siembra_biologica',
    rama: 'terraformacion',
    tier: 4,
    unica: true,
    prereq: ['biorremediacion', 'granjas_niebla'],
    efectos: [],
    usos: [
      {
        tipo: 'terraformacion',
        id: 'siembra',
        nombre: 'Siembra Biológica y Suelo Fértil',
        texto: 'Ciclos de agua y biomasa en un mundo habitable: más agua, más cosecha y menos importaciones.',
        efectos: [],
      },
    ],
    coste: C(TIER_KNOW[4] + 40, { alimentos: 30, agua: 30 }, 4),
    narr: N('Siembra Biológica', 'Sembrar un planeta entero.', 'Lluvia de esporas desde la órbita; al año siguiente, el desierto es un pantano lleno de vida.'),
  }),
  mk({
    id: 'bastion_fronterizo',
    rama: 'terraformacion',
    tier: 5,
    unica: true,
    prereq: ['estabilizacion_tectonica', 'ley_marcial'],
    efectos: [],
    usos: [
      {
        tipo: 'terraformacion',
        id: 'bastion',
        nombre: 'Acondicionamiento de Mundo Bastión',
        texto: 'Convierte un mundo disputado en una fortaleza autosuficiente: estabilidad y búnkeres.',
        efectos: [],
      },
    ],
    coste: C(TIER_KNOW[5], { ceramita: 40, armas: 20 }, 4),
    narr: N('Mundo Bastión', 'Este mundo no se rinde.', 'Ciudades enterradas, búnkeres bajo los campos y graneros blindados: el asedio puede durar un siglo.'),
  }),
];
/** Partidas antiguas: tecnología del árbol viejo → su heredera en el árbol del Tratado. */
export const LEGACY: Record<string, string> = {
  rutas_ocultas: 'balizas_silenciosas',
  bodegas: 'logistica_corredores_sincronizados',
  red_segura: 'enlaces_blindados',
  motores: 'motores_deriva',
  hidroponia: 'hidroponia_colmena',
  mineria: 'pozos_hondos',
  comunas: 'asamblea_barrio',
  astilleros_libres: 'astilleros_autogestionados',
  blindaje: 'blindaje_ablativo',
  punteria: 'cogitadores_punteria',
  capsulas: 'capsulas_desembarco',
  guerrilla: 'refrigeracion_disipacion',
  sondas_disformes: 'sondas_del_vacio',
  lectura: 'lectura_empireo',
  pactos: 'pacto_menor',
  velo: 'velo_del_rey',
};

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
  for (const src of EFFECT_SOURCES) out.push(...src(g, stat, ctx));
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
  if ((r.rama as string) === 'ingenieria_megaproyectos') rama = 'megaproyectos';
  if (!RAMA_IDS.includes(rama)) {
    errors.push(`Rama desconocida: ${String(r.rama)}.`);
    rama = 'economia';
  }
  let tier = Math.round(num(r.tier));
  if (!(tier >= 1 && tier <= 5)) {
    fixes.push(`tier ${String(r.tier)} → 3`);
    tier = 3;
  }
  if (r.es_unica === true) fixes.push('es_unica → false (las obras únicas son las del Tratado: Esfera de Dyson, Relés y Terraformación; la fragua forja eslabones)');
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
    // un arma nueva se traduce a la escala táctica según lo que más mejora
    let tactico: string | undefined;
    if (tipo === 'arma') {
      const top = [...ue].sort((a, b) => b.valor - a.valor)[0].stat;
      tactico = top === 'asalto' ? 'x_filo' : top === 'casco' ? 'x_perfora' : 'x_canon';
    }
    usos.push({
      tipo,
      id: `${id}__${snake(String(o.id_objeto ?? o.nombre ?? tipo)) || tipo}`,
      nombre: clip(o.nombre ?? o.id_objeto, 60) || 'Desbloqueo',
      texto: clip(o.descripcion, 220),
      efectos: ue,
      coste: tipo === 'politica' ? undefined : coste,
      ...(tactico ? { tactico } : {}),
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
  megaproyectos: {
    a: ['Andamios', 'Colectores', 'Anillos', 'Vigas', 'Espejos'],
    b: ['de Vacío', 'Estelares', 'del Sol Negro', 'Orbitales', 'de Fusión'],
    stats: ['construccion', 'industria'],
    uso: 'herramienta',
  },
  terraformacion: { a: ['Esporas', 'Filtros', 'Lluvias', 'Raíces', 'Cúpulas'], b: ['de Ceniza', 'Ácidas', 'del Páramo', 'Hondas', 'de Escarcha'], stats: ['agro', 'estabilidad'], uso: 'herramienta' },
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

/** Efectos tácticos (claves de vetFx) de las armas nuevas equipadas: tus unidades los llevan a las batallas de 1.000–3.000 puntos. */
export const tacticalKeys = (g: GState) => [
  ...new Set(
    equipable(g)
      .filter((u) => u.tipo === 'arma' && u.tactico && isEquipped(g, u.id))
      .map((u) => u.tactico!),
  ),
];
