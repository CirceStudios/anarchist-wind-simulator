// 🌳 Árbol tecnológico sinérgico (según el «Tratado del Árbol Tecnológico»): plantilla canónica, estadísticas reales del
// motor, sinergias multiplicativas acotadas, desbloqueos utilizables (políticas por sector, mejoras de vehículos y
// herramientas, armas), validador de balance y forja de tecnologías nuevas con DeepSeek.
import { galaxy, GRES, gstate, ownerOf, type GRes, type GState } from './estado';
import { ECO, x100 } from './escala';
import { EFFECT_SOURCES } from './efectos';
import { getLang, L } from '../../i18n';

type Bag = Partial<Record<GRes, number>>;

// ───────── ramas ─────────
export type Rama = 'industria' | 'flota' | 'guerra' | 'gobierno' | 'empireo';
export const RAMAS: Record<Rama, { name: string; sign: string; color: string; text: string }> = {
  industria: {
    get name() { return L('Industria', 'Industry'); },
    sign: '⚙',
    color: '#a3e635',
    get text() { return L('Más mundos, más casillas, más producción: minas, forjas, terraformación y la Esfera de Dyson.', 'More worlds, more slots, more output: mines, forges, terraforming and the Dyson Sphere.'); },
  },
  flota: {
    get name() { return L('Flota', 'Fleet'); },
    sign: '⚓',
    color: '#38bdf8',
    get text() { return L('Módulos de nave, rutas, convoyes y el navío insignia.', 'Ship modules, lanes, convoys and the flagship.'); },
  },
  guerra: {
    get name() { return L('Guerra', 'War'); },
    sign: '⚔',
    color: '#f87171',
    get text() { return L('Asaltos, legiones, armas y defensas planetarias.', 'Assaults, legions, weapons and planetary defenses.'); },
  },
  gobierno: {
    get name() { return L('Gobierno', 'Government'); },
    sign: '⚖',
    color: '#fbbf24',
    get text() { return L('Políticas de sector, espías y diplomacia.', 'Sector policies, spies and diplomacy.'); },
  },
  empireo: {
    get name() { return L('Empíreo', 'Empyrean'); },
    sign: '🔮',
    color: '#c084fc',
    get text() { return L('Ciencia, disformidad, expediciones y sigilo.', 'Science, the Warp, expeditions and stealth.'); },
  },
};
/** Partidas y forjas con las ramas del Tratado: su rama de la Turbotecnología. */
export const RAMA_VIEJA: Record<string, Rama> = { logistica: 'flota', economia: 'industria', armamento: 'guerra', megaproyectos: 'industria', terraformacion: 'industria' };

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
  | 'coste_naves'
  | 'mant_flota'
  | 'mant_tropas';
export const STATS: Record<Stat, { name: string; text: string; sector?: boolean; less?: boolean }> = {
  extraccion: { get name() { return L('Extracción', 'Extraction'); }, get text() { return L('ceramita, adamantium, oro, diamantes y materia oscura', 'ceramite, adamantium, gold, diamonds, and dark matter'); }, sector: true },
  agro: { get name() { return L('Cosechas', 'Harvests'); }, get text() { return L('alimentos y agua', 'food and water'); }, sector: true },
  industria: { get name() { return L('Industria', 'Industry'); }, get text() { return L('armas, explosivos y bienes de consumo', 'weapons, explosives, and consumer goods'); }, sector: true },
  conocimiento: { get name() { return L('Conocimiento', 'Knowledge'); }, get text() { return L('puntos de investigación por turno', 'research points per turn'); } },
  construccion: { get name() { return L('Construcción', 'Construction'); }, get text() { return L('velocidad de las obras planetarias', 'planetary works speed'); }, sector: true },
  estabilidad: { get name() { return L('Estabilidad', 'Stability'); }, get text() { return L('menos malestar cuando falta algo y más rápida recuperación', 'less unrest during shortages and faster recovery'); }, sector: true },
  mantenimiento: { get name() { return L('Mantenimiento', 'Upkeep'); }, get text() { return L('sueldos y mantenimiento en oro', 'wages and gold upkeep'); }, less: true },
  reclutamiento: { get name() { return L('Reclutamiento', 'Recruitment'); }, get text() { return L('coste de escuadras y legiones', 'cost of squads and legions'); }, less: true },
  carga: { get name() { return L('Carga', 'Cargo'); }, get text() { return L('bodega de cargueros, barcazas y convoyes', 'capacity of freighters, barges, and convoys'); } },
  velocidad: { get name() { return L('Velocidad', 'Speed'); }, get text() { return L('velocidad de las flotas (las rutas más largas que ella cuestan 2 turnos)', 'fleet speed (routes longer than this take 2 turns)'); } },
  voluntarios: { get name() { return L('Voluntarios', 'Volunteers'); }, get text() { return L('mano de obra que llega cada turno', 'workforce arriving each turn'); } },
  casco: { get name() { return L('Blindaje', 'Hull Armor'); }, get text() { return L('casco de tus naves en combate naval', 'hull of your ships in naval combat'); } },
  punteria: { get name() { return L('Puntería', 'Accuracy'); }, get text() { return L('precisión en combate naval', 'precision in naval combat'); } },
  asalto: { get name() { return L('Asalto', 'Assault'); }, get text() { return L('probabilidad de victoria en las batallas terrestres al instante', 'victory chance in instant ground battles'); } },
  sigilo: { get name() { return L('Sigilo', 'Stealth'); }, get text() { return L('alarma que levantan tus flotas', 'alarm raised by your fleets'); }, less: true },
  coste_naves: { get name() { return L('Astilleros', 'Shipyards'); }, get text() { return L('coste de las naves', 'ship cost'); }, less: true },
  mant_flota: { get name() { return L('Mantenimiento de flotas', 'Fleet upkeep'); }, get text() { return L('oro que cuestan tus naves cada turno', 'gold your ships cost each turn'); }, less: true },
  mant_tropas: { get name() { return L('Mantenimiento de tropas', 'Troop upkeep'); }, get text() { return L('oro que cuestan tus escuadras cada turno', 'gold your squads cost each turn'); }, less: true },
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
  get siempre() { return L('siempre', 'always'); },
  get ruta_activa() { return L('solo en convoyes con ruta activa', 'only on convoys with active route'); },
  get sector_con_politica() { return L('en sectores con una política activa', 'in sectors with an active policy'); },
  get colonia() { return L('en sectores con colonia', 'in sectors with a colony'); },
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
  get politica() { return L('⚖ Política de sector', '⚖ Sector policy'); },
  get mejora() { return L('🚚 Mejora de vehículos', '🚚 Vehicle upgrade'); },
  get herramienta() { return L('🔧 Herramienta de trabajo', '🔧 Labor tool'); },
  get arma() { return L('🗡 Arma nueva', '🗡 New weapon'); },
  get regla() { return L('📜 Regla', '📜 Rule'); },
  get proyecto() { return L('🏗 Megaproyecto', '🏗 Megaproject'); },
  get terraformacion() { return L('🌱 Terraformación', '🌱 Terraforming'); },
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
  key?: boolean; // ⭐ Piedra Angular: abre el Tier III de su rama
  unlocks?: string[]; // elementos del juego que desbloquea (ELEMENTS)
  grants?: string[]; // tecnologías del árbol viejo que incluye (sus reglas siguen funcionando)
  eff?: boolean; // nivel de un proyecto de eficiencia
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
export const efText = (e: Efecto) => `${fmtV(e)} ${STATS[e.stat].name.toLowerCase()}${STATS[e.stat].less ? L(' (más barato)', ' (cheaper)') : ''}`;
export const synText = (s: Sinergia) =>
  L(
    `cada 1 % de ${STATS[s.fuente].name.toLowerCase()} multiplica ${STATS[s.objetivo].name.toLowerCase()} ×${(1 + s.factor).toFixed(2)} (${CONDICIONES[s.condicion]}, tope ×${SYN_CAP})`,
    `each 1% of ${STATS[s.fuente].name.toLowerCase()} multiplies ${STATS[s.objetivo].name.toLowerCase()} ×${(1 + s.factor).toFixed(2)} (${CONDICIONES[s.condicion]}, cap ×${SYN_CAP})`,
  );
function describe(t: Omit<TechDef, 'branch' | 'name' | 'text' | 'cost'>): string {
  const un = (t.unlocks ?? []).map((k) => ELEMENTS[k]).filter(Boolean);
  const parts = [...t.efectos.map(efText), ...t.sinergias.map(synText), ...t.usos.map((u) => `${USO_TIPOS[u.tipo]}: ${u.nombre}`)];
  return [un.length ? `${L('Desbloquea', 'Unlocks')}: ${un.map((e) => `${e.sign} ${e.name}${e.nuevo ? ' 🆕' : ''}`).join(', ')}` : '', ...parts].filter(Boolean).join(' · ');
}
function mk(
  t: Omit<TechDef, 'branch' | 'name' | 'text' | 'cost' | 'sinergias' | 'usos' | 'unica' | 'coste'> & Partial<Pick<TechDef, 'sinergias' | 'usos' | 'coste' | 'unica'>> & { text?: string },
): TechDef {
  const base = { unica: false, sinergias: [], usos: [], coste: { conocimiento: TIER_KNOW[t.tier], recursos: {}, turnos: 1 }, origen: 'base' as const, ...t };
  return {
    ...base,
    branch: base.rama,
    get name() { return this.narr.titulo; },
    get text() { return t.text ?? describe(this); },
    cost: base.coste.conocimiento,
  };
}
const N = (titulo: string, lema: string, descripcion: string, enTitulo?: string, enLema?: string, enDescripcion?: string) => ({
  get titulo() { return enTitulo ? L(titulo, enTitulo) : titulo; },
  get lema() { return enLema ? L(lema, enLema) : lema; },
  get descripcion() { return enDescripcion ? L(descripcion, enDescripcion) : descripcion; },
});

// ───────── árbol base (escala del Tratado: +2–6 % por nodo; los saltos grandes, en los megaproyectos) ─────────
const pol = (id: string, nombre: string, texto: string, efectos: Efecto[], enNombre?: string, enTexto?: string): Uso => ({
  tipo: 'politica',
  id,
  get nombre() { return enNombre ? L(nombre, enNombre) : nombre; },
  get texto() { return enTexto ? L(texto, enTexto) : texto; },
  efectos,
});
const eqp = (
  tipo: 'mejora' | 'herramienta' | 'arma',
  id: string,
  nombre: string,
  texto: string,
  efectos: Efecto[],
  coste: Bag,
  tactico?: string,
  enNombre?: string,
  enTexto?: string,
): Uso => ({
  tipo,
  id,
  get nombre() { return enNombre ? L(nombre, enNombre) : nombre; },
  get texto() { return enTexto ? L(texto, enTexto) : texto; },
  efectos,
  coste,
  ...(tactico ? { tactico } : {}),
});
const rule = (id: string, nombre: string, texto: string, enNombre?: string, enTexto?: string): Uso => ({
  tipo: 'regla',
  id,
  get nombre() { return enNombre ? L(nombre, enNombre) : nombre; },
  get texto() { return enTexto ? L(texto, enTexto) : texto; },
  efectos: [],
});
const C = (conocimiento: number, recursos: Bag = {}, turnos = 1) => ({ conocimiento, recursos: x100(recursos), turnos });
/** Catálogo del Tratado (árbol viejo): ya no se investiga; de aquí salen las políticas, armas, mejoras y textos que
 * reutiliza el árbol de la Turbotecnología. */
const TRATADO: TechDef[] = [
  // ⚖ Gobierno
  mk({
    id: 'asamblea_barrio',
    rama: 'gobierno',
    tier: 1,
    prereq: [],
    efectos: [fx('estabilidad', 5), fx('mantenimiento', 3)],
    usos: [
      pol(
        'autogestion_distrito',
        'Autogestión de Distrito',
        'Asambleas en cada muelle: el malestar se disuelve y las crisis se superan antes, aunque las decisiones tardan (obras más lentas).',
        [fx('estabilidad', 12), fx('construccion', -5)],
        'District Self-Management',
        'Assemblies on every dock: unrest dissolves and crises pass sooner, though decisions take longer (slower construction).',
      ),
    ],
    narr: N(
      'Asamblea de Barrio y Muelles',
      'Nadie habla por nosotros.',
      'En las dársenas oxidadas se vota a mano alzada; el que no escucha, descarga.',
      'Ward & Dockyard Assembly',
      'Nobody speaks for us.',
      'Across rusted docks, votes are raised by hand; whoever refuses to listen unloads cargo.',
    ),
  }),
  mk({
    id: 'consejos_forja',
    rama: 'gobierno',
    tier: 1,
    prereq: [],
    efectos: [fx('construccion', 4), fx('industria', 2)],
    usos: [
      pol(
        'fragua_continua',
        'Turnos de Fragua Continua',
        'El sector prioriza edificios industriales y extractores: obras más rápidas y forjas encendidas, a costa del desgaste de quien trabaja.',
        [fx('construccion', 12), fx('industria', 6), fx('estabilidad', -8)],
        'Continuous Forge Shifts',
        'The sector prioritizes industrial plants and extractors: faster works and burning forges, at the cost of worker exhaustion.',
      ),
    ],
    narr: N(
      'Consejos de Forja y Gremio',
      'El yunque decide.',
      'Los talleres eligen delegados entre chispas: nadie manda, pero nadie descansa.',
      'Forge & Guild Councils',
      'The anvil decides.',
      'Workshops elect delegates amidst flying sparks: no one rules, yet no one rests.',
    ),
  }),
  mk({
    id: 'ley_marcial',
    rama: 'gobierno',
    tier: 2,
    prereq: ['asamblea_barrio'],
    efectos: [fx('asalto', 3), fx('reclutamiento', 3)],
    usos: [
      pol(
        'toque_queda',
        'Toque de Queda y Cuartel',
        'El sector se convierte en bastión: tropas más baratas y asaltos más firmes, pero la producción civil se resiente.',
        [fx('reclutamiento', 10), fx('asalto', 6), fx('agro', -5), fx('industria', -5)],
        'Curfew & Garrison',
        'The sector becomes a bastion: cheaper troops and firmer assaults, though civilian output suffers.',
      ),
    ],
    narr: N(
      'Ley Marcial de Frontera',
      'Hasta que el último corsario arda.',
      'Sirenas al anochecer, fusiles en cada esquina: la libertad también se defiende.',
      'Frontier Martial Law',
      'Until the last corsair burns.',
      'Sirens at dusk, rifles on every corner: freedom must also be defended.',
    ),
  }),
  mk({
    id: 'carta_autonomia',
    rama: 'gobierno',
    tier: 2,
    prereq: ['consejos_forja'],
    efectos: [fx('estabilidad', 3), fx('mantenimiento', 4)],
    usos: [
      pol(
        'pacto_independencia',
        'Pacto de Independencia Local',
        'El consejo del sector decide sin esperar órdenes lentas de la capital: extrae y cosecha más, pero obedece menos.',
        [fx('extraccion', 8), fx('agro', 8), fx('estabilidad', -4)],
        'Local Independence Pact',
        'The sector council decides without waiting for slow orders from the capital: higher extraction and harvests, less obedience.',
      ),
    ],
    narr: N(
      'Carta de Autonomía Sectorial',
      'Lejos del trono, cerca del fuego.',
      'Cada mundo firma su propia carta con tinta de óxido; la capital solo la archiva.',
      'Charter of Sector Autonomy',
      'Far from the throne, close to the fire.',
      'Each world signs its own charter in rust ink; the capital merely files it away.',
    ),
  }),
  mk({
    id: 'tribunales_obreros',
    rama: 'gobierno',
    tier: 3,
    prereq: ['ley_marcial'],
    efectos: [fx('estabilidad', 5), fx('mantenimiento', 5), fx('voluntarios', 3)],
    narr: N(
      'Tribunales Obreros',
      'Juzga quien trabaja.',
      'Jurados de soldadores y estibadores: las sentencias son cortas y los capataces, escasos.',
      'Workers’ Tribunals',
      'Those who labor pass judgment.',
      'Juries of welders and stevedores: sentences are short and overseers are scarce.',
    ),
  }),
  mk({
    id: 'federacion_comunas',
    rama: 'gobierno',
    tier: 4,
    prereq: ['tribunales_obreros', 'carta_autonomia'],
    efectos: [fx('voluntarios', 6), fx('estabilidad', 5), fx('mantenimiento', 5)],
    usos: [
      pol(
        'comuna_federada',
        'Comuna Federada',
        'El sector se federa con sus vecinos: obras compartidas y calma social, pero menos brazos en las minas.',
        [fx('construccion', 10), fx('estabilidad', 10), fx('extraccion', -5)],
        'Federated Commune',
        'The sector federates with its neighbors: shared construction and social calm, but fewer hands in the mines.',
      ),
    ],
    coste: C(TIER_KNOW[4], { bienes: 20 }, 3),
    narr: N(
      'Federación de Comunas',
      'Mil mundos, ningún amo.',
      'Delegados que viajan en bodegas de carga para votar en asambleas que duran semanas.',
      'Federation of Communes',
      'A thousand worlds, zero masters.',
      'Delegates riding in cargo holds to vote in assemblies that last for weeks.',
    ),
  }),
  mk({
    id: 'anarquia_galactica',
    rama: 'gobierno',
    tier: 5,
    prereq: ['federacion_comunas'],
    efectos: [fx('voluntarios', 8), fx('estabilidad', 6), fx('mantenimiento', 6)],
    coste: C(TIER_KNOW[5], { bienes: 40, oro: 20 }, 4),
    narr: N(
      'Anarquía Galáctica',
      'El vacío tampoco tiene dueño.',
      'Ya no hay capital, solo nodos. Cada mundo es un corazón que late por su cuenta y al compás de todos.',
      'Galactic Anarchy',
      'Not even the void has an owner.',
      'There is no capital left, only nodes. Every world is a heart beating on its own yet in rhythm with all.',
    ),
  }),
  mk({
    id: 'centro_inteligencia',
    rama: 'gobierno',
    tier: 3,
    prereq: ['ley_marcial'],
    efectos: [fx('sigilo', 5), fx('estabilidad', 2)],
    usos: [
      rule(
        'r_inteligencia',
        L('Centro de Inteligencia', 'Intelligence Centre'),
        L('Permite levantar el Centro de Inteligencia en Roca Negra y formar naves espía furtivas (menú Inteligencia).', 'Lets you build the Intelligence Centre on Black Rock and train stealthy spy ships (Intelligence menu).'),
        'Intelligence Center',
        'Allows building the Intelligence Center on Black Rock and training stealth spy ships (Intelligence menu).',
      ),
    ],
    coste: C(TIER_KNOW[3], { oro: 10 }, 2),
    narr: N(
      'Centro de Inteligencia',
      'Saberlo todo, no ser nadie.',
      'Una sala sin ventanas bajo los muelles: mapas, cifras robadas y gente que no existe en ningún registro.',
      'Intelligence Center',
      'Know everything, be nobody.',
      'A windowless room beneath the docks: star charts, stolen ciphers, and people absent from every ledger.',
    ),
  }),
  mk({
    id: 'redes_durmientes',
    rama: 'gobierno',
    tier: 4,
    prereq: ['centro_inteligencia'],
    efectos: [fx('sigilo', 7), fx('estabilidad', 3)],
    usos: [rule('r_durmientes', 'Redes durmientes', L('+2 plazas de naves espía.', '+2 spy ship slots.'), 'Sleeper Networks', '+2 spy ship slots.')],
    coste: C(TIER_KNOW[4], { oro: 15 }, 3),
    narr: N(
      'Redes Durmientes',
      'Ya estamos dentro.',
      'Estibadores, escribas y cocineros en mundos enemigos que un día recibirán un mensaje y dejarán de ser quienes eran.',
      'Sleeper Networks',
      'We are already inside.',
      'Dockers, scribes, and cooks on enemy worlds who will one day receive a message and stop being who they were.',
    ),
  }),
  // 🛰 Logística
  mk({
    id: 'balizas_silenciosas',
    rama: 'flota',
    tier: 1,
    prereq: [],
    efectos: [fx('sigilo', 5), fx('carga', 3)],
    usos: [rule('r_alarma', L('−1 alarma por ruta', '−1 alarm per route'), L('Tus flotas levantan 1 punto menos de alarma por ruta.', 'Your fleets raise 1 less alarm point per route.'), '−1 alarm per route', 'Your fleets raise 1 less alarm point per route.')],
    narr: N(
      'Balizas Silenciosas',
      'Que nadie oiga nuestros motores.',
      'Faros apagados que solo leen los nuestros: rutas que el Imperio no sabe que existen.',
      'Silent Beacons',
      'Let no one hear our engines.',
      'Darkened lighthouses only ours can read: lanes the Imperium doesn’t know exist.',
    ),
  }),
  mk({
    id: 'logistica_corredores_sincronizados',
    rama: 'flota',
    tier: 2,
    prereq: ['balizas_silenciosas'],
    efectos: [fx('carga', 4)],
    sinergias: [{ fuente: 'extraccion', objetivo: 'carga', factor: 0.02, condicion: 'ruta_activa' }],
    narr: N(
      'Corredores Sincronizados',
      'Cada veta empuja a su carguero.',
      'Balizas que laten al ritmo de las minas: cuanto más se arranca, más se carga en cada ruta viva.',
      'Synchronized Corridors',
      'Every ore vein pushes its freighter.',
      'Beacons pulsing to the rhythm of the mines: the more is extracted, the more each live route hauls.',
    ),
  }),
  mk({
    id: 'motores_deriva',
    rama: 'flota',
    tier: 2,
    prereq: ['balizas_silenciosas'],
    efectos: [fx('velocidad', 6), fx('carga', 2)],
    narr: N(
      'Motores de Deriva',
      'Navegar la corriente, no el mapa.',
      'Motores que se dejan arrastrar por las mareas del vacío y llegan antes que los que luchan contra ellas.',
      'Drift Engines',
      'Sail the current, not the chart.',
      'Engines that ride the void tides and arrive ahead of those who fight against them.',
    ),
  }),
  mk({
    id: 'bodegas_reforzadas',
    rama: 'flota',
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
        undefined,
        'Reinforced Holds & Modular Bays',
        'Equipped across the civilian fleet: extra cargo in freighters, heavy freighters, and barges.',
      ),
    ],
    coste: C(TIER_KNOW[3], { ceramita: 20 }, 2),
    narr: N(
      'Bodegas de Carga Reforzada',
      'Remaches calientes, vientres hondos.',
      'Cuadernas dobles y mamparos que se pliegan: donde cabía un convoy caben dos.',
      'Reinforced Cargo Holds',
      'Hot rivets, deep bellies.',
      'Double ribs and folding bulkheads: where one convoy fit, now two fit.',
    ),
  }),
  mk({
    id: 'toberas_vectoriales',
    rama: 'flota',
    tier: 3,
    prereq: ['motores_deriva'],
    efectos: [fx('velocidad', 5)],
    usos: [
      eqp(
        'mejora',
        'nucleos_impulso',
        'Toberas Vectoriales y Núcleos de Impulso',
        'Se equipa en todas las flotas: más velocidad entre sistemas.',
        [fx('velocidad', 8)],
        { ceramita: 25 * ECO, materia: 4 * ECO },
        undefined,
        'Vector Nozzles & Thruster Cores',
        'Equipped across all fleets: higher speed between systems.',
      ),
    ],
    coste: C(TIER_KNOW[3], { ceramita: 15 }, 2),
    narr: N(
      'Toberas de Salto',
      'Llegar antes que el miedo.',
      'Toberas que escupen fuego azul en ángulos imposibles: los refuerzos llegan humeando.',
      'Jump Nozzles',
      'Arrive before fear does.',
      'Nozzles spitting blue fire at impossible angles: reinforcements arrive still smoking.',
    ),
  }),
  mk({
    id: 'enlaces_blindados',
    rama: 'flota',
    tier: 3,
    prereq: ['logistica_corredores_sincronizados'],
    efectos: [fx('carga', 3), fx('sigilo', 3)],
    usos: [rule('r_red', L('Red con Amenaza 5', 'Threat 5 network'), L('La red interna acepta rutas con Amenaza hasta 5 (en vez de 3).', 'The internal network accepts routes with Threat up to 5 (instead of 3).'), 'Threat-5 Network', 'The internal network accepts routes up to Threat 5 (instead of 3).')],
    narr: N(
      'Enlaces Blindados',
      'La ruta es nuestra aunque arda.',
      'Repetidores acorazados en cada salto: los convoyes cruzan donde otros no se atreven.',
      'Armored Links',
      'The lane is ours even if it burns.',
      'Armored relays at every jump: convoys cross where others dare not tread.',
    ),
  }),
  mk({
    id: 'gruas_magneticas',
    rama: 'flota',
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
        undefined,
        'Dockyard Exo-Tools & Mag-Cranes',
        'Equipped across all ports: faster loading/unloading and brisker construction.',
      ),
    ],
    coste: C(TIER_KNOW[4], { ceramita: 30, adamantium: 10 }, 3),
    narr: N(
      'Grúas Magnéticas de Muelle',
      'Que el metal vuele solo.',
      'Brazos de hierro que chirrían en la órbita: los muelles industriales tragan y escupen carga sin pausa.',
      'Dockyard Magnetic Cranes',
      'Let the metal fly on its own.',
      'Iron arms screeching in orbit: industrial docks swallow and spit out cargo without pause.',
    ),
  }),
  mk({
    id: 'hipervias',
    rama: 'flota',
    tier: 3,
    prereq: ['motores_deriva'],
    efectos: [fx('velocidad', 4)],
    usos: [
      rule(
        'r_hipervias',
        L('Hipervías', 'Hyperlanes'),
        L('Por territorio propio o aliado (tus sectores, la Llama Negra y los rivales con alianza), las flotas recorren 4 saltos por turno en vez de 3 (fuera, 2).', 'Through your own or allied territory (your sectors, the Black Flame and allied rivals), fleets travel 4 jumps per turn instead of 3 (outside, 2).'),
        'Hyperlanes',
        'Through your own or allied territory, fleets travel 4 jumps per turn instead of 3 (2 outside).',
      ),
    ],
    coste: C(TIER_KNOW[3], { ceramita: 20, adamantium: 5 }, 2),
    narr: N(
      'Hipervías',
      'Nuestro espacio, nuestras carreteras.',
      'Balizas de salto encadenadas entre los mundos libres: dentro de la red, las flotas cruzan dos sistemas mientras el enemigo cruza uno.',
      'Hyperlanes',
      'Our space, our highways.',
      'Jump beacons chained between free worlds: within the network, fleets cross two systems while the enemy crosses one.',
    ),
  }),
  mk({
    id: 'hipervias_mayores',
    rama: 'flota',
    tier: 5,
    prereq: ['hipervias', 'toberas_vectoriales'],
    efectos: [fx('velocidad', 6)],
    usos: [rule('r_hipervias2', L('Hipervías mayores', 'Major hyperlanes'), L('Por territorio propio o aliado, las flotas recorren 5 saltos por turno.', 'Through own or allied territory, fleets travel 5 jumps per turn.'), 'Greater Hyperlanes', 'Through own or allied territory, fleets travel 5 jumps per turn.')],
    coste: C(TIER_KNOW[5], { ceramita: 40, adamantium: 15, materia: 5 }, 4),
    narr: N(
      'Hipervías Mayores',
      'La galaxia se encoge para los libres.',
      'Corredores de salto permanentes, custodiados por las comunas: entre mundos amigos, la distancia es una superstición imperial.',
      'Greater Hyperlanes',
      'The galaxy shrinks for the free.',
      'Permanent jump corridors guarded by the communes: among friendly worlds, distance is an imperial superstition.',
    ),
  }),
  mk({
    id: 'flota_mercante_libre',
    rama: 'flota',
    tier: 5,
    prereq: ['gruas_magneticas', 'toberas_vectoriales'],
    efectos: [fx('carga', 8), fx('velocidad', 6), fx('coste_naves', 6)],
    coste: C(TIER_KNOW[5], { ceramita: 50, adamantium: 20 }, 4),
    narr: N(
      'Flota Mercante Libre',
      'Ningún puerto nos cierra.',
      'Miles de cascos remendados que comercian, contrabandean y votan: la sangre del imperio corre por ellos.',
      'Free Merchant Fleet',
      'No port turns us away.',
      'Thousands of patched hulls trading, smuggling, and voting: the lifeblood of the realm flows through them.',
    ),
  }),
  // ⚙ Minería e industria
  mk({
    id: 'hidroponia_colmena',
    rama: 'industria',
    tier: 1,
    prereq: [],
    efectos: [fx('agro', 6), fx('voluntarios', 2)],
    narr: N(
      'Hidroponía de la Colmena',
      'Brotar en la oscuridad.',
      'Tanques de fango verde en cada sótano: nadie pasa hambre donde nadie manda.',
      'Hive Hydroponics',
      'Sprouting in the dark.',
      'Vats of green sludge in every cellar: nobody starves where nobody rules.',
    ),
  }),
  mk({
    id: 'pozos_hondos',
    rama: 'industria',
    tier: 1,
    prereq: [],
    efectos: [fx('extraccion', 5), fx('construccion', 2)],
    narr: N(
      'Pozos Hondos',
      'Más abajo está lo bueno.',
      'Ascensores que bajan tres días; arriba vuelven el mineral y las canciones.',
      'Deep Shafts',
      'The good ore lies deeper.',
      'Lifts that descend for three days; back up come the ore and the songs.',
    ),
  }),
  mk({
    id: 'mineria_fractura_termica',
    rama: 'industria',
    tier: 2,
    prereq: ['pozos_hondos'],
    efectos: [fx('extraccion', 4)],
    usos: [
      eqp(
        'herramienta',
        'cinceles_choque_termico',
        'Cinceles de Choque Térmico',
        'Se reparten a las cuadrillas mineras de todo el imperio.',
        [fx('extraccion', 6)],
        { ceramita: 20 * ECO, explosivos: 5 * ECO },
        undefined,
        'Thermal-Shock Chisels',
        'Distributed to mining crews across the entire domain.',
      ),
    ],
    narr: N(
      'Fractura Térmica',
      'La roca también tiene miedo.',
      'Calor y frío alternos hasta que la veta grita y se abre.',
      'Thermal Fracturing',
      'Even rock knows fear.',
      'Alternating heat and cold until the ore vein screams and splits wide open.',
    ),
  }),
  mk({
    id: 'granjas_niebla',
    rama: 'industria',
    tier: 2,
    prereq: ['hidroponia_colmena'],
    efectos: [fx('agro', 6), fx('estabilidad', 2)],
    narr: N(
      'Granjas de Niebla',
      'Beber el aire.',
      'Redes que peinan la niebla tóxica y la convierten en agua y musgo comestible.',
      'Mist Farms',
      'Drinking the air.',
      'Nets combing toxic fog into water and edible moss.',
    ),
  }),
  mk({
    id: 'taladros_microfisura',
    rama: 'industria',
    tier: 3,
    prereq: ['mineria_fractura_termica'],
    efectos: [fx('extraccion', 5), fx('construccion', 3)],
    sinergias: [{ fuente: 'construccion', objetivo: 'extraccion', factor: 0.01, condicion: 'sector_con_politica' }],
    usos: [
      eqp(
        'herramienta',
        'taladros_taller',
        'Taladros de Microfisura de Taller',
        'Herramientas para extraer y ensamblar.',
        [fx('extraccion', 4), fx('construccion', 5)],
        { ceramita: 25 * ECO, adamantium: 5 * ECO },
        undefined,
        'Workshop Micro-Fissure Drills',
        'Tools for both extraction and assembly.',
      ),
    ],
    coste: C(TIER_KNOW[3], { ceramita: 20 }, 2),
    narr: N(
      'Taladros de Microfisura',
      'Una grieta basta.',
      'Puntas finas como un rumor: abren la roca sin derrumbar el túnel.',
      'Micro-Fissure Drills',
      'One crack is enough.',
      'Bits as fine as a whisper: they split rock without collapsing the tunnel.',
    ),
  }),
  mk({
    id: 'forjas_comunales',
    rama: 'industria',
    tier: 3,
    prereq: ['mineria_fractura_termica'],
    efectos: [fx('industria', 7)],
    sinergias: [{ fuente: 'extraccion', objetivo: 'industria', factor: 0.01, condicion: 'colonia' }],
    coste: C(TIER_KNOW[3], { ceramita: 20 }, 2),
    narr: N(
      'Forjas Comunales',
      'Lo que sale de la tierra vuelve como arma.',
      'Altos hornos que comparten turno con las minas: el mineral entra rojo y sale fusil.',
      'Communal Forges',
      'What leaves the earth returns as a weapon.',
      'Blast furnaces sharing shifts with the mines: ore enters red-hot and leaves as a rifle.',
    ),
  }),
  mk({
    id: 'astilleros_autogestionados',
    rama: 'industria',
    tier: 4,
    prereq: ['forjas_comunales'],
    efectos: [fx('coste_naves', 8), fx('industria', 5)],
    coste: C(TIER_KNOW[4], { ceramita: 30 }, 3),
    narr: N(
      'Astilleros Autogestionados',
      'El casco es de quien lo suelda.',
      'Gradas sin capataz donde cada remache se discute y ninguno se olvida.',
      'Self-Managed Shipyards',
      'The hull belongs to whoever welds it.',
      'Slipways without foremen where every rivet is debated and none forgotten.',
    ),
  }),
  mk({
    id: 'extraccion_alta_densidad',
    rama: 'industria',
    tier: 4,
    prereq: ['taladros_microfisura'],
    efectos: [fx('extraccion', 8), fx('industria', 4)],
    coste: C(TIER_KNOW[4], { ceramita: 30, explosivos: 10 }, 3),
    narr: N(
      'Extracción de Alta Densidad',
      'Exprimir el corazón del mundo.',
      'Prensas que comprimen montañas en lingotes; los planetas adelgazan y nosotros engordamos.',
      'High-Density Extraction',
      'Squeeze the heart of the world.',
      'Presses crushing mountains into ingots; planets grow thin while we grow fat.',
    ),
  }),
  mk({
    id: 'colmenas_sin_amo',
    rama: 'industria',
    tier: 5,
    prereq: ['astilleros_autogestionados', 'extraccion_alta_densidad'],
    efectos: [fx('agro', 7), fx('industria', 7), fx('extraccion', 6)],
    coste: C(TIER_KNOW[5], { ceramita: 50, bienes: 20 }, 4),
    narr: N(
      'Colmenas sin Amo',
      'Producir sin obedecer.',
      'Ciudades-fábrica que se organizan solas como un enjambre: nadie da órdenes y todo funciona.',
      'Masterless Hives',
      'Produce without obeying.',
      'Factory cities organizing themselves like a swarm: nobody gives orders and everything works.',
    ),
  }),
  // ⚔ Armamento
  mk({
    id: 'blindaje_ablativo',
    rama: 'guerra',
    tier: 1,
    prereq: [],
    efectos: [fx('casco', 5), fx('asalto', 2)],
    narr: N(
      'Blindaje Ablativo',
      'Que se lleve la capa, no la piel.',
      'Placas que se desprenden ardiendo a cada impacto: el casco sigue entero.',
      'Ablative Plating',
      'Let it strip the coat, not the skin.',
      'Plates shearing away in flames on each hit: the hull stays whole.',
    ),
  }),
  mk({
    id: 'cogitadores_punteria',
    rama: 'guerra',
    tier: 1,
    prereq: [],
    efectos: [fx('punteria', 5), fx('casco', 2)],
    narr: N(
      'Cogitadores de Puntería',
      'El metal piensa por nosotros.',
      'Cerebros de latón que calculan trayectorias mientras sus artilleros cantan.',
      'Targeting Cogitators',
      'Metal thinks for us.',
      'Brass brains calculating trajectories while their gunners sing.',
    ),
  }),
  mk({
    id: 'canones_estriados',
    rama: 'guerra',
    tier: 2,
    prereq: ['cogitadores_punteria'],
    efectos: [fx('punteria', 4), fx('casco', 2)],
    narr: N(
      'Cañones Estriados de Alta Presión',
      'El ánima canta antes del impacto.',
      'Estrías talladas a mano en cañones que aún humean: el proyectil sale girando y entra sin pedir permiso.',
      'High-Pressure Rifled Cannons',
      'The bore sings before impact.',
      'Rifling carved by hand into still-smoking barrels: shells spin out and punch through uninvited.',
    ),
  }),
  mk({
    id: 'refrigeracion_disipacion',
    rama: 'guerra',
    tier: 2,
    prereq: ['blindaje_ablativo'],
    efectos: [fx('punteria', 3), fx('asalto', 3)],
    narr: N(
      'Refrigeración por Disipación',
      'Fuego sostenido, manos frías.',
      'Aletas de cobre que lloran vapor: las ráfagas no se cortan nunca.',
      'Dissipation Cooling',
      'Sustained fire, cool hands.',
      'Copper fins weeping steam: the salvos never stop.',
    ),
  }),
  mk({
    id: 'capsulas_desembarco',
    rama: 'guerra',
    tier: 3,
    prereq: ['refrigeracion_disipacion'],
    efectos: [fx('asalto', 4)],
    usos: [rule('r_capsulas', L('Una unidad más por asalto', 'One more unit per assault'), L('Una unidad más en cada asalto o abordaje.', 'One more unit in every assault or boarding action.'), '+1 unit per assault', 'One extra unit in every assault or boarding action.')],
    narr: N(
      'Cápsulas de Desembarco',
      'Caer como una maldición.',
      'Ataúdes de hierro que se estrellan en mitad de la plaza y se abren llenos de rabia.',
      'Drop Pods',
      'Fall like a curse.',
      'Iron coffins slamming into the town square and blowing open full of fury.',
    ),
  }),
  mk({
    id: 'cuchillas_plasma',
    rama: 'guerra',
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
        'Thermal-Shock Swords & Axes',
        'Assault and boarding weapons: in tactical battles, +1 AP in melee.',
      ),
    ],
    coste: C(TIER_KNOW[3], { armas: 15 }, 2),
    narr: N(
      'Forja de Cuchillas de Plasma',
      'Que corten hasta la duda.',
      'Filos que brillan como estrellas moribundas; el blindaje se abre como papel mojado.',
      'Plasma Blade Forging',
      'Let them cleave even doubt.',
      'Edges glowing like dying stars; armor splits like wet paper.',
    ),
  }),
  mk({
    id: 'canones_asalto',
    rama: 'guerra',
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
        'Rotary Assault Cannons',
        'Volume of fire against infantry: in tactical battles, +1 Strength to ranged attacks.',
      ),
    ],
    coste: C(TIER_KNOW[3], { armas: 15 }, 2),
    narr: N(
      'Cañones de Asalto',
      'Que llueva plomo.',
      'Seis cañones que giran aullando; detrás de ellos ya no queda nadie de pie.',
      'Assault Cannons',
      'Let it rain lead.',
      'Six barrels spinning with a howl; behind them no one remains standing.',
    ),
  }),
  mk({
    id: 'lanzadores_sismicos',
    rama: 'guerra',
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
        'Fracture Mortars & Cannons',
        'Shatter trenches and hulls: in tactical battles, +1 AP on ranged weapons of Strength 7 or higher.',
      ),
    ],
    coste: C(TIER_KNOW[4], { explosivos: 20, armas: 10 }, 3),
    narr: N(
      'Lanzadores de Carga Sísmica',
      'La tierra también lucha.',
      'Proyectiles que no explotan: hacen temblar el suelo hasta que las murallas se arrodillan.',
      'Seismic Charge Launchers',
      'The earth fights too.',
      'Shells that do not explode: they shake the ground until fortress walls kneel.',
    ),
  }),
  mk({
    id: 'filos_monomolecular',
    rama: 'guerra',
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
        'Monomolecular Claws & Blades',
        'Cut between atoms: in tactical battles, +1 Strength in melee.',
      ),
    ],
    coste: C(TIER_KNOW[4], { adamantium: 10 }, 3),
    narr: N(
      'Filos Monomoleculares',
      'Más fino que un secreto.',
      'Hojas tan delgadas que no se ven: solo se oye el blindaje caer en dos mitades.',
      'Monomolecular Edges',
      'Thinner than a secret.',
      'Blades so fine they cannot be seen: you only hear armor split in half.',
    ),
  }),
  mk({
    id: 'doctrina_guerrillera',
    rama: 'guerra',
    tier: 5,
    prereq: ['capsulas_desembarco', 'lanzadores_sismicos'],
    efectos: [fx('asalto', 10), fx('punteria', 4), fx('sigilo', 4)],
    coste: C(TIER_KNOW[5], { armas: 30, explosivos: 20 }, 4),
    narr: N(
      'Doctrina Guerrillera',
      'Golpear y no estar.',
      'Cada callejón es una trampa y cada vecino, un soldado. El invasor nunca sabe de dónde le llega el fuego.',
      'Guerrilla Doctrine',
      'Strike and be gone.',
      'Every alley is a trap and every neighbor a soldier. The invader never knows where the fire comes from.',
    ),
  }),
  // 🔮 Empíreo
  mk({
    id: 'sondas_del_vacio',
    rama: 'empireo',
    tier: 1,
    prereq: [],
    efectos: [fx('conocimiento', 4)],
    usos: [
      rule(
        'r_sondas',
        'Sondas disformes',
        L('Las sondas duran 10 turnos, cuestan la mitad, viajan 3 saltos por turno y sondean en 1 turno.', 'Probes last 10 turns, cost half, travel 3 jumps per turn and survey in 1 turn.'),
        'Warp Probes',
        'Probes last 10 turns, cost half as much, travel 3 jumps per turn, and survey in 1 turn.',
      ),
    ],
    narr: N(
      'Sondas del Vacío',
      'Ojos que no parpadean.',
      'Cráneos de servidor rellenos de cristal disforme: ven lo que hay y lo que habrá.',
      'Void Probes',
      'Eyes that never blink.',
      'Servitor skulls packed with warp crystal: they see what is and what will be.',
    ),
  }),
  mk({
    id: 'lectura_empireo',
    rama: 'empireo',
    tier: 2,
    prereq: ['sondas_del_vacio'],
    efectos: [fx('conocimiento', 7)],
    narr: N(
      'Lectura del Empíreo',
      'Leer las mareas del otro lado.',
      'Videntes encadenados a cogitadores: cada pesadilla es una ecuación resuelta.',
      'Empyrean Reading',
      'Read the tides from the other side.',
      'Seers chained to cogitators: every nightmare is a solved equation.',
    ),
  }),
  mk({
    id: 'pacto_menor',
    rama: 'empireo',
    tier: 3,
    prereq: ['lectura_empireo'],
    efectos: [fx('conocimiento', 5)],
    usos: [rule('r_pactos', '+1 favor', L('Los Dioses Menores te tratan mejor: +1 de favor en cada trato.', 'The Lesser Gods treat you better: +1 favour in every deal.'), '+1 favor', 'Minor Gods treat you more favorably: +1 favor on every deal.')],
    narr: N(
      'Pactos Menores',
      'Con los pequeños se negocia.',
      'No adoramos a nadie, pero tratamos con todos: los dioses pequeños tienen hambre y buen precio.',
      'Minor Pacts',
      'You can bargain with the small ones.',
      'We worship no one, yet we deal with all: minor gods are hungry and offer fair rates.',
    ),
  }),
  mk({
    id: 'cartografia_disforme',
    rama: 'empireo',
    tier: 3,
    prereq: ['lectura_empireo'],
    efectos: [fx('conocimiento', 4), fx('sigilo', 4)],
    narr: N(
      'Cartografía Disforme',
      'El mapa sueña.',
      'Cartas que cambian solas cada noche; quien sabe leerlas encuentra lo que nadie ha visto.',
      'Warp Cartography',
      'The chart dreams.',
      'Star charts that redraw themselves nightly; whoever reads them finds what no one has seen.',
    ),
  }),
  mk({
    id: 'velo_del_rey',
    rama: 'empireo',
    tier: 4,
    prereq: ['pacto_menor'],
    efectos: [fx('sigilo', 8)],
    usos: [rule('r_velo', L('Amenaza −1/turno', 'Threat −1/turn'), L('La Amenaza baja 1 punto más cada turno.', 'Threat drops 1 extra point each turn.'), 'Threat −1/turn', 'Threat drops 1 extra point each turn.')],
    coste: C(TIER_KNOW[4], { materia: 10 }, 3),
    narr: N(
      'El Velo del Rey',
      'Que nos busquen en sus sueños.',
      'Una niebla de la disformidad cubre los mundos libres; los inquisidores se pierden en ella.',
      'The King’s Veil',
      'Let them hunt us in their dreams.',
      'A warp mist shrouds the free worlds; inquisitors lose their way inside it.',
    ),
  }),
  mk({
    id: 'sondeo_automatico',
    rama: 'empireo',
    tier: 4,
    prereq: ['cartografia_disforme'],
    minTurn: 30,
    efectos: [fx('conocimiento', 4)],
    usos: [
      rule(
        'r_autosondeo',
        L('Sondeo veloz', 'Rapid survey'),
        L('Las naves científicas sondean un sistema en 1 turno en vez de 2 (el modo automático ya lo tienen desde el principio).', 'Science ships survey a system in 1 turn instead of 2 (they have automatic mode from the start).'),
        'Rapid Survey',
        'Science ships survey a system in 1 turn instead of 2 (automatic mode is available from the start).',
      ),
    ],
    coste: C(TIER_KNOW[4], { materia: 5 }, 3),
    narr: N(
      'Espíritus Cartógrafos',
      'Que la nave elija.',
      'Un susurro en el cogitador de navegación decide el rumbo; nunca se equivoca, y nunca explica por qué.',
      'Cartographer Spirits',
      'Let the ship choose.',
      'A whisper inside the navigation cogitator picks the course; it is never wrong, and never explains why.',
    ),
  }),
  mk({
    id: 'coro_empireo',
    rama: 'empireo',
    tier: 5,
    prereq: ['velo_del_rey'],
    efectos: [fx('conocimiento', 12), fx('sigilo', 6)],
    coste: C(TIER_KNOW[5], { materia: 20 }, 4),
    narr: N(
      'Coro del Empíreo',
      'Mil voces, una respuesta.',
      'Videntes de todos los mundos cantan a la vez; la disformidad, por una vez, escucha.',
      'Empyrean Choir',
      'A thousand voices, one answer.',
      'Seers across every world chant in unison; for once, the Warp listens.',
    ),
  }),
  // 🏗 Megaproyectos
  mk({
    id: 'contencion_flujo_estelar',
    rama: 'industria',
    tier: 3,
    prereq: ['lectura_empireo'],
    efectos: [fx('conocimiento', 3), fx('industria', 3)],
    coste: C(TIER_KNOW[3], { adamantium: 10 }, 2),
    narr: N(
      'Contención de Flujo Estelar',
      'Embotellar el sol.',
      'Campos magnéticos que lamen la corona de la estrella y le roban unas gotas de fuego.',
      'Stellar Flux Containment',
      'Bottle the sun.',
      'Magnetic fields licking the star’s corona and stealing drops of solar fire.',
    ),
  }),
  mk({
    id: 'anillos_orbitales',
    rama: 'industria',
    tier: 4,
    prereq: ['contencion_flujo_estelar'],
    efectos: [fx('construccion', 5), fx('industria', 4)],
    coste: C(TIER_KNOW[4], { ceramita: 30, adamantium: 10 }, 3),
    narr: N(
      'Estabilización de Anillos Orbitales',
      'Un cinturón para la estrella.',
      'Arcos de metal que giran sin caer: los primeros eslabones de una cadena que rodeará un sol.',
      'Orbital Ring Stabilization',
      'A belt around the star.',
      'Metal arches spinning without falling: the first links of a chain that will girdle a sun.',
    ),
  }),
  mk({
    id: 'control_termico_nucleo',
    rama: 'industria',
    tier: 4,
    prereq: ['contencion_flujo_estelar'],
    efectos: [fx('industria', 5), fx('casco', 3)],
    coste: C(TIER_KNOW[4], { diamantes: 5, adamantium: 10 }, 3),
    narr: N(
      'Control Térmico de Núcleo',
      'Domar el corazón ardiente.',
      'Disipadores del tamaño de lunas que respiran el calor de la estrella sin derretirse.',
      'Core Thermal Control',
      'Tame the burning heart.',
      'Moon-sized heat sinks breathing a star’s fury without melting.',
    ),
  }),
  mk({
    id: 'proyecto_dyson_oscura',
    rama: 'industria',
    tier: 5,
    unica: true,
    prereq: ['anillos_orbitales', 'control_termico_nucleo', 'extraccion_alta_densidad'],
    efectos: [],
    usos: [
      {
        tipo: 'proyecto',
        id: 'dyson',
        get nombre() { return L('Esfera de Dyson Oscura', 'Dark Dyson Sphere'); },
        get texto() {
          return L(
            'Se inicia alrededor de la estrella de un sector tuyo: cuatro etapas que tragan recursos del almacén del sector durante muchos turnos. Cada etapa alimenta sus forjas, el conocimiento y los escudos.',
            'Started around the star of one of your sectors: four stages consuming resources from the sector store over many turns. Each stage powers its forges, knowledge, and shields.',
          );
        },
        efectos: [],
      },
    ],
    coste: C(TIER_KNOW[5] + 100, { adamantium: 40, diamantes: 15, materia: 15 }, 5),
    narr: N(
      'Proyecto de la Esfera de Dyson Oscura',
      'Encerrar una estrella y beber su luz.',
      'Colectores negros que se cierran como un puño alrededor del sol. Cuando la esfera esté completa, la noche será nuestra fábrica.',
      'Dark Dyson Sphere Project',
      'Cage a star and drink its light.',
      'Black collectors closing like a fist around the sun. Once the sphere is complete, night itself will be our factory.',
    ),
  }),
  mk({
    id: 'cartografia_corredores',
    rama: 'industria',
    tier: 3,
    prereq: ['motores_deriva'],
    efectos: [fx('velocidad', 4), fx('sigilo', 2)],
    narr: N(
      'Cartografía de Corredores Estelares',
      'El vacío tiene atajos.',
      'Mapas de las costuras del espacio: donde la realidad está más fina, se puede coser un camino.',
      'Stellar Corridor Cartography',
      'The void has shortcuts.',
      'Maps of spacetime’s seams: wherever reality wears thin, a path can be stitched.',
    ),
  }),
  mk({
    id: 'salto_calibrado',
    rama: 'industria',
    tier: 4,
    prereq: ['cartografia_corredores'],
    efectos: [fx('velocidad', 6)],
    coste: C(TIER_KNOW[4], { materia: 10 }, 3),
    narr: N(
      'Navegación de Salto Calibrada',
      'Saltar sin caer.',
      'Cálculos que tardan días para un salto que dura un parpadeo; quien se equivoca, no vuelve.',
      'Calibrated Jump Navigation',
      'Leap without falling.',
      'Calculations taking days for a jump lasting a blink; whoever miscalculates never returns.',
    ),
  }),
  mk({
    id: 'balizas_transito',
    rama: 'industria',
    tier: 4,
    prereq: ['cartografia_corredores', 'enlaces_blindados'],
    efectos: [fx('carga', 4), fx('velocidad', 3)],
    coste: C(TIER_KNOW[4], { ceramita: 30 }, 3),
    narr: N(
      'Balizas de Tránsito',
      'Faros para los nuestros.',
      'Agujas que vibran en la frecuencia de la flota: guían el salto como un hilo en el laberinto.',
      'Transit Beacons',
      'Lighthouses for our own.',
      'Spires humming at fleet frequency: guiding every jump like a thread through the labyrinth.',
    ),
  }),
  mk({
    id: 'reles_transporte',
    rama: 'industria',
    tier: 5,
    unica: true,
    prereq: ['salto_calibrado', 'balizas_transito'],
    efectos: [],
    usos: [
      {
        tipo: 'proyecto',
        id: 'reles',
        get nombre() { return L('Relés de Transporte Interplanetarios', 'Interplanetary Transport Relays'); },
        get texto() {
          return L(
            'Permite levantar relés en tus sectores: una flota parada en un relé salta en un turno a cualquier otro relé tuyo.',
            'Allows raising relays in your sectors: a fleet stationed at a relay jumps in a single turn to any other relay you own.',
          );
        },
        efectos: [],
      },
    ],
    coste: C(TIER_KNOW[5] + 60, { adamantium: 30, materia: 20 }, 5),
    narr: N(
      'Relés de Transporte Interplanetarios',
      'Ningún frente está lejos.',
      'Anillos que doblan el espacio entre mundos libres: los refuerzos llegan frescos, rearmados y furiosos.',
      'Interplanetary Transport Relays',
      'No front is far away.',
      'Rings folding space between free worlds: reinforcements arrive fresh, rearmed, and furious.',
    ),
  }),
  // 🌱 Terraformación
  mk({
    id: 'analisis_atmosferico',
    rama: 'industria',
    tier: 2,
    prereq: ['hidroponia_colmena'],
    efectos: [fx('agro', 3), fx('conocimiento', 2)],
    narr: N(
      'Análisis Atmosférico',
      'Conocer el veneno.',
      'Sondas que tragan el aire de mundos muertos y escupen recetas para resucitarlos.',
      'Atmospheric Analysis',
      'Know the poison.',
      'Probes swallowing the air of dead worlds and spitting out recipes to resurrect them.',
    ),
  }),
  mk({
    id: 'sismologia_orbital',
    rama: 'industria',
    tier: 3,
    prereq: ['analisis_atmosferico'],
    efectos: [fx('construccion', 4), fx('extraccion', 3)],
    narr: N(
      'Sismología Orbital',
      'Escuchar a la roca.',
      'Estetoscopios orbitales sobre la corteza: sabemos dónde va a romperse antes que ella.',
      'Orbital Seismology',
      'Listen to the stone.',
      'Orbital stethoscopes pressed to the crust: we know where it will fracture before it does.',
    ),
  }),
  mk({
    id: 'biorremediacion',
    rama: 'industria',
    tier: 3,
    prereq: ['analisis_atmosferico'],
    efectos: [fx('agro', 5), fx('estabilidad', 3)],
    narr: N(
      'Biorremediación',
      'Que lo podrido alimente.',
      'Hongos que devoran la escoria tóxica y dejan detrás un suelo negro y fértil.',
      'Bioremediation',
      'Let the rot feed life.',
      'Fungi devouring toxic slag and leaving black, fertile soil behind.',
    ),
  }),
  mk({
    id: 'respirabilidad_basica',
    rama: 'industria',
    tier: 3,
    unica: true,
    prereq: ['analisis_atmosferico'],
    efectos: [],
    usos: [
      {
        tipo: 'terraformacion',
        id: 'respirabilidad',
        get nombre() { return L('Respirabilidad Atmosférica Básica', 'Basic Atmospheric Breathability'); },
        get texto() {
          return L(
            'Filtra y sella la atmósfera de un mundo inhóspito hasta hacerlo habitable.',
            'Filters and seals the atmosphere of an inhospitable world until it becomes habitable.',
          );
        },
        efectos: [],
      },
    ],
    coste: C(TIER_KNOW[3] + 30, { agua: 20, ceramita: 20 }, 3),
    narr: N(
      'Respirabilidad Atmosférica Básica',
      'Darle aliento a la piedra.',
      'Cúpulas, filtros y fábricas de gas: el mundo tose durante años hasta que aprende a respirar.',
      'Basic Atmospheric Breathability',
      'Give breath to stone.',
      'Domes, scrubbers, and gas plants: the world coughs for years until it learns to breathe.',
    ),
  }),
  mk({
    id: 'estabilizacion_tectonica',
    rama: 'industria',
    tier: 4,
    unica: true,
    prereq: ['sismologia_orbital', 'pozos_hondos'],
    efectos: [],
    usos: [
      {
        tipo: 'terraformacion',
        id: 'tectonica',
        get nombre() { return L('Estabilización Tectónica y Térmica', 'Tectonic & Thermal Stabilization'); },
        get texto() {
          return L(
            'Calma la corteza: más mineral accesible y obras más seguras en el sector.',
            'Calms the crust: more accessible ore and safer works in the sector.',
          );
        },
        efectos: [],
      },
    ],
    coste: C(TIER_KNOW[4] + 40, { ceramita: 30, explosivos: 15 }, 4),
    narr: N(
      'Estabilización Tectónica',
      'Clavar el mundo en su sitio.',
      'Agujas de adamantium hasta el manto: los terremotos se callan y las minas bajan sin miedo.',
      'Tectonic Stabilization',
      'Nail the world in place.',
      'Adamantium needles driven into the mantle: earthquakes fall silent and mines dig without fear.',
    ),
  }),
  mk({
    id: 'siembra_biologica',
    rama: 'industria',
    tier: 4,
    unica: true,
    prereq: ['biorremediacion', 'granjas_niebla'],
    efectos: [],
    usos: [
      {
        tipo: 'terraformacion',
        id: 'siembra',
        get nombre() { return L('Siembra Biológica y Suelo Fértil', 'Biological Seeding & Fertile Soil'); },
        get texto() {
          return L(
            'Ciclos de agua y biomasa en un mundo habitable: más agua, más cosecha y menos importaciones.',
            'Water and biomass cycles on a habitable world: more water, bigger harvests, and fewer imports.',
          );
        },
        efectos: [],
      },
    ],
    coste: C(TIER_KNOW[4] + 40, { alimentos: 30, agua: 30 }, 4),
    narr: N(
      'Siembra Biológica',
      'Sembrar un planeta entero.',
      'Lluvia de esporas desde la órbita; al año siguiente, el desierto es un pantano lleno de vida.',
      'Biological Seeding',
      'Sow an entire planet.',
      'Spore rain from orbit; a year later, the desert is a marsh teeming with life.',
    ),
  }),
  mk({
    id: 'bastion_fronterizo',
    rama: 'industria',
    tier: 5,
    unica: true,
    prereq: ['estabilizacion_tectonica', 'ley_marcial'],
    efectos: [],
    usos: [
      {
        tipo: 'terraformacion',
        id: 'bastion',
        get nombre() { return L('Acondicionamiento de Mundo Bastión', 'Bastion World Conditioning'); },
        get texto() {
          return L(
            'Convierte un mundo disputado en una fortaleza autosuficiente: estabilidad y búnkeres.',
            'Turns a contested world into a self-sufficient fortress: stability and bunkers.',
          );
        },
        efectos: [],
      },
    ],
    coste: C(TIER_KNOW[5], { ceramita: 40, armas: 20 }, 4),
    narr: N(
      'Mundo Bastión',
      'Este mundo no se rinde.',
      'Ciudades enterradas, búnkeres bajo los campos y graneros blindados: el asedio puede durar un siglo.',
      'Bastion World',
      'This world never surrenders.',
      'Buried cities, bunkers beneath the fields, and armored granaries: the siege can last a century.',
    ),
  }),
];
// ════════════════════ TURBOTECNOLOGÍA: 5 ramas × 3 tiers (Diseño/Turbotecnología - Plan.md) ════════════════════
// Cada tecnología desbloquea algo que se ve y se usa. Tier I y II, abiertos; el Tier III de cada rama, tras su
// ⭐ Piedra Angular. Ritmo para partidas de ~250 turnos: el Tier I llena la primera fase, el III llega muy tarde.

/** Elementos del juego que abre una tecnología. 🆕 = nuevo (se programa en las fases 4–5). */
export const ELEMENTS: Record<string, { sign: string; name: string; nuevo?: boolean }> = {
  'inst:diamantes': { sign: '💎', get name() { return L('Minas de diamantes', 'Diamond mines'); } },
  'inst:gas': { sign: '🌫', get name() { return L('Extractores de gas', 'Gas extractors'); } },
  'inst:procesado': { sign: '🥫', get name() { return L('Procesadoras', 'Processing plants'); } },
  'inst:fundicion': { sign: '🔥', get name() { return L('Fundición', 'Foundry'); } },
  'inst:pesada': { sign: '🏭', get name() { return L('Industria pesada', 'Heavy industry'); } },
  'inst:ocio': { sign: '🎭', get name() { return L('Ocio', 'Leisure'); } },
  'inst:admin': { sign: '🏛', get name() { return L('Administración', 'Administration'); } },
  'inst:coliseo': { sign: '🏟', get name() { return L('Coliseo', 'Colosseum'); } },
  'inst:biblioteca': { sign: '📚', get name() { return L('Biblioteca', 'Library'); } },
  'inst:altar': { sign: '🕯', get name() { return L('Altar', 'Altar'); } },
  'def:antiaerea': { sign: '🚀', get name() { return L('Misiles antiaéreos', 'Anti-air missiles'); } },
  'def:escudo': { sign: '🛡', get name() { return L('Escudo planetario', 'Planetary shield'); } },
  'def:minas': { sign: '💣', get name() { return L('Campos de minas', 'Minefields'); } },
  'obra:bateria': { sign: '🎯', get name() { return L('Batería orbital', 'Orbital battery'); } },
  'mod:postquemadores': { sign: '🔥', get name() { return L('Módulo Postquemadores', 'Afterburners module'); } },
  'mod:senuelos': { sign: '🎈', get name() { return L('Módulo Señuelos', 'Decoys module'); } },
  'mod:riel': { sign: '⚡', get name() { return L('Módulo Cañones de riel', 'Railguns module'); } },
  'mod:salto': { sign: '🌀', get name() { return L('Módulo de Salto', 'Jump module'); } },
  'mod:lanchas': { sign: '🚤', get name() { return L('Módulo Lanchas', 'Launch bay module'); } },
  'mod:teleporte': { sign: '✴', get name() { return L('Módulo Teleporte', 'Teleporter module'); } },
  'terra:respirabilidad': { sign: '🌬', get name() { return L('Terraformación: Respirabilidad', 'Terraforming: Breathability'); } },
  'terra:siembra': { sign: '🌱', get name() { return L('Terraformación: Siembra Biológica', 'Terraforming: Biological Seeding'); } },
  'terra:tectonica': { sign: '🌋', get name() { return L('Terraformación: Estabilización Tectónica', 'Terraforming: Tectonic Stabilization'); } },
  'terra:bastion': { sign: '🏰', get name() { return L('Terraformación: Mundo Bastión', 'Terraforming: Bastion World'); } },
  'mega:dyson': { sign: '☀', get name() { return L('Megaproyecto: Esfera de Dyson Oscura', 'Megaproject: Dark Dyson Sphere'); } },
  'mega:reles': { sign: '🔁', get name() { return L('Megaproyecto: Relés de Transporte', 'Megaproject: Transport Relays'); } },
  'esp:espionaje': { sign: '🕵', get name() { return L('Espionaje', 'Espionage'); } },
  'nuevo:granja_inhospita': { sign: '🍄', get name() { return L('Granjas en mundos inhóspitos', 'Farms on barren worlds'); } },
  'inst:arcologia': { sign: '🏙', get name() { return L('Arcología (+2 casillas por mundo)', 'Arcology (+2 slots per world)'); } },
  'nuevo:colonia_terraformada': { sign: '🌍', get name() { return L('Colonia gratis al terraformar un mundo', 'Free colony when a world is terraformed'); } },
  'nuevo:colonia_n3': { sign: '🏘', get name() { return L('Colonias de nivel 3', 'Level 3 colonies'); } },
  'nuevo:convoy_doble': { sign: '🚚', get name() { return L('Convoy doble (ruta de 3 paradas)', 'Double convoy (3-stop route)'); } },
  'nuevo:abordaje_masivo': { sign: '🪝', get name() { return L('Orden naval «Abordaje masivo»', 'Naval order “Mass boarding”'); } },
  'nuevo:muelle_movil': { sign: '🔧', get name() { return L('Muelle móvil (reparar lejos de casa)', 'Mobile dock (repair far from home)'); } },
  'nuevo:convoy_sin_alarma': { sign: '🤫', get name() { return L('Convoyes sin alarma', 'Silent convoys'); } },
  'nuevo:acorazado': { sign: '🛳', get name() { return L('Acorazado de la Anarquía (navío insignia)', 'Anarchy Battleship (flagship)'); } },
  'nuevo:bombardeo': { sign: '☄', get name() { return L('Acción «Bombardeo orbital»', 'Action “Orbital bombardment”'); } },
  'nuevo:guerrilla': { sign: '🏴', get name() { return L('Guerrilla en tus mundos invadidos', 'Guerrilla on your invaded worlds'); } },
  'nuevo:legion_elite': { sign: '🎖', get name() { return L('Legión de élite', 'Elite legion'); } },
  'nuevo:tratado_permanente': { sign: '🤝', get name() { return L('Tratado comercial permanente (sin negociar, mejora con cada viaje)', 'Permanent trade treaty (no haggling, improves every trip)'); } },
  'nuevo:golpe': { sign: '🗡', get name() { return L('Golpe de estado (espías)', 'Coup (spies)'); } },
  'nuevo:revolucion': { sign: '✊', get name() { return L('Revolución en los sistemas libres vecinos', 'Revolution in neighboring free systems'); } },
  'nuevo:lab_colonia': { sign: '🔬', get name() { return L('Laboratorio en cualquier colonia', 'Lab in any colony'); } },
  'nuevo:expedicion_extra': { sign: '✦', get name() { return L('Expediciones con una opción más', 'Expeditions with one more option'); } },
  'nuevo:flota_invisible': { sign: '👻', get name() { return L('Flota invisible (sin alarma)', 'Invisible fleet (no alarm)'); } },
  'nuevo:expedicion_legendaria': { sign: '🌟', get name() { return L('Expediciones legendarias', 'Legendary expeditions'); } },
  'nuevo:puerta_disforme': { sign: '🌌', get name() { return L('Puerta Disforme (salto instantáneo)', 'Warp Gate (instant jump)'); } },
};
/** Conocimiento base por tier (la ⭐ Piedra Angular cuenta aparte) y turnos mínimos de desarrollo. */
export const TT_KNOW = { 1: 35, 2: 120, key: 260, 3: 450 } as const;
const TT_TURNS = { 1: 3, 2: 6, key: 10, 3: 12 } as const;
const TT_RES = { 1: {}, 2: { ceramita: 20, oro: 10 }, key: { ceramita: 40, adamantium: 10, oro: 20 }, 3: { adamantium: 20, diamantes: 6, oro: 30 } } as const;
const fromTratado = (id: string) => TRATADO.find((t) => t.id === id);
const usosTratado = (ids: string[]) => ids.map((u) => TRATADO.flatMap((t) => t.usos).find((x) => x.id === u)!).filter(Boolean);
function tt(
  id: string,
  rama: Rama,
  tier: 1 | 2 | 3,
  o: { key?: boolean; unlocks?: string[]; usos?: string[]; grants?: string[]; prereq?: string[]; narr?: TechDef['narr']; from?: string },
): TechDef {
  const k = o.key ? 'key' : tier;
  const old = fromTratado(o.from ?? id);
  return mk({
    id,
    rama,
    tier,
    prereq: o.prereq ?? [],
    efectos: [],
    usos: usosTratado(o.usos ?? []),
    coste: C(TT_KNOW[k], { ...TT_RES[k] }, TT_TURNS[k]),
    narr: o.narr ?? old!.narr,
    key: o.key,
    unlocks: o.unlocks ?? [],
    grants: o.grants ?? [],
  });
}
export const BASE_TECHS: TechDef[] = [
  // ⚙ INDUSTRIA
  tt('pozos_hondos', 'industria', 1, { unlocks: ['inst:diamantes', 'inst:gas'], usos: ['cinceles_choque_termico'], grants: ['mineria_fractura_termica', 'extraccion_alta_densidad'] }),
  tt('hidroponia_colmena', 'industria', 1, { unlocks: ['inst:procesado', 'nuevo:granja_inhospita'], grants: ['granjas_niebla'] }),
  tt('forjas_comunales', 'industria', 1, { unlocks: ['inst:fundicion', 'inst:pesada'], usos: ['taladros_taller'], grants: ['taladros_microfisura'] }),
  tt('arcologias', 'industria', 2, {
    unlocks: ['inst:arcologia'],
    grants: ['anillos_orbitales'],
    narr: N('Arcologías', 'Hacia arriba, que abajo no cabe nadie más.', 'Torres-colmena autogestionadas que se apilan sobre las viejas: donde había una ciudad, ahora caben tres.', 'Arcologies', 'Build up: there is no room left below.', 'Self-managed hive towers stacked atop the old ones: where one city stood, three now fit.'),
  }),
  tt('respirabilidad_basica', 'industria', 2, { unlocks: ['terra:respirabilidad', 'nuevo:colonia_terraformada'], usos: ['respirabilidad'], grants: ['analisis_atmosferico', 'biorremediacion'] }),
  tt('colmenas_sin_amo', 'industria', 2, { key: true, unlocks: ['nuevo:colonia_n3'], grants: ['astilleros_autogestionados'] }),
  tt('siembra_biologica', 'industria', 3, {
    unlocks: ['terra:siembra', 'terra:tectonica'],
    usos: ['siembra', 'tectonica'],
    prereq: ['respirabilidad_basica'],
    grants: ['estabilizacion_tectonica', 'sismologia_orbital'],
    narr: N('Siembra y Tectónica', 'Un mundo muerto es un mundo sin trabajar.', 'Se calman las placas, se siembra el suelo y el planeta que nadie quería da de comer a millones.', 'Seeding & Tectonics', 'A dead world is just an unworked world.', 'The plates are calmed, the soil is seeded, and the planet nobody wanted feeds millions.'),
  }),
  tt('proyecto_dyson_oscura', 'industria', 3, { unlocks: ['mega:dyson'], usos: ['dyson'], grants: ['contencion_flujo_estelar', 'control_termico_nucleo'] }),
  // ⚓ FLOTA
  tt('toberas_vectoriales', 'flota', 1, {
    unlocks: ['mod:postquemadores', 'mod:senuelos'],
    usos: ['nucleos_impulso'],
    grants: ['motores_deriva'],
    narr: N('Postquemadores', 'Si no nos alcanzan, no nos cuelgan.', 'Toberas de contrabando y globos de chatarra con firma de crucero: corre, engaña y vuelve a casa.', 'Afterburners', 'If they cannot catch us, they cannot hang us.', 'Smuggler thrusters and scrap balloons with a cruiser signature: run, deceive and come home.'),
  }),
  tt('bodegas_reforzadas', 'flota', 1, { unlocks: ['nuevo:convoy_doble'], usos: ['compartimentos_modulares', 'exoherramientas_muelle', 'r_alarma'], grants: ['gruas_magneticas', 'balizas_silenciosas', 'logistica_corredores_sincronizados'] }),
  tt('canones_riel', 'flota', 1, {
    unlocks: ['mod:riel'],
    grants: ['cogitadores_punteria', 'canones_estriados'],
    narr: N('Cañones de Riel', 'Un clavo a un tercio de la luz.', 'Raíles magnéticos arrancados de los montacargas de la colmena: atraviesan escudos antes de que el enemigo nos vea.', 'Railguns', 'A nail at a third of light speed.', 'Magnetic rails ripped from hive freight lifts: they pierce shields before the enemy even sees us.'),
  }),
  tt('motores_salto', 'flota', 2, {
    unlocks: ['mod:salto'],
    usos: ['r_hipervias'],
    grants: ['hipervias', 'salto_calibrado', 'cartografia_corredores'],
    narr: N('Motores de Salto', 'El vacío es corto si sabes cortarlo.', 'Saltos calibrados entre sistemas y las primeras hipervías: la flota llega antes de que llegue la noticia.', 'Jump Drives', 'The void is short if you know how to cut it.', 'Calibrated jumps between systems and the first hyperlanes: the fleet arrives before the news does.'),
  }),
  tt('cubiertas_lanchas', 'flota', 2, {
    unlocks: ['mod:lanchas', 'mod:teleporte', 'nuevo:abordaje_masivo'],
    grants: ['balizas_transito'],
    narr: N('Cubiertas de Lanchas', 'Al abordaje, que la nave es de quien la pisa.', 'Hangares de lanchas y teleportadores robados al Mechanicus: tus escuadras saltan directas a los pasillos enemigos.', 'Launch Decks', 'Board them: a ship belongs to whoever walks its decks.', 'Launch hangars and teleporters stolen from the Mechanicus: your squads leap straight into enemy corridors.'),
  }),
  tt('flota_mercante_libre', 'flota', 2, { key: true, unlocks: ['nuevo:muelle_movil'], usos: ['r_red'], grants: ['enlaces_blindados'] }),
  tt('hipervias_mayores', 'flota', 3, { unlocks: ['nuevo:convoy_sin_alarma'], usos: ['r_hipervias2'] }),
  tt('acorazado_anarquia', 'flota', 3, {
    unlocks: ['nuevo:acorazado'],
    narr: N('Acorazado de la Anarquía', 'Una ciudad entera que vota dónde disparar.', 'Diez kilómetros de casco requisado, con asamblea en el puente y bandera negra en la proa: donde llega, la flota no retrocede.', 'Battleship of Anarchy', 'A whole city that votes where to fire.', 'Ten kilometers of requisitioned hull, an assembly on the bridge and a black flag on the prow: where it arrives, the fleet does not retreat.'),
  }),
  // ⚔ GUERRA
  tt('baterias_costa', 'guerra', 1, {
    unlocks: ['obra:bateria', 'def:antiaerea'],
    grants: ['blindaje_ablativo'],
    narr: N('Baterías de Costa', 'El cielo también es frontera.', 'Cañones orbitales sobre raíles de mina y misiles antiaéreos en cada azotea: quien baje, baja ardiendo.', 'Shore Batteries', 'The sky is a border too.', 'Orbital guns on mine rails and anti-air missiles on every rooftop: whoever comes down, comes down burning.'),
  }),
  tt('capsulas_desembarco', 'guerra', 1, { usos: ['r_capsulas'], grants: ['refrigeracion_disipacion'] }),
  tt('cuchillas_plasma', 'guerra', 1, { usos: ['hachas_choque_termico', 'canon_asalto'], grants: ['canones_asalto'] }),
  tt('escudo_planetario', 'guerra', 2, {
    unlocks: ['def:escudo', 'def:minas'],
    narr: N('Escudo Planetario', 'Que se estrellen contra nuestro cielo.', 'Generadores de vacío enterrados bajo las colmenas y campos de minas en órbita: el desembarco cuesta una flota.', 'Planetary Shield', 'Let them crash against our sky.', 'Void generators buried under the hives and minefields in orbit: a landing costs a fleet.'),
  }),
  tt('bombardeo_orbital', 'guerra', 2, {
    unlocks: ['nuevo:bombardeo'],
    narr: N('Bombardeo Orbital', 'Primero llueve fuego; luego bajamos.', 'Tus flotas machacan la guarnición desde la órbita, turno a turno, hasta que el asalto es un paseo.', 'Orbital Bombardment', 'First it rains fire; then we go down.', 'Your fleets pound the garrison from orbit, turn after turn, until the assault is a stroll.'),
  }),
  tt('doctrina_guerrillera', 'guerra', 2, { key: true, unlocks: ['nuevo:guerrilla'] }),
  tt('filos_monomolecular', 'guerra', 3, { unlocks: ['terra:bastion'], usos: ['garras_monomolecular', 'morteros_fractura', 'bastion'], grants: ['lanzadores_sismicos', 'bastion_fronterizo'] }),
  tt('legion_hierro', 'guerra', 3, {
    unlocks: ['nuevo:legion_elite'],
    narr: N('Legión de Hierro', 'Los que vuelven siempre, vuelven mejores.', 'Una legión escogida entre los veteranos de cien asaltos: aprende el doble de rápido y no se rinde jamás.', 'Iron Legion', 'Those who always return, return better.', 'A legion chosen from veterans of a hundred assaults: it learns twice as fast and never surrenders.'),
  }),
  // ⚖ GOBIERNO
  tt('asamblea_barrio', 'gobierno', 1, { unlocks: ['inst:ocio'], usos: ['autogestion_distrito'] }),
  tt('consejos_forja', 'gobierno', 1, { unlocks: ['inst:admin'], usos: ['fragua_continua'] }),
  tt('ley_marcial', 'gobierno', 1, { unlocks: ['inst:coliseo'], usos: ['toque_queda'] }),
  tt('centro_inteligencia', 'gobierno', 2, { unlocks: ['esp:espionaje'], usos: ['r_inteligencia'] }),
  tt('carta_autonomia', 'gobierno', 2, { unlocks: ['nuevo:tratado_permanente'], usos: ['pacto_independencia'], grants: ['tribunales_obreros'] }),
  tt('federacion_comunas', 'gobierno', 2, { key: true, usos: ['comuna_federada'] }),
  tt('redes_durmientes', 'gobierno', 3, { unlocks: ['nuevo:golpe'], usos: ['r_durmientes'] }),
  tt('anarquia_galactica', 'gobierno', 3, { unlocks: ['nuevo:revolucion'] }),
  // 🔮 EMPÍREO
  tt('sondas_del_vacio', 'empireo', 1, { usos: ['r_sondas'] }),
  tt('lectura_empireo', 'empireo', 1, { unlocks: ['inst:biblioteca', 'nuevo:lab_colonia'] }),
  tt('sondeo_automatico', 'empireo', 1, { unlocks: ['nuevo:expedicion_extra'], usos: ['r_autosondeo'], grants: ['cartografia_disforme'] }),
  tt('pacto_menor', 'empireo', 2, { unlocks: ['inst:altar'], usos: ['r_pactos'] }),
  tt('velo_del_rey', 'empireo', 2, { unlocks: ['nuevo:flota_invisible'], usos: ['r_velo'] }),
  tt('coro_empireo', 'empireo', 2, { key: true, unlocks: ['nuevo:expedicion_legendaria'] }),
  tt('reles_transporte', 'empireo', 3, { unlocks: ['mega:reles'], usos: ['reles'] }),
  tt('puerta_disforme', 'empireo', 3, {
    unlocks: ['nuevo:puerta_disforme'],
    narr: N('Puerta Disforme', 'Entre dos mundos libres no hay distancia.', 'Dos laboratorios anclados en la disformidad se miran a través de ella: una flota entra por uno y sale por el otro.', 'Warp Gate', 'Between two free worlds there is no distance.', 'Two labs anchored in the Warp gaze at each other through it: a fleet enters one and exits the other.'),
  }),
];
/** Tecnología vieja (o regla) → la tecnología nueva que la incluye: el código que pregunta por la vieja sigue funcionando. */
export const GRANTED_BY: Record<string, string> = Object.fromEntries(BASE_TECHS.flatMap((t) => (t.grants ?? []).map((o) => [o, t.id])));
/** Elemento → tecnología que lo desbloquea. */
export const UNLOCKED_BY: Record<string, string> = Object.fromEntries(BASE_TECHS.flatMap((t) => (t.unlocks ?? []).map((u) => [u, t.id])));
/** ¿Está disponible este elemento del juego? (Lo que no pide tecnología, siempre.) */
export function unlocked(g: GState | null, key: string): boolean {
  const id = UNLOCKED_BY[key];
  return !id || (!!g && (techsOf(g).includes(id) || extraUnlocks(g).includes(key)));
}
/**
 * Rutas alternativas (lista cerrada, Turbotecnología fase 6): una tecnología forjada e investigada que abre un elemento,
 * o una Revelación del Empíreo que lo regala.
 */
export function extraUnlocks(g: GState): string[] {
  const e = (g as GState & { emp?: { techs: string[]; unique?: { elemento?: string }[] }; tec?: { custom: TechDef[] } }).emp;
  const out: string[] = [];
  for (const u of e?.unique ?? []) if (u.elemento) out.push(u.elemento);
  const own = e?.techs ?? [];
  for (const t of (g as GState & { tec?: { custom: TechDef[] } }).tec?.custom ?? []) if (own.includes(t.id)) out.push(...(t.unlocks ?? []));
  return out;
}
/** Elementos aún bloqueados que DeepSeek puede ofrecer (la lista cerrada): de una rama (o todas) y hasta un tier. */
export function lockedElements(g: GState, maxTier: number, rama?: Rama): string[] {
  return Object.keys(UNLOCKED_BY).filter((k) => {
    const t = unlockTech(k)!;
    return !unlocked(g, k) && t.tier <= maxTier && !t.key && (!rama || t.rama === rama);
  });
}
/** La tecnología que hay que investigar para un elemento bloqueado (para el «🔒 Investiga…»). */
export const unlockTech = (key: string) => (UNLOCKED_BY[key] ? BASE_TECHS.find((t) => t.id === UNLOCKED_BY[key]) : undefined);
/** El candado por tiers: Tier II pide 2 del Tier I de su rama; la ⭐ Piedra Angular, 2 del Tier II; el Tier III, la Piedra Angular. */
export function tierGate(g: GState, t: TechDef): string | null {
  if (t.origen !== 'base') return null;
  const own = techsOf(g);
  const mine = BASE_TECHS.filter((x) => x.rama === t.rama && own.includes(x.id));
  const name = RAMAS[t.rama].name;
  if (t.tier === 2 && !t.key && mine.filter((x) => x.tier === 1).length < 2) return L(`Necesitas 2 tecnologías de Tier I de ${name}.`, `Requires 2 Tier I ${name} technologies.`);
  if (t.key && mine.filter((x) => x.tier === 2 && !x.key).length < 2) return L(`Piedra Angular: necesitas 2 tecnologías de Tier II de ${name}.`, `Keystone: requires 2 Tier II ${name} technologies.`);
  if (t.tier === 3 && !mine.some((x) => x.key)) return L(`Tier III cerrado: investiga antes la ⭐ Piedra Angular de ${name}.`, `Tier III locked: research the ⭐ ${name} Keystone first.`);
  return null;
}

// ───────── 📈 Proyectos de eficiencia: los números, aparte (repetibles, 5 niveles) ─────────
export type EffId = 'astilleros' | 'mantenimiento' | 'leva' | 'racionalizacion' | 'metodo';
export const EFF_MAX = 5;
export const EFF: Record<EffId, { sign: string; rama: Rama; name: string; per: string; fx: Efecto[] }> = {
  astilleros: { sign: '🏭', rama: 'flota', get name() { return L('Astilleros en Serie', 'Serial Shipyards'); }, get per() { return L('−8 % de coste de las naves', '−8% ship cost'); }, fx: [fx('coste_naves', 8)] },
  mantenimiento: { sign: '🔧', rama: 'flota', get name() { return L('Mantenimiento Comunal', 'Communal Maintenance'); }, get per() { return L('−8 % de mantenimiento de las flotas', '−8% fleet upkeep'); }, fx: [fx('mant_flota', 8)] },
  leva: { sign: '🪖', rama: 'guerra', get name() { return L('Leva Eficiente', 'Efficient Levy'); }, get per() { return L('−8 % de coste de escuadras y legiones · −5 % de su mantenimiento', '−8% squad and legion cost · −5% their upkeep'); }, fx: [fx('reclutamiento', 8), fx('mant_tropas', 5)] },
  racionalizacion: { sign: '⛏', rama: 'industria', get name() { return L('Racionalización', 'Rationalization'); }, get per() { return L('+4 % de extracción e industria', '+4% extraction and industry'); }, fx: [fx('extraccion', 4), fx('industria', 4)] },
  metodo: { sign: '🔬', rama: 'empireo', get name() { return L('Método Científico', 'Scientific Method'); }, get per() { return L('+6 % de conocimiento', '+6% knowledge'); }, fx: [fx('conocimiento', 6)] },
};
export const EFF_IDS = Object.keys(EFF) as EffId[];
/** Conocimiento de un nivel: 40 × nivel (sin el recargo por tecnologías). */
export const EFF_KNOW = 40;
const ROMANO = ['', 'I', 'II', 'III', 'IV', 'V'];
/** Un nivel de eficiencia como ficha de tecnología: «ef:astilleros:3». */
export function effDef(id: string): TechDef | undefined {
  const m = /^ef:([a-z]+):(\d)$/.exec(id);
  const k = m?.[1] as EffId | undefined;
  const n = Number(m?.[2]);
  if (!k || !EFF[k] || !(n >= 1 && n <= EFF_MAX)) return undefined;
  const d = EFF[k];
  return mk({
    id,
    rama: d.rama,
    tier: 1,
    prereq: n > 1 ? [`ef:${k}:${n - 1}`] : [],
    efectos: d.fx,
    coste: C(EFF_KNOW * n, {}, 3),
    narr: { get titulo() { return `${d.sign} ${d.name} ${ROMANO[n]}`; }, lema: '', get descripcion() { return d.per; } },
    text: d.per,
    eff: true,
  });
}
export const effLevel = (g: GState, k: EffId) => techsOf(g).filter((id) => id.startsWith(`ef:${k}:`)).length;
/** El siguiente nivel de cada proyecto (los que no están al máximo). */
export const effNext = (g: GState) => EFF_IDS.filter((k) => effLevel(g, k) < EFF_MAX).map((k) => effDef(`ef:${k}:${effLevel(g, k) + 1}`)!);

/** Si el elemento está bloqueado, qué investigar («🔒 Investiga Arcologías (Industria II)»); si no, null. */
export function lockReason(g: GState | null, key: string): string | null {
  if (unlocked(g, key)) return null;
  const t = unlockTech(key)!;
  const where = `${RAMAS[t.rama].name} ${t.key ? '⭐' : ''}${ROMANO[t.tier]}`;
  return L(`🔒 Investiga «${t.name}» (${where}) en el Empíreo.`, `🔒 Research “${t.name}” (${where}) in the Empyrean.`);
}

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
  for (const t of e.tec.custom)
    if (RAMA_VIEJA[t.rama] || t.tier > 3) {
      t.rama = RAMA_VIEJA[t.rama] ?? t.rama;
      t.branch = t.rama;
      t.tier = Math.min(3, t.tier);
    }
  return e.tec;
}
const techsOf = (g: GState) => (g as GState & { emp?: { techs: string[] } }).emp?.techs ?? [];
export const allTechs = (g: GState | null = gstate()): TechDef[] => (g ? [...BASE_TECHS, ...tec(g).custom] : BASE_TECHS);
export const techDef = (id: string, g: GState | null = gstate()) => allTechs(g).find((t) => t.id === id) ?? effDef(id);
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
  if (ownerOf(g, sys) !== 'anarquia') return L('Solo en sectores tuyos.', 'Only in your sectors.');
  const u = usoById(g, id);
  if (!u || u.tipo !== 'politica' || !availablePolicies(g).includes(u)) return L('Esa política no está desbloqueada.', 'That policy is not unlocked.');
  const cur = policiesAt(g, sys);
  if (cur.some((p) => p.id === id)) return L('Ya está asignada aquí.', 'Already assigned here.');
  if (cur.length >= policySlots(g, sys))
    return policySlots(g, sys)
      ? L(`Sin ranuras libres (${policySlots(g, sys)}): retira otra antes.`, `No free slots (${policySlots(g, sys)}): remove another first.`)
      : L('Un puesto de avanzada no tiene gobierno propio.', 'An outpost has no local government.');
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
  if ((r.rama as string) === 'ingenieria_megaproyectos') rama = 'industria';
  if (RAMA_VIEJA[rama]) rama = RAMA_VIEJA[rama];
  if (!RAMA_IDS.includes(rama)) {
    errors.push(L(`Rama desconocida: ${String(r.rama)}.`, `Unknown branch: ${String(r.rama)}.`));
    rama = 'industria';
  }
  let tier = Math.round(num(r.tier));
  if (!(tier >= 1 && tier <= 3)) {
    fixes.push(`tier ${String(r.tier)} → ${Math.min(3, Math.max(1, tier || 2))}`);
    tier = Math.min(3, Math.max(1, tier || 2));
  }
  if (r.es_unica === true)
    fixes.push(
      L(
        'es_unica → false (las obras únicas son las del Tratado: Esfera de Dyson, Relés y Terraformación; la fragua forja eslabones)',
        'es_unica → false (unique works belong to the Treaty: Dyson Sphere, Relays, and Terraforming; the forge creates links)',
      ),
    );
  // id
  const nar = (r.semilla_narrativa ?? {}) as Record<string, unknown>;
  const titulo = clip(nar.titulo, 60) || clip(r.id_tec, 60);
  let id = snake(String(r.id_tec ?? titulo));
  if (!id) errors.push(L('Sin id_tec ni título.', 'Missing id_tec and title.'));
  const ids = new Set(known.map((t) => t.id));
  if (ids.has(id)) {
    let n = 2;
    while (ids.has(`${id}_${n}`)) n++;
    fixes.push(L(`id ${id} repetido → ${id}_${n}`, `duplicate id ${id} → ${id}_${n}`));
    id = `${id}_${n}`;
  }
  // prerrequisitos: existen, de tier menor, sin ciclos (los nuevos solo apuntan a nodos ya existentes)
  const pre = (Array.isArray(r.prerrequisitos) ? r.prerrequisitos : []).map((p) => snake(String(typeof p === 'object' && p ? ((p as Record<string, unknown>).id_tec ?? '') : p)));
  const prereq: string[] = [];
  for (const p of pre) {
    const t = known.find((x) => x.id === p);
    if (!t) fixes.push(L(`prerrequisito inexistente descartado: ${p}`, `missing prerequisite discarded: ${p}`));
    else if (t.tier >= tier) fixes.push(L(`prerrequisito ${p} de tier ${t.tier} descartado (debe ser menor que ${tier})`, `prerequisite ${p} of tier ${t.tier} discarded (must be lower than ${tier})`));
    else if (!prereq.includes(p)) prereq.push(p);
  }
  if (tier > 1 && !prereq.length) {
    const cand = known.filter((t) => t.rama === rama && t.tier < tier).sort((a, b) => b.tier - a.tier)[0];
    if (cand) {
      prereq.push(cand.id);
      fixes.push(L(`sin prerrequisitos válidos: se ancla a ${cand.id}`, `no valid prerequisites: anchored to ${cand.id}`));
    } else errors.push(L('Un tier mayor que 1 necesita un prerrequisito.', 'Tier above 1 requires a prerequisite.'));
  }
  // efectos
  const cap = TIER_CAP[tier];
  const efectos: Efecto[] = [];
  for (const e of Array.isArray(r.efectos_estadisticos) ? r.efectos_estadisticos : []) {
    const o = (e ?? {}) as Record<string, unknown>;
    const stat = String(o.stat ?? '') as Stat;
    if (!STAT_IDS.includes(stat)) {
      fixes.push(L(`estadística inexistente descartada: ${String(o.stat)}`, `unknown stat discarded: ${String(o.stat)}`));
      continue;
    }
    let v = num(o.valor);
    if (!Number.isFinite(v) || v === 0) {
      fixes.push(L(`valor inválido en ${stat}: descartado`, `invalid value on ${stat}: discarded`));
      continue;
    }
    if (Math.abs(v) < 1 && v !== 0) ((v = v * 100), fixes.push(L(`${stat}: valor en tanto por uno → ${v} %`, `${stat}: fractional value → ${v}%`)));
    const nv = Math.max(PENALTY_MIN, Math.min(cap, Math.round(v)));
    if (nv !== Math.round(v)) fixes.push(L(`${stat}: ${v} % → ${nv} % (límite del tier ${tier})`, `${stat}: ${v}% → ${nv}% (tier ${tier} cap)`));
    efectos.push({ stat, valor: nv, modo: o.modo === 'multiplicativo' ? 'multiplicativo' : 'aditivo' });
  }
  // suma de bonos positivos
  let sum = efectos.filter((e) => e.valor > 0).reduce((a, e) => a + e.valor, 0);
  while (sum > TIER_SUM[tier]) {
    const big = efectos.filter((e) => e.valor > 0).sort((a, b) => b.valor - a.valor)[0];
    big.valor -= 1;
    sum -= 1;
    const msg = L(`suma de bonos recortada al límite del tier (${TIER_SUM[tier]} %)`, `bonus sum capped to tier limit (${TIER_SUM[tier]}%)`);
    if (!fixes.includes(msg)) fixes.push(msg);
  }
  // sinergias
  const sinergias: Sinergia[] = [];
  for (const s of Array.isArray(r.sinergias_activadas) ? r.sinergias_activadas.slice(0, 2) : []) {
    const o = (s ?? {}) as Record<string, unknown>;
    const fuente = String(o.fuente_stat ?? o.fuente ?? '') as Stat;
    const objetivo = String(o.stat_objetivo ?? o.objetivo ?? '') as Stat;
    if (!STAT_IDS.includes(fuente) || !STAT_IDS.includes(objetivo) || fuente === objetivo) {
      fixes.push(L('sinergia con estadísticas inexistentes descartada', 'synergy with invalid stats discarded'));
      continue;
    }
    let f = num(o.factor_mult ?? o.factor);
    if (f > 1) f = Math.round((f - 1) * 1000) / 1000; // ×1,02 → 0,02
    if (!(f > 0)) {
      fixes.push(L('sinergia sin factor descartada', 'synergy without factor discarded'));
      continue;
    }
    const nf = Math.min(SYN_FACTOR_MAX, Math.round(f * 1000) / 1000);
    if (nf !== f) fixes.push(L(`factor de sinergia ${f} → ${nf}`, `synergy factor ${f} → ${nf}`));
    const condicion = (Object.keys(CONDICIONES) as Condicion[]).includes(o.condicion as Condicion) ? (o.condicion as Condicion) : 'siempre';
    sinergias.push({ fuente, objetivo, factor: nf, condicion });
  }
  // desbloqueos de uso
  const usos: Uso[] = [];
  for (const u of Array.isArray(r.desbloqueos_uso) ? r.desbloqueos_uso.slice(0, 2) : []) {
    const o = (u ?? {}) as Record<string, unknown>;
    const tipo = String(o.tipo ?? '') as UsoTipo;
    if (!['politica', 'mejora', 'herramienta', 'arma'].includes(tipo)) {
      fixes.push(L(`desbloqueo de tipo ${String(o.tipo)} descartado`, `unlock type ${String(o.tipo)} discarded`));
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
      fixes.push(L(`desbloqueo «${clip(o.descripcion ?? o.id_objeto, 30)}» sin efecto real: descartado`, `unlock “${clip(o.descripcion ?? o.id_objeto, 30)}” has no real effect: discarded`));
      continue;
    }
    // una política sin coste en algo es una trampa: si no trae penalización, se le pone una
    if (tipo === 'politica' && !ue.some((e) => e.valor < 0)) {
      ue.push({ stat: 'estabilidad', valor: -3, modo: 'aditivo' });
      fixes.push(L('política sin fricción: se añade −3 % de estabilidad', 'policy without friction: −3% stability added'));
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
      nombre: clip(o.nombre ?? o.id_objeto, 60) || L('Desbloqueo', 'Unlock'),
      texto: clip(o.descripcion, 220),
      efectos: ue,
      coste: tipo === 'politica' ? undefined : coste,
      ...(tactico ? { tactico } : {}),
    });
  }
  // 🔓 elemento de la lista cerrada (Turbotecnología): solo uno bloqueado de su rama y de su tier o menor
  let unlocks: string[] | undefined;
  if (r.desbloquea) {
    const k = String(r.desbloquea);
    if (g && lockedElements(g, tier, rama).includes(k)) unlocks = [k];
    else fixes.push(L(`desbloquea «${k}» descartado: no está en la lista cerrada de su rama y tier`, `unlock “${k}” discarded: not in the closed list for its branch and tier`));
  }
  if (!efectos.length && !usos.length && !unlocks) errors.push(L('Utilidad garantizada: necesita al menos un efecto estadístico real o un desbloqueo utilizable.', 'Guaranteed utility: requires at least one real stat effect or usable unlock.'));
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
    fixes.push(L(`recursos recortados al límite del tier (${TIER_RES[tier]})`, `resources trimmed to tier limit (${TIER_RES[tier]})`));
  }
  const turnos = Math.max(1, Math.min(2 + tier, Math.round(num(ct.turnos_base)) || tier));
  const narr = { titulo: titulo || id, lema: clip(nar.lema, 80), descripcion: clip(nar.descripcion_oscura ?? nar.descripcion, 400) };
  if (errors.length) return { ok: false, errors, fixes };
  const base = { id, rama, tier, unica: false, prereq, efectos, sinergias, usos, ...(unlocks ? { unlocks } : {}), coste: { conocimiento: TT_KNOW[tier as 1 | 2 | 3], recursos, turnos }, narr, origen: 'deepseek' as const };
  return { ok: true, def: { ...base, branch: rama, name: narr.titulo, text: describe(base), cost: base.coste.conocimiento }, errors, fixes };
}

// ───────── forja: petición a DeepSeek y alternativa local ─────────
export const forgeCost = (tier: number) => ({ oro: 3 * tier * ECO });
export const FORGE_SYSTEM = () =>
  getLang() === 'en'
    ? `You are the FORGE OF THE ANARCHIST KING: you forge new technologies for The Anarchist Wind, an anarchist Chaos Space Marine warband (Warhammer 40,000). Return ONLY a JSON object with the canonical template, with text values in English and these exact JSON keys:
{"id_tec": snake_case, "rama": requested branch, "tier": requested tier, "es_unica": false, "prerrequisitos": [existing lower-tier id_tec],
 "efectos_estadisticos": [{"stat", "valor" (percentage points, normally +2 to +6), "modo": "aditivo"|"multiplicativo"}],
 "sinergias_activadas": [{"fuente_stat", "stat_objetivo", "factor_mult" (per 1% of source, e.g. 1.02), "condicion": "siempre"|"ruta_activa"|"sector_con_politica"|"colonia"}],
 "desbloqueos_uso": [{"tipo": "politica"|"mejora"|"herramienta"|"arma", "id_objeto", "nombre", "descripcion", "efectos": [{"stat","valor"}], "coste_x100": {resource: number}}],
 "coste_y_turnos": {"recursos_x100": {resource: number}, "turnos_base": number},
 "semilla_narrativa": {"titulo", "lema", "descripcion_oscura" (2 sentences, grimdark, anarchist, fit for reading aloud)},
 "desbloquea": optional, ONE key from "elementos_desbloqueables" (a game element this tech opens: buildings, ships, actions…) or omit it}
Rules: "desbloquea" may only be a key from the provided closed list; a tech that opens an element can carry smaller stat effects; use ONLY the stats from the provided catalog; every tech must have at least one real effect or usable unlock; a policy must always include a negative drawback; no real-world names; do not repeat existing technologies.`
    : `Eres la FRAGUA DEL REY ANARQUISTA: forjas tecnologías nuevas para The Anarchist Wind, una legión de Marines del Caos anarquistas (Warhammer 40.000). Devuelves SOLO un objeto JSON con la plantilla canónica, en español y con estas claves exactas:
{"id_tec": snake_case, "rama": la pedida, "tier": el pedido, "es_unica": false, "prerrequisitos": [id_tec existentes de tier menor],
 "efectos_estadisticos": [{"stat", "valor" (puntos porcentuales, normalmente +2 a +6), "modo": "aditivo"|"multiplicativo"}],
 "sinergias_activadas": [{"fuente_stat", "stat_objetivo", "factor_mult" (por cada 1 % de la fuente, p. ej. 1.02), "condicion": "siempre"|"ruta_activa"|"sector_con_politica"|"colonia"}],
 "desbloqueos_uso": [{"tipo": "politica"|"mejora"|"herramienta"|"arma", "id_objeto", "nombre", "descripcion", "efectos": [{"stat","valor"}], "coste_x100": {recurso: número}}],
 "coste_y_turnos": {"recursos_x100": {recurso: número}, "turnos_base": número},
 "semilla_narrativa": {"titulo", "lema", "descripcion_oscura" (2 frases, grimdark, anarquista, apta para leer en voz alta)},
 "desbloquea": opcional, UNA clave de "elementos_desbloqueables" (un elemento del juego que abre: edificios, naves, acciones…) u omítelo}
Reglas: "desbloquea" solo puede ser una clave de la lista cerrada que te pasan; una tecnología que abre un elemento puede llevar efectos estadísticos menores; usa SOLO las estadísticas del catálogo que te pasan; cada tecnología debe tener al menos un efecto real o un desbloqueo utilizable; una política siempre tiene una contrapartida negativa; sin nombres reales; no repitas tecnologías existentes.`;
export function forgeRequest(g: GState, rama: Rama, tier: number, intent: string) {
  return {
    rama,
    tier,
    intencion: intent,
    limites: { maximo_por_efecto: TIER_CAP[tier], suma_maxima: TIER_SUM[tier], factor_sinergia_max: 1 + SYN_FACTOR_MAX, recursos_x100_max: TIER_RES[tier] / ECO, turnos_max: 2 + tier },
    estadisticas: Object.fromEntries(STAT_IDS.map((s) => [s, `${STATS[s].name}: ${STATS[s].text}${STATS[s].less ? L(' (valor positivo = más barato)', ' (positive value = cheaper)') : ''}`])),
    recursos: GRES.filter((k) => k !== 'oro'),
    // lista cerrada: el único elemento nuevo que puede abrir (opcional, en "desbloquea")
    elementos_desbloqueables: Object.fromEntries(lockedElements(g, tier, rama).map((k) => [k, ELEMENTS[k]?.name ?? k])),
    tecnologias_existentes: allTechs(g).map((t) => ({ id_tec: t.id, rama: t.rama, tier: t.tier, titulo: t.name, investigada: techsOf(g).includes(t.id) })),
  };
}
const LOCAL_WORDS: Record<Rama, { a: string[]; b: string[]; aEn: string[]; bEn: string[]; stats: Stat[]; uso: UsoTipo }> = {
  gobierno: {
    a: ['Consejo', 'Carta', 'Asamblea', 'Pacto', 'Fuero'],
    b: ['de los Muelles', 'del Hollín', 'de la Fragua', 'de los Sin Amo', 'del Óxido'],
    aEn: ['Council', 'Charter', 'Assembly', 'Pact', 'Statute'],
    bEn: ['of the Docks', 'of Soot', 'of the Forge', 'of the Masterless', 'of Rust'],
    stats: ['estabilidad', 'mantenimiento', 'construccion'],
    uso: 'politica',
  },
  flota: {
    a: ['Balizas', 'Cuadernas', 'Toberas', 'Grúas', 'Corredores'],
    b: ['de Ceniza', 'Sincronizadas', 'del Vacío Lento', 'de Remache Caliente', 'Errantes'],
    aEn: ['Beacons', 'Bulkheads', 'Nozzles', 'Cranes', 'Corridors'],
    bEn: ['of Ash', 'Synchronized', 'of the Slow Void', 'of Hot Rivets', 'Wandering'],
    stats: ['carga', 'velocidad'],
    uso: 'mejora',
  },
  industria: {
    a: ['Taladros', 'Hornos', 'Cribas', 'Cosechas', 'Fuelles'],
    b: ['de Escoria Viva', 'Comunales', 'del Pozo Hondo', 'de la Veta Roja', 'Hambrientos'],
    aEn: ['Drills', 'Furnaces', 'Sieves', 'Harvests', 'Bellows'],
    bEn: ['of Live Slag', 'Communal', 'of the Deep Pit', 'of the Red Vein', 'Hungry'],
    stats: ['extraccion', 'industria', 'agro'],
    uso: 'herramienta',
  },
  guerra: {
    a: ['Cañones', 'Hojas', 'Morteros', 'Placas', 'Proyectiles'],
    b: ['de Sierra', 'Estriados', 'de Fractura', 'del Martillo Rojo', 'Ablativos'],
    aEn: ['Cannons', 'Blades', 'Mortars', 'Plates', 'Shells'],
    bEn: ['Saw-Toothed', 'Rifled', 'of Fracture', 'of the Red Hammer', 'Ablative'],
    stats: ['asalto', 'punteria', 'casco'],
    uso: 'arma',
  },
  empireo: {
    a: ['Lecturas', 'Velos', 'Susurros', 'Glifos', 'Ecos'],
    b: ['de la Grieta', 'del Otro Lado', 'Sin Nombre', 'de Medianoche', 'Torcidos'],
    aEn: ['Readings', 'Veils', 'Whispers', 'Glyphs', 'Echoes'],
    bEn: ['of the Rift', 'from Beyond', 'Nameless', 'of Midnight', 'Twisted'],
    stats: ['conocimiento', 'sigilo'],
    uso: 'regla',
  },
};
/** Ficha en bruto generada sin DeepSeek (determinista por semilla y turno): pasa por el mismo validador. */
export function localForge(g: GState, rama: Rama, tier: number): Record<string, unknown> {
  const w = LOCAL_WORDS[rama];
  let h = (g.seed ^ (g.turn * 2654435761) ^ (tier * 97) ^ (tec(g).custom.length * 131)) >>> 0;
  const rnd = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0), h / 4294967296);
  const wa = getLang() === 'en' ? w.aEn : w.a;
  const wb = getLang() === 'en' ? w.bEn : w.b;
  const titulo = `${wa[Math.floor(rnd() * wa.length)]} ${wb[Math.floor(rnd() * wb.length)]}`;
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
            descripcion: w.uso === 'politica' ? L('Una ley del sector con su precio.', 'A sector law with its price.') : L('Se equipa en todo el imperio.', 'Equipped across the entire realm.'),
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
    // la fragua local también abre, a veces, un elemento de la lista cerrada
    ...((lk) => (lk.length && rnd() < 0.5 ? { desbloquea: lk[Math.floor(rnd() * lk.length)] } : {}))(lockedElements(g, tier, rama)),
    coste_y_turnos: { recursos_x100: tier >= 2 ? { ceramita: tier * 5 } : {}, turnos_base: tier },
    semilla_narrativa: {
      titulo,
      lema: L('Lo que se forja juntos no se rompe solo.', 'What is forged together does not break alone.'),
      descripcion_oscura: L(
        'Nació en un taller sin dueño, entre humo y discusiones. Nadie firmó la patente: la firmó el martillo.',
        'Born in a masterless workshop, amidst smoke and debate. Nobody signed the patent—the hammer signed it.',
      ),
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
