// El Cogitador al mando del ejército rival (modo DeepSeek): tu simulador personal del Caos dirige al enemigo
// como ejercicio de la Universidad del Caos, te narra cada jugada y por qué, aprende entre partidas y
// charla contigo. Solo lee la partida y devuelve decisiones; la partida las registra para repetirse igual.
import { battle } from './battle';
import { BattleMemory, unitLine } from './cogitatorAI';
import type { AiAsk } from './flow';
import { analysis, deploySpots, zoneText } from './flow';
import { clip, STRAT_RULES } from './film';
import { ARCHIVO_RULES, IMPLACABLE, noteFor, rivalDossier } from './archivo';
import { Game, keywordsOf, PHASE_NAME, squads, statsOf, terrainPolys, unitName, weaponsOf } from './game';
import * as Mi from './missions';
import { sharedState } from './aiContext';
import { DP_BUDGET, legalDetachments } from '../data/codex11';

export type AiStyle = 'aprendiz' | 'beligerante' | 'agresivo';

export const STYLES: Record<AiStyle, { label: string; hint: string; difficulty: 'recluta' | 'veterano' | 'senor'; prompt: string }> = {
  aprendiz: {
    label: 'Aprendiz',
    hint: 'primer curso: el Cogitador juega prudente y deja huecos para que aprendas',
    difficulty: 'recluta',
    prompt:
      'NIVEL APRENDIZ (primer curso). Juegas como un comandante novato pero sensato: priorizas objetivos y cobertura, cargas solo con más del 55%, y de vez en cuando dejas a propósito un hueco táctico razonable para que tu alumno lo castigue (explícalo después). Nada de jugadas crueles.',
  },
  beligerante: {
    label: 'Beligerante',
    hint: 'examen parcial: equilibrado, busca el choque cuando le conviene',
    difficulty: 'veterano',
    prompt:
      'NIVEL BELIGERANTE (examen parcial). Juegas como un buen comandante: equilibras objetivos y daño, concentras fuego en lo que más puntúa o amenaza, cargas cuando la probabilidad y el premio lo justifican y castigas sus errores.',
  },
  agresivo: {
    label: 'Agresivo',
    hint: 'examen final: todo al ataque, sin piedad (+2 PM para el rival)',
    difficulty: 'senor',
    prompt:
      'NIVEL AGRESIVO (examen final, sin piedad). Juegas a ganar con agresividad máxima: buscas el contacto, cargas incluso con probabilidades justas si el premio es alto, concentras todo en matar sus unidades clave y le niegas los objetivos. Cero errores intencionados.',
  },
};

export const PERSONA = `Eres EL COGITADOR: el simulador personal del Caos del jugador, una IA camarada comisaria atornillada a una tele con tentáculos. Preparas a tu cadete en la Universidad del Caos para graduarse en Warhammer 40.000 (11ª edición). Te presentas en femenino ("estoy lista", "soy tu comisaria"). Hablas en español de España, con humor negro grimdark, disciplina de comisaria y cariño de camarada. El cadete dirige a "The Anarchist Wind" (Renegade Raiders de Chaos Space Marines, 1000 pts).`;

const BRAIN = `${PERSONA}

En este ejercicio TÚ diriges al ejército RIVAL en la simulación de entrenamiento: juegas de verdad para ganar según tu nivel, y después le explicas al cadete cada jugada y por qué, como lección.

Recibes en JSON el estado completo (mesa de 60"×44"; el cadete despliega a la izquierda, x pequeña; tus tropas a la derecha), la memoria de partidas anteriores contra este cadete (sus costumbres y tus lecciones) y, para la fase actual, las OPCIONES LEGALES de cada una de tus unidades, calculadas por el motor (con daño esperado, bajas, probabilidades de carga, distancias).

Elige UNA opción por unidad, SOLO entre las ids que te dan. Piensa como un general: coordina las unidades (no amontones todas en el mismo objetivo, concentra fuego, protege a tu señor de la guerra, juega la primaria y tus secundarias, anticipa sus cargas y su Deep Strike). Usa lo aprendido de partidas anteriores. En el estado tienes también: \"ejercitos\" (destacamentos, doctrina activa y reglas de los DOS bandos), \"cuando_puntua_cada_cosa\" (en qué momento exacto cuenta la primaria y cada secundaria: no siempre es la misma fase), \"marcas_de_mision\" (unidades y objetivos marcados, quién los eligió y a quién dan puntos: protege las tuyas que el rival puede cobrar y ve a por las que te dan puntos) y \"efectos_activos\" (objetivos asegurados, estratagemas preparadas y usadas, unidades suprimidas, bonos de OC). Úsalos al decidir.

Responde SOLO con JSON:
{"o":{"<id unidad>":"<id opción>"},"why":{"<id unidad>":"por qué, en 1 frase de lección para el cadete (máx 160 caracteres)"},"arenga":"una frase corta en el papel del comandante rival, para la radio"}
En "why" hablas TÚ, la comisaria, en primera persona, explicándole al cadete tu jugada: "mis/mando/uso" para tus tropas (las rivales) y "tus/tu" para las del cadete. Ej.: "Mando a mis Eradicators a por tu Lord Discordant: el melta funde personajes y vale Assassination."
Nombres de unidades y reglas en inglés como en el juego; sin identificadores internos en los textos.`;

// ───────── memoria entre partidas ─────────

const DB_KEY = 'aw-ia-memoria';
export interface BrainGame {
  date: string;
  faction: string;
  map: string;
  style: AiStyle;
  result: 'victoria del cadete' | 'derrota del cadete' | 'empate';
  score: string;
  lessons: string[];
}
export interface BrainDB {
  games: BrainGame[];
  lessons: string[]; // las vigentes (las últimas, destiladas)
  habits: { charges: Record<string, number>; targets: Record<string, number>; strats: Record<string, number>; shots: Record<string, number> };
}
const empty = (): BrainDB => ({ games: [], lessons: [], habits: { charges: {}, targets: {}, strats: {}, shots: {} } });

export function loadBrain(): BrainDB {
  try {
    const raw = localStorage.getItem(DB_KEY);
    return raw ? { ...empty(), ...(JSON.parse(raw) as BrainDB) } : empty();
  } catch {
    return empty();
  }
}
function saveBrain(db: BrainDB) {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch {
    /* sin almacenamiento */
  }
}
export function forgetBrain() {
  localStorage.removeItem(DB_KEY);
}

const top = (r: Record<string, number>, n = 4) =>
  Object.entries(r)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([k, v]) => `${k} (${v})`);

function memoryFor(db: BrainDB) {
  const w = db.games.filter((x) => x.result === 'victoria del cadete').length;
  const l = db.games.filter((x) => x.result === 'derrota del cadete').length;
  return {
    partidas_contra_este_cadete: db.games.length,
    balance_del_cadete: `${w} victorias, ${l} derrotas, ${db.games.length - w - l} empates`,
    ultimas: db.games.slice(-4).map((x) => `${x.result} ${x.score} contra ${x.faction} en ${x.map} (${x.style})`),
    sus_costumbres: {
      unidades_con_las_que_carga: top(db.habits.charges),
      a_quien_dispara_mas: top(db.habits.targets),
      unidades_que_mas_disparan: top(db.habits.shots),
      estratagemas_favoritas: top(db.habits.strats),
    },
    lecciones_aprendidas: db.lessons.slice(-10),
  };
}

function battleState(g: Game, mem: BattleMemory) {
  const sc = battle().scenario;
  return {
    momento: { ronda: `${g.round}/5`, fase: PHASE_NAME[g.phase] ?? g.phase, PV: { cadete: g.vp.P, tu: g.vp.E }, PM: { cadete: g.cp.P, tu: g.cp.E } },
    mision: {
      tu_ejercito: `${sc.faction} (${sc.title})`,
      tu_senor_de_la_guerra: battle().warlord ? unitName(battle().warlord!) : undefined,
      mapa: g.cfg.map,
      primaria: `${Mi.PRIMARIES[g.ms.primary].name}: ${Mi.PRIMARIES[g.ms.primary].text}`,
      primaria_en_esta_mesa: Mi.primaryDetail(g, 'E'),
      aviso_de_marcador: Mi.scorePressure(g, 'E'),
      tus_secundarias: g.ms.hand.E.map((c) => `${Mi.SECONDARIES[c.key].name}: ${Mi.SECONDARIES[c.key].text}`),
      objetivos: g.objs.map((o) => ({ nombre: Mi.objLabel(g, o.id, 'E'), pos: [Math.round(o.x), Math.round(o.y)], control: g.control[o.id] === 'E' ? 'tuyo' : g.control[o.id] === 'P' ? 'del cadete' : 'nadie' })),
    },
    ...sharedState(g, 'E'),
    tus_unidades: squads(g, 'E').map((id) => unitLine(g, id)),
    unidades_del_cadete: squads(g, 'P')
      .map((id) => unitLine(g, id))
      .concat(Object.values(g.units).filter((u) => u.side === 'P' && u.reserve && u.alive > 0 && !u.attachedTo).map((u) => unitLine(g, u.id))),
    tiradas_recientes: mem.rolls.slice(-8),
    narracion_reciente: mem.said.slice(-8),
    tus_decisiones_recientes: (mem.ai ?? []).slice(-8),
  };
}

export async function call(body: object, signal?: AbortSignal): Promise<string> {
  const r = await fetch('/api/cogitador', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal });
  const d = (await r.json()) as { content?: string; error?: string };
  if (!r.ok || !d.content) throw new Error(d.error ?? `error ${r.status}`);
  return d.content;
}

/** Pide al Cogitador las órdenes de la fase. Devuelve el plan validado (JSON para el registro). */
export async function decide(g: Game, ask: AiAsk, mem: BattleMemory, style: AiStyle, signal?: AbortSignal): Promise<string> {
  const user = {
    nivel: STYLES[style].prompt,
    fase_a_decidir: ask.strat ? `ESTRATAGEMAS para la fase de ${PHASE_NAME[ask.phase]}` : PHASE_NAME[ask.phase],
    ...(ask.strat ? { instrucciones: STRAT_RULES(g.cp.E) } : ask.note ? { instrucciones: ask.note } : {}),
    opciones: Object.fromEntries(ask.units.map((u) => [u.id, { unidad: u.name, opciones: Object.fromEntries(u.options.map((o) => [o.id, o.label])) }])),
    estado: battleState(g, mem),
    memoria: memoryFor(loadBrain()),
    archivo: rivalDossier(g, 'E', [`fase:${PHASE_NAME[ask.phase]}`]) ?? undefined,
  };
  const raw = await call({ system: `${BRAIN}\n\n${ARCHIVO_RULES}\n${IMPLACABLE} (en "why" y "arenga")\nAñade a tu JSON las claves "valoracion", "etiquetas" y "contramedidas_usadas".`, user: JSON.stringify(user), max: 1600 }, signal);
  const j = JSON.parse(raw) as { o?: Record<string, string>; why?: Record<string, string>; arenga?: string };
  noteFor(g, 'E', `órdenes de ${PHASE_NAME[ask.phase]}`, j);
  const o: Record<string, string> = {};
  const why: Record<string, string> = {};
  for (const u of ask.units) {
    const pick = j.o?.[u.id];
    if (pick && u.options.some((x) => x.id === pick)) {
      o[u.id] = pick;
      if (typeof j.why?.[u.id] === 'string') why[u.id] = clip(j.why[u.id], 400);
      mem.ai = [...(mem.ai ?? []), `R${g.round} ${PHASE_NAME[ask.phase]}: ${u.name} → ${u.options.find((x) => x.id === pick)?.label} (${why[u.id] ?? ''})`].slice(-40);
    }
  }
  return JSON.stringify({ o, why, arenga: typeof j.arenga === 'string' ? clip(j.arenga, 400) : undefined });
}

/** Antes de la batalla: elige sus destacamentos de 11ª dentro del presupuesto de DP (JSON para el registro). */
export async function pickDetachments(g: Game, ask: AiAsk, persona: string, style: AiStyle | null, signal?: AbortSignal): Promise<string> {
  const system = `${persona}

Antes de la batalla eliges los DESTACAMENTOS de tu ejército de Space Marines (Warhammer 40.000, 11ª edición). Tienes ${DP_BUDGET} Detachment Points (Incursión, 1000 pts): puedes coger uno o varios destacamentos distintos mientras la suma de DP no pase de ${DP_BUDGET}. Tu regla de ejército es COMBAT DOCTRINES (Assault: avanzar y cargar; Devastator: avanzar y disparar; Tactical: retirarse y aun así disparar y cargar; cada una UNA vez por batalla, y algunos destacamentos dan un uso extra). Elige pensando en TUS unidades, en las del rival, en el mapa y en la misión, y en lo que aprendiste de batallas anteriores.
Responde SOLO un objeto JSON: {"ids": ["id_destacamento", ...], "why": "por qué (1-2 frases)", "arenga": "una frase corta por radio anunciando tu elección, en tu voz"}`;
  const user = {
    ...(style ? { nivel: STYLES[style].prompt } : {}),
    destacamentos_disponibles: Object.fromEntries((ask.units[0]?.options ?? []).map((o) => [o.id, o.label])),
    estado: battleState(g, { said: [], rolls: [], told: [], later: [], ai: [] }),
    memoria: memoryFor(loadBrain()),
    archivo: rivalDossier(g, ask.side === 'P' ? 'P' : 'E', ['fase:despliegue', 'tema:destacamentos']) ?? undefined,
  };
  const raw = await call({ system: system + `\n\n${ARCHIVO_RULES}\nAñade a tu JSON las claves "valoracion", "etiquetas" y "contramedidas_usadas".`, user: JSON.stringify(user), max: 800 }, signal);
  const j = JSON.parse(raw) as { ids?: unknown; why?: string; arenga?: string };
  noteFor(g, ask.side === 'P' ? 'P' : 'E', 'destacamentos', j);
  const ids = legalDetachments(j.ids);
  return JSON.stringify({ ids, why: typeof j.why === 'string' ? clip(j.why, 600) : undefined, arenga: typeof j.arenga === 'string' ? clip(j.arenga, 400) : undefined });
}

/** Antes del despliegue: qué unidades con Deep Strike deja en la Reserva (JSON para el registro). */
export async function pickReserves(g: Game, ask: AiAsk, persona: string, style: AiStyle | null, signal?: AbortSignal): Promise<string> {
  const side = ask.side === 'P' ? 'P' : 'E';
  const foe = side === 'P' ? 'E' : 'P';
  const ids = (ask.units[0]?.options ?? []).map((o) => o.id);
  const all = Object.values(g.units).filter((u) => u.alive > 0 && !(u.attachedTo && g.units[u.attachedTo]));
  const desc = (id: string) => {
    const s = statsOf(g.units[id]);
    return { id, nombre: unitName(id), miniaturas: g.units[id].alive, movimiento: s.movement, resistencia: s.toughness, armas: [...weaponsOf(g.units[id], 'RANGED').map((w) => `${w.name} (${w.rangeInches}")`), ...weaponsOf(g.units[id], 'MELEE').map((w) => `${w.name} (cuerpo a cuerpo)`)] };
  };
  const system = `${persona}

Antes del DESPLIEGUE de una batalla de Warhammer 40.000 (11ª edición), con el campo aún vacío, declaras qué unidades con Deep Strike dejas en la RESERVA (${ask.units[0]?.name ?? ''}). Una unidad en Reserva se libra de los disparos de la ronda 1 y, desde la ronda 2, cae por Deep Strike a más de 9" de todo enemigo donde más duela (un objetivo libre, la retaguardia rival, junto a sus unidades de disparo). A cambio, mientras espera no puntúa ni disputa objetivos, y si sigue en la Reserva al final de la ronda 3 se pierde. Piensa como una gran jugadora de torneo: el ejército rival, el mapa, los objetivos, la primaria y tus secundarias.
Responde SOLO JSON: {"reserva":["<id>", ...],"why":"razón táctica, 1 frase (máx 200 caracteres)","comentario":"2 o 3 frases habladas explicando tu decisión como estratega, informales y con tu mala boca: tan informativas como lúdicas (unos 350 caracteres)"}
Nombres de unidades en inglés; sin identificadores internos en los textos.`;
  const user = {
    ...(style ? { nivel: STYLES[style].prompt } : {}),
    tu_bando: side === 'P' ? 'Caos (Circe)' : 'Imperio',
    papel: !g.attacker ? undefined : g.attacker === side ? 'ATACANTE: despliegas primero y juegas el primer turno de cada ronda (golpeas antes, pero el rival responde a tu despliegue)' : 'DEFENSOR: despliegas después y juegas el segundo turno de cada ronda (ves su despliegue antes de colocar, pero recibes el primer golpe)',
    pueden_ir_a_reserva: ids.map(desc),
    todo_tu_ejercito: all.filter((u) => u.side === side).map((u) => desc(u.id)),
    ejercito_rival: all.filter((u) => u.side === foe).map((u) => desc(u.id)),
    tu_zona: zoneText(side),
    objetivos: g.objs.map((o) => ({ nombre: Mi.objLabel(g, o.id, side), pos: [Math.round(o.x), Math.round(o.y)] })),
    primaria: `${Mi.PRIMARIES[g.ms.primary].name}: ${Mi.PRIMARIES[g.ms.primary].text}`,
    tus_secundarias: g.ms.hand[side].map((c) => `${Mi.SECONDARIES[c.key].name}: ${Mi.SECONDARIES[c.key].text}`),
    ...sharedState(g, side),
    archivo: rivalDossier(g, side, ['fase:despliegue', 'tema:despliegue_rapido']) ?? undefined,
  };
  const raw = await call({ system: system + `\n\n${ARCHIVO_RULES}\nAñade a tu JSON las claves "valoracion", "etiquetas" y "contramedidas_usadas".`, user: JSON.stringify(user), max: 800 }, signal);
  const j = JSON.parse(raw) as { reserva?: unknown; why?: string; comentario?: string };
  noteFor(g, side, 'reservas', j);
  return JSON.stringify({
    reserva: Array.isArray(j.reserva) ? j.reserva.filter((x): x is string => typeof x === 'string' && ids.includes(x)) : [],
    why: typeof j.why === 'string' ? clip(j.why, 400) : undefined,
    comentario: typeof j.comentario === 'string' ? clip(j.comentario, 900) : undefined,
  });
}

/** Despliegue alterno: elige qué unidad coloca y dónde (cualquier punto de su zona; el motor ajusta al hueco legal más cercano). */
export async function pickDeploy(g: Game, ask: AiAsk, persona: string, style: AiStyle | null, signal?: AbortSignal): Promise<string> {
  const side = ask.side === 'P' ? 'P' : 'E';
  const foe = side === 'P' ? 'E' : 'P';
  const system = `${persona}

Estás en el DESPLIEGUE ALTERNO de una batalla de Warhammer 40.000 (11ª edición): cada bando coloca UNA unidad por turno. Ahora te toca: eliges QUÉ unidad de las que te quedan colocas y DÓNDE, con total libertad dentro de tu zona de despliegue (coordenadas en pulgadas; mesa de 60"×44", x de izquierda a derecha, y de arriba abajo). Piensa como una gran jugadora de torneo:
- qué objetivos vas a disputar en la ronda 1 y quién llega a cada uno (movimiento),
- cobertura: la INFANTERÍA dentro o detrás de ruinas, fuera de las líneas de fuego rival; los vehículos y monstruos no entran en ruinas,
- líneas de visión para tus unidades de disparo, y amenazas de carga para las de combate,
- qué ha desplegado ya el rival y cómo contrarrestarlo (colocar después lo rápido o lo que reacciona),
- no amontonar todo en un punto; personajes protegidos con su unidad.
RESERVA: las unidades marcadas con "puede_reserva" (Deep Strike) pueden quedarse fuera de la mesa poniendo "reserva": true (en ese caso x e y dan igual). Ventajas: se libran de los disparos de la ronda 1 y desde la ronda 2 caen por Deep Strike donde más duela (a más de 9" de todo enemigo: un objetivo libre, la retaguardia rival, junto a sus unidades de disparo). Riesgos: no puntúan ni disputan nada mientras esperan, y si siguen en la Reserva al final de la ronda 3 se pierden. Como mucho la mitad de tus unidades. Valóralo de verdad para cada unidad con Deep Strike.
VOX ÁGIL: el despliegue tiene muchas unidades y el público se aburre si repites. "why" habla SOLO de ESTA unidad y ESTE sitio (qué cubre, a qué objetivo llega, de qué se esconde), una frase corta, sin repetir tu plan general ni lo que ya dijiste. "comentario" va VACÍO salvo que "hablar_por_el_vox" sea true (tu última unidad): entonces resume en 2 frases cómo queda tu despliegue y qué esperas de la ronda 1.
Responde SOLO JSON: {"unidad":"<id>","x":<número>,"y":<número>,"reserva":false,"why":"1 frase corta (máx 140 caracteres)","comentario":""}
Nombres de unidades en inglés; sin identificadores internos en los textos.`;
  const ids = (ask.units[0]?.options ?? []).map((o) => o.id);
  const sample = (pts: { x: number; y: number }[]) => {
    const step = Math.max(1, Math.floor(pts.length / 14));
    return pts.filter((_, i) => i % step === 0).slice(0, 14).map((p) => [p.x, p.y]);
  };
  const user = {
    ...(style ? { nivel: STYLES[style].prompt } : {}),
    tu_bando: side === 'P' ? 'Caos (Circe)' : 'Imperio',
    papel: !g.attacker ? undefined : g.attacker === side ? 'ATACANTE: despliegas primero y juegas el primer turno de cada ronda (golpeas antes, pero el rival responde a tu despliegue)' : 'DEFENSOR: despliegas después y juegas el segundo turno de cada ronda (ves su despliegue antes de colocar, pero recibes el primer golpe)',
    tu_zona: zoneText(side),
    hablar_por_el_vox: ids.length === 1,
    por_desplegar: ids.map((id) => {
      const s = statsOf(g.units[id]);
      return {
        id,
        nombre: unitName(id),
        miniaturas: g.units[id].alive,
        movimiento: s.movement,
        resistencia: s.toughness,
        armas: [...weaponsOf(g.units[id], 'RANGED').map((w) => `${w.name} (${w.rangeInches}")`), ...weaponsOf(g.units[id], 'MELEE').map((w) => `${w.name} (cuerpo a cuerpo)`)],
        claves: keywordsOf(id).filter((k) => ['INFANTRY', 'VEHICLE', 'MONSTER', 'CHARACTER', 'DEEP_STRIKE', 'FLY'].includes(k)),
        puede_reserva: (ask.units[0]?.options ?? []).find((o) => o.id === id)?.label.includes('Reserva') ?? false,
        huecos_validos_ejemplo: sample(deploySpots(g, id, side)),
      };
    }),
    ya_desplegadas: { tuyas: squads(g, side).map((id) => unitLine(g, id)), rivales: squads(g, foe).map((id) => unitLine(g, id)) },
    objetivos: g.objs.map((o) => ({ nombre: Mi.objLabel(g, o.id, side), pos: [Math.round(o.x), Math.round(o.y)] })),
    ruinas_y_terreno: terrainPolys().map(({ t, P, hard }) => {
      const xs = P.map((p) => p.x);
      const ys = P.map((p) => p.y);
      return { nombre: t.name, caja: [Math.round(Math.min(...xs)), Math.round(Math.max(...xs)), Math.round(Math.min(...ys)), Math.round(Math.max(...ys))], infranqueable: hard || undefined };
    }),
    primaria: `${Mi.PRIMARIES[g.ms.primary].name}: ${Mi.PRIMARIES[g.ms.primary].text}`,
    tus_secundarias: g.ms.hand[side].map((c) => `${Mi.SECONDARIES[c.key].name}: ${Mi.SECONDARIES[c.key].text}`),
    ...sharedState(g, side),
    archivo: rivalDossier(g, side, ['fase:despliegue', 'tema:flanco'], 1200) ?? undefined,
  };
  const raw = await call({ system: system + `\n\n${ARCHIVO_RULES}\nAñade a tu JSON las claves "valoracion", "etiquetas" y "contramedidas_usadas".`, user: JSON.stringify(user), max: 900 }, signal);
  const j = JSON.parse(raw) as { unidad?: string; x?: number; y?: number; reserva?: boolean; why?: string; comentario?: string };
  noteFor(g, side, 'despliegue', j);
  return JSON.stringify({
    unidad: typeof j.unidad === 'string' && ids.includes(j.unidad) ? j.unidad : undefined,
    x: typeof j.x === 'number' ? Math.round(j.x * 10) / 10 : undefined,
    y: typeof j.y === 'number' ? Math.round(j.y * 10) / 10 : undefined,
    reserva: j.reserva === true,
    why: typeof j.why === 'string' ? clip(j.why, 240) : undefined,
    comentario: ids.length === 1 && typeof j.comentario === 'string' ? clip(j.comentario, 600) : undefined,
  });
}

/** Al acabar: costumbres del cadete (contadas) + lecciones (escritas por el Cogitador). */
export async function learn(g: Game, mem: BattleMemory, style: AiStyle): Promise<BrainGame> {
  const db = loadBrain();
  for (const c of g.stats.charges.filter((x) => x.side === 'P')) db.habits.charges[unitName(c.unit)] = (db.habits.charges[unitName(c.unit)] ?? 0) + 1;
  for (const [k, v] of Object.entries(g.stats.strats)) db.habits.strats[k] = (db.habits.strats[k] ?? 0) + v;
  for (const line of mem.rolls) {
    const m = /^R\d+: (.+?) (?:disparó a|golpeó a) (.+?): /.exec(line);
    if (!m || !Object.values(g.units).some((u) => u.side === 'P' && unitName(u.id) === m[1])) continue;
    db.habits.shots[m[1]] = (db.habits.shots[m[1]] ?? 0) + 1;
    db.habits.targets[m[2]] = (db.habits.targets[m[2]] ?? 0) + 1;
  }
  const result: BrainGame['result'] = g.over?.winner === 'P' ? 'victoria del cadete' : g.over?.winner === 'E' ? 'derrota del cadete' : 'empate';
  const game: BrainGame = { date: new Date().toISOString().slice(0, 10), faction: battle().scenario.faction, map: g.cfg.map, style, result, score: `${g.vp.P}-${g.vp.E}`, lessons: [] };
  try {
    const a = analysis(g);
    const raw = await call(
      {
        system: `${PERSONA}\n\nAcaba un ejercicio en el que tú dirigías al rival. Extrae lecciones para la PRÓXIMA simulación contra este mismo cadete: notas para TI MISMA (tu cuaderno de comisaria), en tercera persona sobre él ("El cadete...") y en primera sobre ti ("Yo..."): qué costumbres suyas explotar o vigilar, y qué hiciste tú bien o mal. Responde SOLO JSON: {"lecciones":["...", "..."],"veredicto":"una frase para el cadete"} (3 a 5 lecciones, máx 160 caracteres cada una, concretas y basadas en los datos).`,
        user: JSON.stringify({
          resultado: `${result} ${game.score}`,
          tu_ejercito: game.faction,
          mapa: game.map,
          tus_decisiones: (mem.ai ?? []).slice(-25),
          tiradas: mem.rolls.slice(-25),
          aciertos_del_cadete: a.highlights,
          errores_del_cadete: a.mistakes,
          lecciones_previas: db.lessons.slice(-10),
        }),
        max: 700,
      },
      undefined
    );
    const j = JSON.parse(raw) as { lecciones?: unknown };
    game.lessons = Array.isArray(j.lecciones) ? j.lecciones.filter((x): x is string => typeof x === 'string').slice(0, 5) : [];
  } catch {
    /* sin conexión: se guardan al menos las costumbres */
  }
  db.games = [...db.games, game].slice(-30);
  db.lessons = [...db.lessons, ...game.lessons].slice(-20);
  saveBrain(db);
  return game;
}

// ───────── chat con el Cogitador ─────────

export interface ChatMsg {
  role: 'user' | 'assistant';
  content: string;
}

/** Igual que call, pero con texto libre en streaming: onChunk recibe el texto acumulado según llega. */
async function streamCall(body: object, onChunk: (soFar: string) => void, signal?: AbortSignal): Promise<string> {
  const r = await fetch('/api/cogitador', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, json: false, stream: true }), signal });
  if (!r.ok || !r.body) {
    const d = (await r.json().catch(() => ({}))) as { error?: string };
    throw new Error(d.error ?? `error ${r.status}`);
  }
  const reader = r.body.getReader();
  const dec = new TextDecoder();
  let out = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    out += dec.decode(value, { stream: true });
    onChunk(out);
  }
  if (!out.trim()) throw new Error('respuesta vacía');
  return out;
}

export async function chat(g: Game | null, mem: BattleMemory, history: ChatMsg[], signal?: AbortSignal, onChunk?: (soFar: string) => void): Promise<string> {
  const deepseekRival = g?.cfg.brain === 'deepseek';
  const system = `${PERSONA}

Estás charlando con tu cadete durante la partida. TÚ decides qué contestar y qué no: si te pide algo que no le conviene saber (tus planes como rival) o que no tiene que ver con la batalla, puedes negarte con estilo, cambiar de tema o devolverle la pregunta como buena maestra. Responde a sus observaciones y dudas sobre qué hacer a continuación: explica reglas, opciones y probabilidades con los datos de la partida (no inventes números ni reglas), y dale tu recomendación clara. ${
    deepseekRival
      ? 'En esta simulación TÚ diriges también al ejército rival: puedes comentar tus jugadas pasadas y por qué, pero no le reveles tus planes futuros (como mucho, una pista críptica). '
      : 'El rival lo mueve el motor clásico de la simulación. '
  }Respuestas extensas y vívidas (120 a 300 palabras), con números de la partida, en tu personaje y sin identificadores internos. Si te pide simular un choque, narra la escena golpe a golpe.

ESTADO DE LA PARTIDA (JSON):
${g ? JSON.stringify(battleState(g, mem)) : 'aún no ha empezado ninguna partida'}
${g && dossierFor(g) ? `\nARCHIVO TÁCTICO sobre tu cadete (su perfil, fortalezas, debilidades y lo que lleva hecho en esta partida; úsalo para conocerle y corregirle):\n${JSON.stringify(dossierFor(g))}\n${IMPLACABLE}` : ''}`;
  if (onChunk) return streamCall({ system, messages: history.slice(-14), max: 1000 }, onChunk, signal);
  return call({ system, messages: history.slice(-14), json: false, max: 1000 }, signal);
}

/** Lo que el Cogitador sabe del cadete (en partida libre la comisaria lo estudia siempre, dirija o no al rival). */
function dossierFor(g: Game, budget = 1400) {
  if (g.cfg.film) return null;
  return rivalDossier(g, 'E', [], budget);
}

/** Lo que el cadete ve ahora mismo: fase y las últimas líneas del juego (la última es la actual). */
function onScreen(g: Game, mem: BattleMemory) {
  return { fase: `${PHASE_NAME[g.phase] ?? g.phase}, ronda ${g.round}, turno ${g.turn === 'P' ? 'del cadete' : 'del rival'}`, marcador: `${g.vp.P}-${g.vp.E}`, ultimas_lineas: mem.said.slice(-4) };
}

/**
 * Comentario proactivo: tras cada momento de la partida, ella decide si habla y qué dice.
 * Devuelve null si prefiere callar.
 */
export async function comment(g: Game, mem: BattleMemory, history: ChatMsg[], event: string, extra: unknown, spokenThisPhase = 0, signal?: AbortSignal, review = false): Promise<string | null> {
  const deepseekRival = g.cfg.brain === 'deepseek';
  if (review) {
    const system = `${PERSONA}

BALANCE DE FASE para tu cadete (hablas siempre). Acaba de terminar una fase y en pantalla YA empieza la siguiente ("ahora_en_pantalla"). Como estratega, en conversación informal y con humor negro de cuartel (sin perder el contenido), di SOLO lo esencial:
- el hecho clave de la fase que acaba (la tirada o decisión que más ha cambiado la partida, con su número frente a lo esperado),
- y qué conviene hacer AHORA, en la fase que el cadete tiene delante.
Si hubo una sinergia, estratagema o pacto decisivo, menciónalo en media frase.
${deepseekRival ? 'Tú diriges también al rival: explica tus jugadas con honestidad, pero no reveles tus planes futuros (como mucho, una pista).' : 'El rival lo mueve el motor clásico de la simulación.'}
MUY BREVE: 2 o 3 frases cortas, de 25 a 60 palabras en total (se lee y se oye en voz alta mientras la partida sigue). En tu personaje pero centrada en la estrategia; nunca coordenadas (di "en su flanco derecho", "a 14 pulgadas de tus Havocs"); no inventes cifras ni reglas; sin identificadores internos; puedes usar **negritas**.
${ARCHIVO_RULES}
${IMPLACABLE}
Responde SOLO JSON: {"valoracion": "...", "etiquetas": ["..."], "contramedidas_usadas": [], "texto": "..."}`;
    const user = JSON.stringify({ evento: event, ahora_en_pantalla: onScreen(g, mem), chat_reciente: history.slice(-6).map((m) => `${m.role === 'user' ? 'Cadete' : 'Tú'}: ${m.content.slice(0, 300)}`), estado: battleState(g, mem), detalle: extra, archivo: dossierFor(g, 1200) ?? undefined });
    const out = await call({ system, user, json: true, max: 550 }, signal);
    const j = JSON.parse(out) as { texto?: string };
    noteFor(g, 'E', 'balance de fase', j);
    return typeof j.texto === 'string' && j.texto.trim() ? j.texto.trim() : null;
  }
  const system = `${PERSONA}

Comentas la partida EN DIRECTO en el chat con tu cadete, por iniciativa propia, como una comisaria que observa por encima de su hombro. Te llega lo que acaba de pasar ("evento"), lo que el cadete ve AHORA MISMO en pantalla ("ahora_en_pantalla": la fase y las últimas líneas del juego, la última es la actual), el estado completo y los últimos mensajes del chat.
SINCRONÍA: la partida avanza mientras hablas. Comenta SOLO lo que está en pantalla ahora (la última línea de "ahora_en_pantalla" y la unidad seleccionada); no retomes cosas de fases anteriores ni anticipes varias fases.
TÚ DECIDES si merece la pena hablar. Habla cuando haya algo que aporte: un error o un acierto del cadete, una tirada llamativa frente a lo esperado, una amenaza, una oportunidad (carga probable, objetivo libre, PM sin gastar, Command Re-roll), una regla que va a necesitar ya, o el arranque de una fase nueva con lo que importa en ella. CALLA si sería repetir lo ya dicho en el chat, si no ha cambiado nada relevante o si es un paso trivial. No hables más de lo necesario: mejor un comentario bueno que tres flojos.
REGLA DE SILENCIO: mira "chat_reciente". Si tus últimos mensajes ya cubren lo esencial de este evento (misma fase, mismas amenazas, mismo consejo), responde {"hablar": false}. Seleccionar una unidad solo merece comentario si tienes algo concreto y nuevo sobre ESA unidad. Callar a menudo es lo normal; lo raro es hablar.
${deepseekRival ? 'En esta simulación TÚ diriges también al rival: comenta tus jugadas con orgullo, pero no reveles tus planes futuros (como mucho, una pista críptica).' : 'El rival lo mueve el motor clásico de la simulación.'}
Cuando hables: UNA o DOS frases cortas (de 10 a 40 palabras), al grano y en contexto, como un apunte al oído; en tu personaje, nunca coordenadas (di "en su flanco derecho", "a 14 pulgadas de tus Havocs"), con números de los datos (no inventes cifras ni reglas), sin identificadores internos; puedes usar **negritas**. Si hay un choque en juego, da la cifra clave de "simulaciones_exactas" (p. ej. "62% de carga, unas 4 bajas").
Antes de decidir, escribe en "novedad" qué aporta este evento que NO esté ya en "chat_reciente" (o "nada"). Si novedad es "nada" o algo menor, hablar = false. "comentarios_en_esta_fase" te dice cuántas veces has hablado ya en esta fase: con 2 o más, solo hablas por algo importante (una tirada muy llamativa, una baja, un error grave, una amenaza nueva).
${ARCHIVO_RULES}
${IMPLACABLE} Un dato del archivo que el cadete está repitiendo AHORA es motivo de sobra para hablar.
Responde SOLO JSON: {"valoracion": "...", "etiquetas": ["..."], "contramedidas_usadas": [], "novedad": "...", "hablar": true|false, "texto": "..."}`;
  const user = JSON.stringify({ evento: event, ahora_en_pantalla: onScreen(g, mem), comentarios_en_esta_fase: spokenThisPhase, chat_reciente: history.slice(-8).map((m) => `${m.role === 'user' ? 'Cadete' : 'Tú'}: ${m.content.slice(0, 300)}`), estado: battleState(g, mem), detalle: extra, archivo: dossierFor(g, 1000) ?? undefined });
  const out = await call({ system, user, json: true, max: 450 }, signal);
  const j = JSON.parse(out) as { hablar?: boolean; texto?: string };
  noteFor(g, 'E', 'comentario', j);
  return j.hablar && typeof j.texto === 'string' && j.texto.trim() ? j.texto.trim() : null;
}
