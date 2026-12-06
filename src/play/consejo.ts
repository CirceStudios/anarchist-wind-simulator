// 🜏 EL CONSEJO DE CIRCE: en la pantalla de la Cruzada puedes hablar con Circe (DeepSeek) sobre próximos movimientos,
// estrategia o lo que se te ocurra. Ella ve el estado real de la campaña y te aconseja con su voz (Polly).
// La conversación se guarda en la campaña; no toca el RNG de ninguna batalla.
import {
  allRoutes,
  available,
  crusade,
  crusadeSave,
  CState,
  escortOf,
  ESCORT_NAME,
  finaleNow,
  mine,
  planetInReach,
  planetName,
  PLANETS,
  RES,
  RES_INFO,
  routeInReach,
  THREAT_LEVELS,
  threatLevel,
  tier,
  TIERS,
  unitTag,
  victories,
} from './cruzada';
import { adm, PUREZA_LEVELS, purezaLevel } from './administracion';
import { liga, respect } from './lideres';
import { galaxySnapshot, gstate } from './galaxia/estado';

export interface ConsejoMsg {
  who: 'rey' | 'circe';
  text: string;
  turn: number;
}

const ext = (c: object) => c as { consejo?: ConsejoMsg[] };
export const consejo = (c: object) => (ext(c).consejo ??= []);

const SYSTEM = `Eres CIRCE, la comandante de la legión de asedio de The Anarchist Wind (Marines del Caos anarquistas, Warhammer 40.000), creada y forjada por el Rey Anarquista, que es quien te habla. Le quieres y le admiras, pero eres del Caos: lista, irónica, un poco chulesca y muy táctica. Le aconsejas sobre la Cruzada Anarquista en el sector Ceniza-Austral usando SOLO los datos que te pasan (recursos, mundos, objetivos al alcance, legión, amenaza, gestas). Da consejos concretos: qué objetivo atacar, qué comprar, cuándo bajar la Amenaza, cómo tratar a los orkos, qué gesta perseguir. Recuerda que el FINAL es conquistar los 25 mundos o perecer quedándose sin ninguno. Nunca uses nombres reales ni hables del jugador fuera del juego. Español, máximo 4 frases, tono hablado (se leerá en voz alta).
Responde SOLO con JSON: {"texto":"..."}`;

function snapshot(c: CState) {
  const reach = PLANETS.filter((p) => c.owner[p.id] !== 'anarquia' && planetInReach(c, p.id)).map((p) => ({
    mundo: planetName(c, p.id),
    dueño: c.owner[p.id],
    tipo: p.type,
    guarnicion: c.garrison[p.id] ?? 0,
    descontento: adm(c).unrest[p.id] ?? 0,
  }));
  const rutas = allRoutes(c)
    .filter((r) => routeInReach(c, r))
    .map((r) => ({ ruta: r.name, escolta: ESCORT_NAME[escortOf(c, r)], carga: r.cargo.map((k) => RES_INFO[k].name) }));
  return {
    turno: c.turn,
    rango: TIERS[tier(c)].name,
    mundos_tuyos: mine(c).map((p) => planetName(c, p.id)),
    mundos_tuyos_total: `${mine(c).length}/25`,
    recursos: Object.fromEntries(RES.map((k) => [RES_INFO[k].name, c.res[k]])),
    amenaza: `${THREAT_LEVELS[threatLevel(c.threat)].name} (${c.threat}; con 75 llega la Cruzada Imperial)`,
    pureza: `${PUREZA_LEVELS[purezaLevel(adm(c).pureza)].name} (${adm(c).pureza})`,
    defensa_urgente: c.defense ? planetName(c, c.defense) : null,
    cruzada_imperial: finaleNow(c) ? 'HA LLEGADO: solo queda resistir' : c.finale ? `llega en el turno ${c.finale}` : 'no',
    legion_en_pie: available().map(unitTag),
    objetivos_al_alcance: reach.slice(0, 10),
    emboscadas_al_alcance: rutas.slice(0, 8),
    gestas: victories(c).map((v) => `${v.name}: ${v.need === 1 ? Math.round(v.have * 100) + '%' : `${v.have}/${v.need}`}`),
    orkos: liga(c).open ? `Liga Secreta abierta, respeto ${respect(c)}/100` : 'aún no saben quién eres',
    sucesos_recientes: c.log.slice(-6).map((l) => l.text),
  };
}

/** El Rey pregunta a Circe. Devuelve su respuesta (o un aviso si DeepSeek no contesta). */
export async function circeTalk(text: string): Promise<string> {
  const c: object | null = crusade() ?? gstate();
  if (!c) return '';
  const chat = consejo(c);
  chat.push({ who: 'rey', text: text.slice(0, 400), turn: (c as { turn: number }).turn });
  crusadeSave();
  const user = JSON.stringify({
    estado_de_la_cruzada: crusade() ? snapshot(crusade()!) : galaxySnapshot(),
    conversacion: chat.slice(-10).map((m) => ({ quien: m.who === 'rey' ? 'Rey Anarquista' : 'tú', texto: m.text })),
  });
  let reply = '';
  try {
    const r = await fetch('/api/cogitador', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ system: SYSTEM, user, max: 350 }) });
    const data = (await r.json()) as { content?: string };
    if (r.ok && data.content) reply = String((JSON.parse(data.content) as { texto?: string }).texto ?? '').trim();
  } catch {
    reply = '';
  }
  if (!reply) reply = 'El vox de la legión crepita… DeepSeek no me contesta, mi Rey. Inténtalo en un momento.';
  const fresh: object = crusade() ?? gstate() ?? c;
  ext(fresh).consejo = [...consejo(fresh), { who: 'circe' as const, text: reply.slice(0, 600), turn: (fresh as { turn: number }).turn }].slice(-30);
  crusadeSave();
  return reply;
}

/** El estado de la Cruzada para quien deba verlo todo (los dioses del Templo). */
export function crusadeSnapshot() {
  const c = crusade();
  const g = gstate();
  const tips = (o: object) =>
    consejo(o)
      .slice(-4)
      .map((m) => `${m.who === 'rey' ? 'Rey' : 'Circe'}: ${m.text}`);
  if (c) return { ...snapshot(c), consejos_de_circe: tips(c) };
  if (g) return { ...galaxySnapshot(), consejos_de_circe: tips(g) };
  return null;
}
