// El Cogitador con vida propia: le pasamos a DeepSeek (vía el puente local /api/cogitador) todo lo que sabe
// de la batalla y él decide qué decirte ahora, qué callarse y qué guardarse para fases más avanzadas.
// No toca la partida: solo lee. Nunca usa Math.random (las repeticiones siguen idénticas).
import type { Mood } from '../tutorial/scenes';
import { battle } from './battle';
import { actionsFor, analysis } from './flow';
import { engagedWith, Game, keywordsOf, members, objectiveOf, PHASE_NAME, squadOf, squads, statsOf, unitName, woundsLeft } from './game';
import * as Mi from './missions';

export type AiTone = 'now' | 'warn' | 'rule' | 'combo' | 'praise' | 'scold';
export interface AiBubble {
  tone: AiTone;
  text: string;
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

Responde SOLO con JSON válido:
{"bocadillos":[{"tono":"now|warn|rule|combo|praise|scold","texto":"..."}],"humor":"feliz|emocionado|pensando|preocupado|malvado","later":["nota breve", "..."]}
- 1 a 3 bocadillos, cada uno de 160 caracteres como máximo.
- tono: now = consejo para ya, warn = peligro, rule = recordatorio de regla, combo = sinergia, praise = acierto, scold = error.
- later: como mucho 4 notas, las que sigan pendientes (incluye las que recibiste y aún no tocan).`;

const r1 = (x: number) => Math.round(x * 10) / 10;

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
    reserva: u.reserve || undefined,
    pos: u.reserve ? undefined : [r1(u.x), r1(u.y)],
    perfil: `M${s.movement} R${s.toughness} Sv${s.save}+${s.invuln ? ` inv${s.invuln}+` : ''} H${s.woundsPerModel} OC${s.oc}`,
    claves: keywordsOf(id).join(','),
    en_objetivo: objectiveOf(g, id) ? Mi.objLabel(g, objectiveOf(g, id)!) : undefined,
    trabada_con: engagedWith(g, id).map(unitName),
    ya: [u.moved && 'movió', u.advanced && 'avanzó', u.fellBack && 'retrocedió', u.shot && 'disparó', u.charged && 'cargó', u.fought && 'combatió'].filter(Boolean),
    bajas_causadas: crew.reduce((n, m) => n + m.kills, 0) || undefined,
  };
}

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

const TONES: AiTone[] = ['now', 'warn', 'rule', 'combo', 'praise', 'scold'];
const MOODS: Mood[] = ['feliz', 'emocionado', 'pensando', 'preocupado', 'malvado'];

export async function askCogitator(snap: unknown, signal?: AbortSignal): Promise<AiReply> {
  const r = await fetch('/api/cogitador', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ system: SYSTEM, user: JSON.stringify(snap) }),
    signal,
  });
  const data = (await r.json()) as { content?: string; error?: string };
  if (!r.ok || !data.content) throw new Error(data.error ?? `error ${r.status}`);
  const j = JSON.parse(data.content) as { bocadillos?: { tono?: string; texto?: string }[]; humor?: string; later?: unknown };
  const bubbles = (j.bocadillos ?? [])
    .filter((b) => typeof b.texto === 'string' && b.texto.trim())
    .slice(0, 3)
    .map((b) => ({ tone: (TONES.includes(b.tono as AiTone) ? b.tono : 'now') as AiTone, text: b.texto!.trim().slice(0, 240) }));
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
