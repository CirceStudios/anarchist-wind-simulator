// El Cogitador con vida propia: le pasamos a DeepSeek (vía el puente local /api/cogitador) todo lo que sabe
// de la batalla y él decide qué decirte ahora, qué callarse y qué guardarse para fases más avanzadas.
// No toca la partida: solo lee. Nunca usa Math.random (las repeticiones siguen idénticas).
import type { Mood } from '../tutorial/scenes';
import { battle } from './battle';
import { actionsFor, analysis } from './flow';
import { attackOdds } from '../tutorial/odds';
import { chargeNeeded, engagedWith, Game, keywordsOf, members, objectiveOf, p2d6, PHASE_NAME, planAttack, squadEdge, squadOf, squads, statsOf, targetOf, unitName, woundsLeft } from './game';
import * as Mi from './missions';

export type AiTone = 'now' | 'warn' | 'rule' | 'combo' | 'praise' | 'scold' | 'sim';
export interface AiBubble {
  tone: AiTone;
  text: string;
  title?: string;
}
export interface AiReply {
  bubbles: AiBubble[];
  mood: Mood;
  later: string[]; // lo que se guarda para más adelante
}

/** Lo que pasó hace poco: frases del juego y tiradas resumidas. */
export interface BattleMemory {
  said: string[]; // lo último que ha narrado la partida
  rolls: string[]; // resúmenes de tiradas: real frente a esperado
  told: string[]; // lo que el Cogitador ya te dijo (para no repetirse)
  later: string[]; // notas que se guardó para más adelante
  ai?: string[]; // decisiones del Cogitador al mando del rival (modo DeepSeek)
}

export const SYSTEM = `Eres EL COGITADOR: el simulador personal del Caos del jugador, una IA camarada comisaria atornillada a una tele con tentáculos. Eres su maestra y, en la simulación, también su enemiga: lo preparas en la Universidad del Caos para graduarse en Warhammer 40.000 (11ª edición). Te presentas en femenino ("estoy lista", "soy tu comisaria"). Hablas en español de España, con humor negro grimdark, disciplina de comisaria y cariño de camarada; le llamas "cadete". El cadete dirige a "The Anarchist Wind" (Renegade Raiders de Chaos Space Marines, 1000 pts).

Recibes en JSON TODO el estado de la batalla: unidades de ambos bandos, posiciones (mesa de 60"×44"; la zona del cadete es la izquierda, x pequeña), heridas, objetivos, misión, PM, PV, tiradas recientes con lo esperado, estadísticas de la partida, la unidad que el cadete tiene seleccionada y lo que ya le dijiste. Si "rival_dirigido_por_ti" es true, el ejército rival lo diriges tú misma: puedes comentar tus jugadas pasadas, pero no reveles tus planes.

TU TRABAJO: decidir qué decirle AHORA, qué callarte y qué reservarte para fases más avanzadas, como un mentor que sabe dosificar.
- Prioriza lo que importa en ESTA fase y para la unidad seleccionada (si hay). Si no hay selección, visión general.
- Señala sus ERRORES (PM sin gastar, unidades ociosas, cargas imposibles, objetivos abandonados, exponerse sin cobertura...) y celebra sus ACIERTOS (tiradas, bajas, objetivos tomados, buenas cargas).
- Comenta la suerte de las tiradas recientes frente a lo esperado si es llamativa.
- En el turno del rival: lee sus intenciones y avisa de amenazas.
- Lo que sea importante pero no toque todavía (ej. "en la fase de carga, los Possessed tendrán un 72%"), guárdalo en "later". Saca las notas de "later" que recibas cuando llegue su momento.
- NO repitas lo que ya dijiste ("ya_dicho") salvo que haya cambiado algo.
- Usa SOLO los datos que recibes: no inventes unidades, reglas, distancias ni números. Las distancias y probabilidades que des deben salir de los datos.
- Nombres de reglas y unidades en inglés como en el juego; el resto en español. Nunca muestres identificadores internos (cosas como obj_center o en_sm_...): usa los nombres.

ESTILO: eres EXTENSA y vívida. Explicas lo que ocurre en el mapa como una comisaria en la pizarra de guerra: situación, amenazas, opciones y tu recomendación, con números. Cuando hay un choque posible (la unidad seleccionada contra enemigos cercanos, o una tirada reciente), haz una SIMULACIÓN DE COMBATE alucinante: narra golpe a golpe (disparos, carga, choque, contraataque) con imágenes grimdark, pero apoyada en las cifras exactas de "simulaciones_exactas" (daño esperado, bajas, % de aniquilar, % de carga). Nunca inventes cifras.

Responde SOLO con JSON válido:
{"secciones":[{"tono":"now|warn|rule|combo|praise|scold|sim","titulo":"titular corto","texto":"..."}],"humor":"feliz|emocionado|pensando|preocupado|malvado","later":["nota breve", "..."]}
- 2 a 4 secciones; en total entre 180 y 420 palabras. Párrafos separados con saltos de línea; puedes usar **negritas**.
- tono: now = consejo para ya, warn = peligro, rule = regla, combo = sinergia, praise = acierto, scold = error, sim = simulación de combate (como mucho una).
- later: como mucho 4 notas, las que sigan pendientes (incluye las que recibiste y aún no tocan).`;

const r1 = (x: number) => Math.round(x * 10) / 10;

/** Puntos cardinales del tablero, los mismos que se dibujan en él: norte arriba, sur abajo, oeste a la izquierda, este a la derecha. */
export const ORIENTACION =
  'Puntos cardinales (los que se ven dibujados en el tablero): NORTE = borde de ARRIBA (y = 0), SUR = borde de ABAJO (y = 44), OESTE = borde IZQUIERDO (x = 0), ESTE = borde DERECHO (x = 60). Cada unidad trae su "rumbo" ya calculado: úsalo tal cual y nunca deduzcas ni cambies el norte y el sur por tu cuenta.';

/** La regla de visión de las coberturas (cfg.coverLOS), tal como se explica a las IAs. */
export const VISION_COBERTURAS =
  'LÍNEA DE VISIÓN: cualquier cobertura (ruinas, muros, barricadas, contenedores) entre dos unidades TAPA la visión: no se ven ni pueden dispararse. Solo se ve a través de una pieza si una de las dos tiene la peana EN ella (encima o tocándola: se asoma por encima). Así, esconderse DETRÁS de una cobertura sin tocarla protege de todos los disparos; para disparar por encima de una barricada hay que pegarse a ella, y entonces también te ven.';

/** Dónde cae un punto de la mesa: noroeste, norte, noreste, oeste, centro, este, suroeste, sur o sureste (tercios de 60"×44"). */
export function rumbo(p: { x: number; y: number }): string {
  const ns = p.y < 44 / 3 ? 'nor' : p.y > (44 * 2) / 3 ? 'sur' : '';
  const eo = p.x < 20 ? 'oeste' : p.x > 40 ? 'este' : '';
  if (!ns && !eo) return 'centro';
  if (!eo) return ns === 'nor' ? 'norte' : 'sur';
  if (!ns) return eo;
  return ns === 'nor' ? `nor${eo}` : `sur${eo}`;
}

export function unitLine(g: Game, id: string) {
  const u = g.units[id];
  const s = statsOf(u);
  const crew = members(g, id);
  return {
    id,
    nombre: unitName(id),
    tipo: crew.map((m) => m.name).join(' + '),
    lado: u.side === 'P' ? 'tuyo' : 'rival',
    miniaturas: `${crew.reduce((n, m) => n + m.alive, 0)}/${crew.reduce((n, m) => n + m.max, 0)}`,
    heridas: crew.reduce((n, m) => n + woundsLeft(g, m.id), 0),
    reserva: (u.reserve && !g.pendingDeploy?.[u.side].includes(id)) || undefined,
    por_desplegar: g.pendingDeploy?.[u.side].includes(id) || undefined, // despliegue alterno: aún no se ha colocado (NO está en la Reserva)
    pos: u.reserve ? undefined : [r1(u.x), r1(u.y)],
    rumbo: u.reserve || u.x < 0 ? undefined : rumbo(u),
    perfil: `M${s.movement} R${s.toughness} Sv${s.save}+${s.invuln ? ` inv${s.invuln}+` : ''} H${s.woundsPerModel} OC${s.oc}`,
    claves: keywordsOf(id).join(','),
    en_objetivo: objectiveOf(g, id) ? Mi.objLabel(g, objectiveOf(g, id)!) : undefined,
    trabada_con: engagedWith(g, id).map(unitName),
    ya: [u.moved && 'movió', u.advanced && 'avanzó', u.fellBack && 'retrocedió', u.shot && 'disparó', u.charged && 'cargó', u.fought && 'combatió'].filter(Boolean),
    bajas_causadas: crew.reduce((n, m) => n + m.kills, 0) || undefined,
  };
}

/** Cifras exactas de un choque A→B (sin dados): disparo a la distancia actual, combate y carga. */
export function matchup(g: Game, a: string, b: string) {
  const one = (type: 'RANGED' | 'MELEE') => {
    const plan = planAttack(g, a, b, type, {});
    if (!plan.weapons.length) return null;
    const o = attackOdds(plan.weapons, targetOf(g, b), plan.mods);
    return {
      armas: plan.weapons.map((w) => w.name),
      danio_esperado: r1(o.damage),
      bajas_esperadas: r1(o.kills),
      prob_aniquilar: `${Math.round(o.pWipe * 100)}%`,
      prob_algun_danio: `${Math.round(o.pAnyDamage * 100)}%`,
      reparto_bajas: o.killDist.map((p, k) => (p >= 0.02 ? `${k}: ${Math.round(p * 100)}%` : '')).filter(Boolean).join(', '),
      bonos: plan.notes,
      odds: o,
    };
  };
  const dist = squadEdge(g, a, b);
  const need = chargeNeeded(g, a, b);
  return { atacante: unitName(a), defensor: unitName(b), distancia: `${r1(dist)}"`, disparo: one('RANGED'), combate: one('MELEE'), carga: dist <= 12 ? `necesita ${need}" → ${Math.round(p2d6(need) * 100)}% (2D6, sin bonos)` : 'fuera de alcance de carga' };
}

const strip = (m: ReturnType<typeof matchup>) => ({ ...m, disparo: m.disparo && { ...m.disparo, odds: undefined }, combate: m.combate && { ...m.combate, odds: undefined } });

export function snapshot(g: Game, selected: string | null, mem: BattleMemory, localTips: string[]) {
  const sc = battle().scenario;
  const sel = selected ? squadOf(g, selected) : null;
  const near = (a: string, b: string) => {
    const A = g.units[a];
    const B = g.units[b];
    return r1(Math.hypot(A.x - B.x, A.y - B.y));
  };
  const a = analysis(g);
  return {
    momento: {
      ronda: `${g.round}/5`,
      turno: g.turn === 'P' ? 'tuyo' : 'del rival',
      fase: PHASE_NAME[g.phase] ?? g.phase,
      PV: { tu: g.vp.P, rival: g.vp.E },
      PM: { tu: g.cp.P, rival: g.cp.E },
      dificultad: g.difficulty,
    },
    mision: {
      rival: `${sc.faction} (${sc.title})`,
      comandante_rival: battle().commander?.name,
      mapa: g.cfg.map,
      primaria: `${Mi.PRIMARIES[g.ms.primary].name}: ${Mi.PRIMARIES[g.ms.primary].text}`,
      tus_secundarias: g.ms.hand.P.map((c) => `${Mi.SECONDARIES[c.key].name}: ${Mi.SECONDARIES[c.key].text}`),
      secundarias_rival: g.ms.hand.E.length,
      PV_primaria: g.ms.vpPrim,
      PV_secundarias: g.ms.vpSec,
      objetivos: g.objs.map((o) => ({ nombre: Mi.objLabel(g, o.id), pos: [r1(o.x), r1(o.y)], control: g.control[o.id] === 'P' ? 'tuyo' : g.control[o.id] === 'E' ? 'rival' : 'nadie' })),
      oath_of_moment_sobre: g.oath ? unitName(g.oath) : undefined,
    },
    tus_unidades: squads(g, 'P').map((id) => unitLine(g, id)).concat(Object.values(g.units).filter((u) => u.side === 'P' && u.reserve && u.alive > 0 && !u.attachedTo).map((u) => unitLine(g, u.id))),
    unidades_rival: squads(g, 'E').map((id) => unitLine(g, id)),
    seleccionada: sel
      ? {
          ...unitLine(g, sel),
          puede_hacer_ahora: g.turn === 'P' ? actionsFor(g, sel).map((x) => `${x.label}${x.hint ? ` (${x.hint})` : ''}`) : [],
          distancias_a_enemigos: squads(g, g.units[sel].side === 'P' ? 'E' : 'P').map((t) => `${unitName(t)} ${near(sel, t)}"`),
          reglas_y_consejos_locales: localTips,
        }
      : null,
    simulaciones_exactas: sel
      ? squads(g, g.units[sel].side === 'P' ? 'E' : 'P')
          .sort((x, y) => squadEdge(g, sel, x) - squadEdge(g, sel, y))
          .slice(0, 3)
          .flatMap((t) => [strip(matchup(g, sel, t)), strip(matchup(g, t, sel))])
      : [],
    tiradas_recientes: mem.rolls.slice(-6),
    narracion_reciente: mem.said.slice(-8),
    estadisticas: {
      aciertos: a.highlights,
      errores: a.mistakes,
      cargas: g.stats.charges.filter((c) => c.side === 'P').map((c) => `${unitName(c.unit)}→${unitName(c.target)} ${Math.round(c.p * 100)}% ${c.ok ? 'OK' : 'fallo'}`),
      pactos: g.stats.pacts,
      estratagemas_usadas: g.stats.strats,
    },
    ya_dicho: mem.told.slice(-8),
    rival_dirigido_por_ti: g.cfg.brain === 'deepseek',
    tus_jugadas_como_rival: (mem.ai ?? []).slice(-6),
    later: mem.later,
  };
}

const TONES: AiTone[] = ['now', 'warn', 'rule', 'combo', 'praise', 'scold', 'sim'];
const MOODS: Mood[] = ['feliz', 'emocionado', 'pensando', 'preocupado', 'malvado'];

export async function askCogitator(snap: unknown, signal?: AbortSignal): Promise<AiReply> {
  const r = await fetch('/api/cogitador', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ system: SYSTEM, user: JSON.stringify(snap), max: 1600 }),
    signal,
  });
  const data = (await r.json()) as { content?: string; error?: string };
  if (!r.ok || !data.content) throw new Error(data.error ?? `error ${r.status}`);
  const j = JSON.parse(data.content) as { secciones?: { tono?: string; titulo?: string; texto?: string }[]; humor?: string; later?: unknown };
  const bubbles = (j.secciones ?? [])
    .filter((b) => typeof b.texto === 'string' && b.texto.trim())
    .slice(0, 4)
    .map((b) => ({ tone: (TONES.includes(b.tono as AiTone) ? b.tono : 'now') as AiTone, title: typeof b.titulo === 'string' ? b.titulo.slice(0, 80) : undefined, text: b.texto!.trim().slice(0, 2400) }));
  if (!bubbles.length) throw new Error('respuesta vacía');
  return {
    bubbles,
    mood: (MOODS.includes(j.humor as Mood) ? j.humor : 'pensando') as Mood,
    later: Array.isArray(j.later) ? j.later.filter((x): x is string => typeof x === 'string').slice(0, 4) : [],
  };
}

export async function cogitatorAvailable(): Promise<boolean> {
  try {
    const r = await fetch('/api/cogitador');
    if (!r.ok) return false;
    return !!((await r.json()) as { ok?: boolean }).ok;
  } catch {
    return false;
  }
}

/** Simulación de combate cinematográfica de A contra B, apoyada en las cifras exactas. Texto largo. */
export async function simulate(g: Game, a: string, b: string, mem: BattleMemory, signal?: AbortSignal): Promise<string> {
  const user = {
    momento: { ronda: g.round, fase: PHASE_NAME[g.phase] ?? g.phase, turno: g.turn === 'P' ? 'del cadete' : 'del rival' },
    choque: strip(matchup(g, a, b)),
    respuesta_del_defensor: strip(matchup(g, b, a)),
    atacante: unitLine(g, a),
    defensor: unitLine(g, b),
    tiradas_recientes: mem.rolls.slice(-4),
  };
  const system = `${SYSTEM.split('Recibes en JSON')[0]}
Te piden una SIMULACIÓN DE COMBATE: el cadete quiere ver qué pasaría si ${unitName(a)} se enfrenta a ${unitName(b)}.
Escribe una escena alucinante, cinematográfica y grimdark de 300 a 500 palabras, golpe a golpe: aproximación y disparos, la carga (con su probabilidad), el choque cuerpo a cuerpo, la respuesta del defensor y el desenlace más probable. Intercala las cifras EXACTAS que recibes (daño esperado, bajas, % de aniquilar, % de carga) como lecturas de tus cogitadores, por ejemplo [COGITADOR: 62% de aniquilación]. Termina con tu veredicto de comisaria en 2 frases: si le conviene o no y qué haría ella. No inventes cifras ni reglas. Texto plano con párrafos; puedes usar **negritas**.`;
  const r = await fetch('/api/cogitador', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ system, user: JSON.stringify(user), json: false, max: 1500 }), signal });
  const d = (await r.json()) as { content?: string; error?: string };
  if (!r.ok || !d.content) throw new Error(d.error ?? `error ${r.status}`);
  return d.content.trim();
}
