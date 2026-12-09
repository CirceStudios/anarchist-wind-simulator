// V5 · El Cogitador profesora: pregunta antes de actuar, corrige con las cifras exactas del motor,
// puntúa por áreas (modo examen) y apunta tus fallos para volver a preguntarte en otras partidas.
// Solo lee la partida: no toca los dados ni el registro (las repeticiones no cambian).
import { L } from '../i18n';
import { matchup } from './cogitatorAI';
import { call, getPersona } from './enemyBrain';
import { rangedTargets } from './flow';
import { Game, keywordsOf, members, objectiveOf, squadEdge, squads, statsOf, unitName, weaponsOf, woundsLeft } from './game';

export type Area = 'posicionamiento' | 'objetivos' | 'disparo' | 'carga y combate' | 'estratagemas' | 'pactos y riesgo' | 'reglas';
export const AREAS: Area[] = ['posicionamiento', 'objetivos', 'disparo', 'carga y combate', 'estratagemas', 'pactos y riesgo', 'reglas'];

export type Topic = 'objetivo_disparo' | 'carga' | 'herir' | 'salvar' | 'objetivo_mesa' | 'debate' | 'reroll' | 'pacto';

export interface Question {
  id: string;
  topic: Topic;
  area: Area;
  text: string; // lo que pregunta
  facts: Record<string, unknown>; // datos exactos del motor para corregir
  best?: string; // respuesta de referencia (para corregir sin IA)
  keywords?: string[]; // nombres que deberían salir en una buena respuesta
  open?: boolean; // debate: no hay respuesta única
}

export interface Graded {
  q: Question;
  answer: string;
  score: number; // 0-10
  text: string; // la corrección de la profesora
}

// ───────────── ajustes ─────────────

export type Freq = 'off' | 'pocas' | 'muchas';
export const getFreq = (): Freq => (localStorage.getItem('aw-profe') as Freq) || 'pocas';
export const setFreq = (f: Freq) => localStorage.setItem('aw-profe', f);
export const examOn = () => localStorage.getItem('aw-examen') === 'on';
export const setExam = (on: boolean) => localStorage.setItem('aw-examen', on ? 'on' : 'off');

// ───────────── el examen de esta partida ─────────────

let exam: Graded[] = [];
let examKey = '';
/** Empieza (o retoma) el examen de una partida concreta. */
export function examFor(key: string) {
  if (key !== examKey) {
    examKey = key;
    exam = [];
  }
  return exam;
}
export const examResults = () => exam;

export function examReport(list: Graded[] = exam) {
  const by = new Map<Area, number[]>();
  for (const x of list) by.set(x.q.area, [...(by.get(x.q.area) ?? []), x.score]);
  const areas = [...by.entries()].map(([area, ss]) => ({ area, n: ss.length, avg: ss.reduce((a, b) => a + b, 0) / ss.length }));
  const all = list.map((x) => x.score);
  return { areas, total: all.length ? all.reduce((a, b) => a + b, 0) / all.length : null, n: all.length };
}

// ───────────── expediente de fallos (entre partidas) ─────────────

interface Weak {
  topic: Topic;
  area: Area;
  note: string; // en qué falló
  fails: number;
  oks: number; // aciertos seguidos desde el último fallo
}
const WEAK_KEY = 'aw-repaso';
export function weakList(): Weak[] {
  try {
    return JSON.parse(localStorage.getItem(WEAK_KEY) ?? '[]') as Weak[];
  } catch {
    return [];
  }
}
function saveWeak(w: Weak[]) {
  localStorage.setItem(WEAK_KEY, JSON.stringify(w.slice(-30)));
}
/** Apunta el resultado: los fallos entran al expediente y salen al acertarlos 2 veces seguidas. */
export function recordResult(g: Graded) {
  const w = weakList();
  const i = w.findIndex((x) => x.topic === g.q.topic);
  if (g.score < 6) {
    if (i >= 0) {
      w[i].fails++;
      w[i].oks = 0;
      w[i].note = g.text.slice(0, 160);
    } else w.push({ topic: g.q.topic, area: g.q.area, note: g.text.slice(0, 160), fails: 1, oks: 0 });
  } else if (i >= 0 && g.score >= 7) {
    w[i].oks++;
    if (w[i].oks >= 2) w.splice(i, 1);
  }
  saveWeak(w);
  exam.push(g);
}

// ───────────── reglas básicas (para preguntas de regla) ─────────────

export function woundOn(s: number, t: number): number {
  if (s >= 2 * t) return 2;
  if (s > t) return 3;
  if (s === t) return 4;
  if (s * 2 <= t) return 6;
  return 5;
}
export function saveOn(save: number, ap: number, invuln?: number): number | null {
  const mod = save - ap; // ap viene en negativo (-2)
  const best = Math.min(mod, invuln ?? 99);
  return best > 6 ? null : best;
}
const pct = (p: number) => `${Math.round(p * 100)}%`;
const pOn = (n: number) => Math.max(0, Math.min(1, (7 - n) / 6));

// ───────────── generador de preguntas ─────────────

let seq = 0;
let ruleTurn = 0;
const nid = () => `q${++seq}`;

function shootQuestion(g: Game): Question | null {
  for (const id of squads(g, 'P')) {
    const u = g.units[id];
    if (u.shot || u.reserve) continue;
    const ts = rangedTargets(g, id);
    if (ts.length < 2) continue;
    const opts = ts.slice(0, 4).map((t) => {
      const m = matchup(g, id, t);
      return { t, name: unitName(t), dmg: m.disparo?.danio_esperado ?? 0, kills: m.disparo?.bajas_esperadas ?? 0, wipe: m.disparo?.prob_aniquilar ?? '0%', obj: !!objectiveOf(g, t) };
    });
    const best = [...opts].sort((a, b) => b.kills - a.kills || b.dmg - a.dmg)[0];
    return {
      id: nid(),
      topic: 'objetivo_disparo',
      area: 'disparo',
      text: L(
        `Antes de disparar, cadete: **${unitName(id)}** tiene a tiro a ${opts.map((o) => `**${o.name}**`).join(', ')}. ¿A quién disparas y por qué?`,
        `Before shooting, cadet: **${unitName(id)}** has ${opts.map((o) => `**${o.name}**`).join(', ')} in range. Who do you shoot and why?`,
      ),
      facts: { unidad: unitName(id), opciones: opts.map((o) => ({ objetivo: o.name, danio_esperado: o.dmg, bajas_esperadas: o.kills, prob_aniquilar: o.wipe, esta_en_objetivo: o.obj })) },
      best: L(`${best.name}: ~${best.kills} bajas esperadas (${best.dmg} de daño)`, `${best.name}: ~${best.kills} expected kills (${best.dmg} damage)`),
      keywords: [best.name],
    };
  }
  return null;
}

function chargeQuestion(g: Game): Question | null {
  for (const id of squads(g, 'P')) {
    const u = g.units[id];
    if (u.charged || u.advanced || u.fellBack || u.reserve || !weaponsOf(u, 'MELEE').length) continue;
    const foes = squads(g, 'E').filter((t) => squadEdge(g, id, t) <= 12 && squadEdge(g, id, t) > 1);
    if (!foes.length) continue;
    const t = foes.sort((a, b) => squadEdge(g, id, a) - squadEdge(g, id, b))[0];
    const m = matchup(g, id, t);
    return {
      id: nid(),
      topic: g.cp.P >= 1 && !g.cmdArmed ? 'reroll' : 'carga',
      area: 'carga y combate',
      text: L(
        `**${unitName(id)}** puede cargar contra **${unitName(t)}** (a ${squadEdge(g, id, t).toFixed(1)}"). ¿Qué probabilidad le das a la carga? ¿La intentas${g.cp.P >= 1 ? ', y gastarías el Command Re-roll' : ''}?`,
        `**${unitName(id)}** can charge **${unitName(t)}** (${squadEdge(g, id, t).toFixed(1)}" away). What odds do you give the charge? Do you attempt it${g.cp.P >= 1 ? ', and would you spend Command Re-roll' : ''}?`,
      ),
      facts: { carga: m.carga, combate_si_llega: m.combate && { danio: m.combate.danio_esperado, bajas: m.combate.bajas_esperadas, aniquilar: m.combate.prob_aniquilar }, respuesta_rival: matchup(g, t, id).combate?.danio_esperado, pm: g.cp.P },
      best: m.carga,
      keywords: [],
    };
  }
  return null;
}

function ruleQuestion(g: Game): Question | null {
  const all = squads(g, 'P').filter((id) => !g.units[id].reserve);
  const k = ruleTurn++;
  const mine = [...all.slice(k % Math.max(1, all.length)), ...all.slice(0, k % Math.max(1, all.length))]; // rota de unidad cada vez
  for (const id of mine) {
    const foes = squads(g, 'E').sort((a, b) => squadEdge(g, id, a) - squadEdge(g, id, b));
    const t = foes[Math.floor(k / 2) % Math.min(2, foes.length)] ?? foes[0];
    if (!t) continue;
    const ws = members(g, id)
      .flatMap((m) => weaponsOf(m, 'RANGED').concat(weaponsOf(m, 'MELEE')))
      .filter((x) => x.strength > 0);
    const w = ws[k % Math.max(1, ws.length)];
    if (!w) continue;
    const ts = statsOf(g.units[t]);
    const wo = woundOn(w.strength, ts.toughness);
    const sv = saveOn(ts.save, w.ap, ts.invuln);
    const asksSave = k % 2 === 1;
    return {
      id: nid(),
      topic: asksSave ? 'salvar' : 'herir',
      area: 'reglas',
      text: asksSave
        ? L(
            `Pregunta de reglas: tu **${w.name}** (FP ${w.ap}) impacta a **${unitName(t)}** (salvación ${ts.save}+${ts.invuln ? `, invulnerable ${ts.invuln}++` : ''}). ¿A cuánto salva?`,
            `Rules check: your **${w.name}** (AP ${w.ap}) hits **${unitName(t)}** (Save ${ts.save}+${ts.invuln ? `, Invuln ${ts.invuln}++` : ''}). What save roll do they need?`,
          )
        : L(
            `Pregunta de reglas: tu **${w.name}** tiene Fuerza ${w.strength}. Contra **${unitName(t)}** (Resistencia ${ts.toughness}), ¿a cuánto hiere?`,
            `Rules check: your **${w.name}** has Strength ${w.strength}. Against **${unitName(t)}** (Toughness ${ts.toughness}), what do you wound on?`,
          ),
      facts: asksSave
        ? { salvacion: ts.save, fp: w.ap, invulnerable: ts.invuln ?? null, salva_a: sv ? `${sv}+` : L('no salva', 'no save'), prob_fallar: sv ? pct(1 - pOn(sv)) : '100%' }
        : { fuerza: w.strength, resistencia: ts.toughness, hiere_a: `${wo}+`, prob: pct(pOn(wo)), regla: 'S≥2T: 2+ · S>T: 3+ · S=T: 4+ · S<T: 5+ · S≤T/2: 6+' },
      best: asksSave ? (sv ? `${sv}+` : L('no tiene salvación', 'no save allowed')) : `${wo}+`,
      keywords: [asksSave ? (sv ? String(sv) : 'no') : String(wo)],
    };
  }
  return null;
}

function objectiveQuestion(g: Game): Question | null {
  if (g.round < 2) return null;
  const objs = g.objs.map((o, i) => ({ n: i + 1, ctrl: g.control[o.id] ?? 'nadie', near: squads(g, 'P').filter((id) => !g.units[id].reserve).sort((a, b) => Math.hypot(g.units[a].x - o.x, g.units[a].y - o.y) - Math.hypot(g.units[b].x - o.x, g.units[b].y - o.y))[0] }));
  return {
    id: nid(),
    topic: 'objetivo_mesa',
    area: 'objetivos',
    text: L(
      `Movimiento, ronda ${g.round}. Marcador ${g.vp.P}-${g.vp.E}. ¿Qué objetivo es tu prioridad este turno y qué unidad lo toma o lo defiende?`,
      `Movement, round ${g.round}. Score ${g.vp.P}-${g.vp.E}. Which objective is your priority this turn and which unit takes or holds it?`,
    ),
    facts: { objetivos: objs.map((o) => ({ objetivo: o.n, controla: o.ctrl === 'P' ? 'tú' : o.ctrl === 'E' ? 'rival' : 'nadie', tu_unidad_mas_cercana: o.near ? unitName(o.near) : null })), primaria: g.ms.primary },
    open: true,
  };
}

function debateQuestion(g: Game): Question {
  const mine = squads(g, 'P').reduce((s, id) => s + woundsLeft(g, id), 0);
  const theirs = squads(g, 'E').reduce((s, id) => s + woundsLeft(g, id), 0);
  const ahead = g.vp.P - g.vp.E;
  const prompt =
    ahead >= 10
      ? L('¿Te atrincheras en lo que controlas y proteges la ventaja, o sigues apretando para rematar? Defiende tu postura.', 'Do you dig in on what you hold to protect your lead, or keep pushing to finish them off? Defend your call.')
      : ahead <= -10
        ? L('¿Arriesgas todo a por la primaria para remontar, o preservas tus unidades para las rondas 4 y 5? Defiende tu postura.', 'Do you risk everything on Primary to catch up, or preserve units for rounds 4 and 5? Defend your call.')
        : L('¿Vas a por la primaria con todo, o guardas tus escuadras clave para las últimas rondas? Defiende tu postura.', 'Do you go all-in on Primary now, or hold key squads for the late rounds? Defend your call.');
  return {
    id: nid(),
    topic: 'debate',
    area: 'posicionamiento',
    text: L(
      `Debate de final de ronda ${g.round - 1}: marcador ${g.vp.P}-${g.vp.E}, te quedan ${mine} heridas en mesa contra ${theirs}. ${prompt}`,
      `End of round ${g.round - 1} debate: score ${g.vp.P}-${g.vp.E}, you have ${mine} wounds on board vs ${theirs}. ${prompt}`,
    ),
    facts: { marcador: `${g.vp.P}-${g.vp.E}`, heridas_tuyas: mine, heridas_rival: theirs, ronda_que_empieza: g.round },
    open: true,
  };
}

function pactQuestion(g: Game): Question | null {
  const id = squads(g, 'P').find((x) => !g.units[x].reserve && rangedTargets(g, x).length);
  if (!id) return null;
  const ld = statsOf(g.units[id]).leadership;
  const p = (() => {
    let ok = 0;
    for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) if (a + b >= ld) ok++;
    return ok / 36;
  })();
  return {
    id: nid(),
    topic: 'pacto',
    area: 'pactos y riesgo',
    text: L(
      `**${unitName(id)}** puede hacer un Pacto Oscuro al disparar (Lethal o Sustained Hits). Su Liderazgo es ${ld}+: ¿qué probabilidad tiene de pasar el test y cuándo NO te compensa?`,
      `**${unitName(id)}** can make a Dark Pact when shooting (Lethal or Sustained Hits). Its Leadership is ${ld}+: what are its odds of passing the test, and when is it NOT worth it?`,
    ),
    facts: { liderazgo: `${ld}+`, prob_pasar: pct(p), si_falla: L('D3 heridas mortales a la propia unidad', 'D3 mortal wounds to the unit itself'), keywords: keywordsOf(id).join(' ') },
    best: `${pct(p)} (2D6 ≥ ${ld})`,
    keywords: [String(Math.round(p * 100))],
  };
}

export type Moment = 'disparo' | 'carga' | 'movimiento' | 'ronda';

/** La pregunta que toca en este momento (o null). Prioriza lo que tienes en el expediente de fallos. */
export function questionFor(g: Game, moment: Moment): Question | null {
  const weak = weakList().map((w) => w.topic);
  const pick = (cands: (Question | null)[]) => {
    const ok = cands.filter(Boolean) as Question[];
    return ok.find((q) => weak.includes(q.topic)) ?? ok[0] ?? null;
  };
  if (moment === 'disparo') return pick(seq % 3 === 2 ? [ruleQuestion(g), pactQuestion(g), shootQuestion(g)] : [shootQuestion(g), pactQuestion(g), ruleQuestion(g)]);
  if (moment === 'carga') return pick([chargeQuestion(g)]);
  if (moment === 'movimiento') return pick(seq % 2 ? [objectiveQuestion(g), ruleQuestion(g)] : [ruleQuestion(g), objectiveQuestion(g)]);
  return debateQuestion(g);
}

// ───────────── corrección ─────────────

function localGrade(q: Question, answer: string): Graded {
  const a = answer.toLowerCase();
  if (q.open) {
    const long = answer.split(/\s+/).length >= 8;
    return {
      q,
      answer,
      score: long ? 7 : 5,
      text: long ? L('Postura defendida. Ahora mira los datos: ', 'Position defended. Now check the numbers: ') + JSON.stringify(q.facts) : L('Necesito que argumentes más, cadete: ¿por qué?', 'I need stronger reasoning, cadet: why?'),
    };
  }
  const hit = (q.keywords ?? []).some((k) => k && a.includes(k.toLowerCase().split(' ')[0]));
  return { q, answer, score: hit ? 8 : 3, text: hit ? L(`Correcto: ${q.best}.`, `Correct: ${q.best}.`) : L(`No. La buena era: ${q.best}.`, `No. The right answer was: ${q.best}.`) };
}

/** Corrige una respuesta. Con DeepSeek: corrección razonada; sin él, comprobación local. */
export async function grade(g: Game, q: Question, answer: string, useAi: boolean, devil: boolean): Promise<Graded> {
  if (!useAi) return localGrade(q, answer);
  const system = `${getPersona()}

${L(
  `Eres su PROFESORA en mitad de la partida. Le hiciste una pregunta y te ha contestado. Corrígele con las cifras EXACTAS de "datos" (no inventes números ni reglas):
- di si acierta, qué parte sí y qué parte no, y la respuesta de referencia con su número;
${q.open ? (devil ? '- es un DEBATE: haz de ABOGADA DEL DIABLO, rebate su postura con el mejor argumento contrario (usando los datos) y termina con una pregunta que le obligue a pensar;' : '- es un DEBATE: valora sus argumentos con los datos;') : '- si falla, explica en una frase el porqué para que no vuelva a fallar;'}
- breve: 2 a 4 frases (40-90 palabras), en tu personaje, sin coordenadas ni identificadores.
Pon una nota de 0 a 10 (10 = lo que haría una veterana; en debates, la calidad del argumento).
Responde SOLO JSON: {"nota": <0-10>, "texto": "..."}`,
  `You are their INSTRUCTOR mid-match. You asked a question and they answered. Grade them using the EXACT numbers from "datos" (do not invent numbers or rules):
- state if they are right, what part is accurate and what isn't, and the reference answer with its numbers;
${q.open ? (devil ? "- it's a DEBATE: play DEVIL'S ADVOCATE, counter their position with the strongest opposing argument (using the data) and end with a thought-provoking question;" : "- it's a DEBATE: evaluate their reasoning against the data;") : '- if wrong, explain in one sentence why so they do not repeat the mistake;'}
- concise: 2 to 4 sentences (40-90 words), in character, no raw coordinates or internal IDs. Respond in English.
Score from 0 to 10 (10 = veteran mastery; in debates, quality of argument).
Respond ONLY JSON: {"nota": <0-10>, "texto": "..."}`,
)}`;
  const user = JSON.stringify({ pregunta: q.text.replace(/\*\*/g, ''), respuesta_del_cadete: answer, datos: q.facts, referencia: q.best ?? null, marcador: `${g.vp.P}-${g.vp.E}`, ronda: g.round });
  try {
    const out = await call({ system, user, json: true, max: 400 });
    const j = JSON.parse(out) as { nota?: number; texto?: string };
    const score = Math.max(0, Math.min(10, Math.round(Number(j.nota) || 0)));
    return { q, answer, score, text: (j.texto ?? '').trim() || localGrade(q, answer).text };
  } catch {
    return localGrade(q, answer);
  }
}
