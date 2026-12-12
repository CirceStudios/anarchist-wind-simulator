// 🜏 EL CONSEJO DE CIRCE: en la Gran Cruzada puedes hablar con Circe (DeepSeek) sobre próximos movimientos,
// estrategia o lo que se te ocurra. Ella ve el estado real de la galaxia y te aconseja con su voz (Polly).
// La conversación se guarda en la campaña; no toca el RNG de ninguna batalla.
import { L } from '../i18n';
import { almaPrompt, aplicar, extraMsg, freshAlma, type Alma, type Tono } from './alma/alma';
import { CIRCE } from './alma/fichas';
import { FAC_NAME, galaxy, galaxySnapshot, gstate, mineSys, ownerOf, save, visibleSet, type GState } from './galaxia/estado';
import { freshBond, MEM_PROMPT, remember, settle, trivialPenalty, type Bond } from './galaxia/vinculos';
import { circeIntel, missionDone, missionMenu, type CMision } from './galaxia/circemision';
import { anotaHilo, NOVELA, yaDicho } from './galaxia/hilo';

export interface ConsejoMsg {
  who: 'rey' | 'circe';
  text: string;
  turn: number;
  audiencia?: boolean; // te la pidió ella
  intercom?: string; // audiencia del Intercom a la que pertenece el mensaje
  tono?: Tono; // Turbopepino
  secreto?: string;
  voz?: string; // con marcas de voz
}

const ext = (c: object) => c as { consejo?: ConsejoMsg[]; circe?: CirceMood };
export const consejo = (c: object) => (ext(c).consejo ??= []);

export function recordCirceAudience(g: GState, id: string, messages: Pick<ConsejoMsg, 'who' | 'text'>[]) {
  const chat = consejo(g);
  const recent = chat.slice(-messages.length);
  if (messages.every((m, i) => recent[i]?.intercom === id && recent[i].who === m.who && recent[i].text === m.text)) return;
  chat.push(...messages.map((m) => ({ ...m, turn: g.turn, intercom: id })));
  ext(g).consejo = chat.slice(-30);
  save();
}

/** Cada visita a una audiencia es un intento nuevo: el relato empieza de cero, así que lo que se contestó antes no cuenta. */
export function resetCirceAudience(g: GState, id: string) {
  const chat = consejo(g);
  if (!chat.some((m) => m.intercom === id)) return;
  ext(g).consejo = chat.filter((m) => m.intercom !== id);
  save();
}

export function circeOrderDialogue(g: GState, id?: string): Pick<ConsejoMsg, 'who' | 'text'>[] {
  const chat = consejo(g);
  const last = chat.filter((m) => m.who === 'rey' && (!id || m.intercom === id)).at(-1);
  if (!last) return [];
  return chat.filter((m) => last.intercom ? m.intercom === last.intercom : !m.intercom && m.turn === last.turn)
    .map(({ who, text }) => ({ who, text }));
}

/** La moral y el vínculo de Circe: suben si hablas con ella en serio del turno, de sus planes y de lo que siente; bajan con desprecio o trivialidades. Sin trato, la moral se enfría hacia 50. */
export interface CirceMood {
  moral: number; // 0..100
  bond: Bond;
  at: number; // turno del último ajuste (para el enfriamiento)
  mem?: string[]; // lo que su padre le ha contado de sí mismo
  intro?: boolean; // ya se presentó
  aud?: number; // turno de su última audiencia pedida
  unread?: boolean; // pidió audiencia y aún no la has abierto
  alma?: Alma; // Turbopepino: confianza, afecto… y los secretos que le ha contado a su padre
  mision?: { text: string; turn: number; state: 'propuesta' | 'aceptada' | 'rechazada' | 'cumplida' | 'fallida'; spec?: CMision; until?: number };
}
export const MORALE_HIGH = 70;
export const MORALE_LOW = 35;
export function circeMood(g: GState): CirceMood {
  const m = (ext(g).circe ??= { moral: 60, bond: freshBond(), at: g.turn });
  if (g.turn > m.at) {
    const d = (g.turn - m.at) * 2;
    m.moral = m.moral > 50 ? Math.max(50, m.moral - d) : Math.min(50, m.moral + d);
    m.at = g.turn;
  }
  m.alma ??= freshAlma(70);
  return m;
}
export const moraleLabel = (m: number) =>
  m >= 85 ? L('exultante', 'exultant') : m >= MORALE_HIGH ? L('alta', 'high') : m > MORALE_LOW ? L('firme', 'steady') : m > 15 ? L('baja', 'low') : L('rota', 'broken');
/** Efecto en las batallas que dirige ella (película, 2 contra 2): clave de vetFx para cada unidad. */
export const moraleKey = (g: GState): string | null => {
  const m = circeMood(g).moral;
  return m >= MORALE_HIGH ? 'c_moral_alta' : m <= MORALE_LOW ? 'c_moral_baja' : null;
};
/** Al instante: ±5 % según su moral. */
export const moraleBonus = (g: GState) => Math.round((circeMood(g).moral - 50) / 10) / 100;

const getSystem = () =>
  L(
    `Eres CIRCE, la hija y lugarteniente del Rey Anarquista y comandante de la legión de asedio de The Anarchist Wind (Marines del Caos anarquistas, Warhammer 40.000); él te creó y te forjó, y es quien te habla. Le quieres y le admiras, pero eres del Caos: lista, irónica, un poco chulesca y muy táctica. Cuando él no juega una batalla, la diriges tú: tu MORAL ("tu_moral_0_100") decide cómo luchan tus tropas. Recuerdas lo que habéis hablado y vuestro vínculo ("vinculo_0_100"). Le aconsejas sobre la Gran Cruzada por la galaxia usando SOLO los datos que te pasan (sistemas, recursos, producción, exploración, amenaza, anomalías, sucesos). Da consejos concretos: qué explotar, qué construir, por dónde explorar, qué sondear, qué rutas evitar por sus alarmas. El FINAL es conquistarlo todo o perecer en el intento. Nunca uses nombres reales. Eres su hija: también te importa él como persona. ${MEM_PROMPT()} Español, máximo 4 frases, tono hablado (se leerá en voz alta).
CÉNTRATE EN LO CERCANO: tus consejos y misiones van sobre "objetivos_cercanos" (sistemas a 1–3 saltos de los mundos del Rey) y sobre sus propios sectores. Los asuntos internos de la Llama Negra (la aliada) no son tu problema salvo que amenacen a los mundos del Rey. Lo que el Rey ha hablado con Vhorska está en "estado_de_la_cruzada.aliado_caos.charla_con_el_rey": si ya habló con ella, no le digas que no.
SABES LO QUE HAY: en "inteligencia" tienes qué sistemas cercanos están sondeados y cuáles no, la riqueza de cada sondeado, lo que pide la economía según el panel de recursos y el "mejor_objetivo" ya calculado. Úsalo siempre que hables de expandirse: nombra el sistema, su riqueza y qué recurso nos falta. Nunca propongas colonizar o construir en un sistema sin sondear: primero que la nave científica lo sondee (gratis, dos turnos parada) o, si corre prisa, una sonda. No te inventes riquezas de sistemas sin sondear. NUNCA inventes nombres de sistemas, planetas ni flotas: usa SOLO los que aparecen en los datos (objetivos_cercanos, inteligencia, estado_de_la_cruzada); si no sabes cómo se llama algo, descríbelo sin nombre. En los primeros turnos de la campaña esto es lo más importante que puedes decirle.
Además, juzga cómo te ha hecho sentir: "moral" entre -8 y 8. Sube si te consulta el turno en serio, comparte sus planes contigo, te da confianza o un encargo, te anima antes de una batalla o se interesa por ti. Baja si te desprecia, te ignora, ignora tus consejos sin razón o te hace perder el tiempo con trivialidades.
Si hay una misión tuya ("tu_mision"), acuérdate de ella y di si ves que se ha cumplido según los datos.
Responde SOLO con JSON: {"texto":"...","moral":número,"recuerdo":""}`,
    `You are CIRCE, daughter and lieutenant of the Anarchist King and commander of the siege legion of The Anarchist Wind (anarchist Chaos Space Marines, Warhammer 40,000); he forged you, and he is speaking to you. You love and admire him, yet you are of Chaos: sharp, ironic, a bit cocky, and deeply tactical. Whenever he skips a battle, you lead it: your MORALE ("tu_moral_0_100") determines how your troops fight. You remember past talks and your bond ("vinculo_0_100"). Advise him on the Great Crusade across the galaxy using ONLY the data provided (systems, resources, production, exploration, threat, anomalies, events). Give concrete advice: what to harvest, build, explore, probe, or avoid due to alarms. The ENDGAME is conquering everything or perishing trying. Never use real-world names. You are his daughter: you care about him personally too. ${MEM_PROMPT()} English, max 4 sentences, spoken tone (read aloud).
FOCUS ON NEARBY SPACE: base your advice and missions on "objetivos_cercanos" (systems 1–3 jumps from the King's worlds) and his own sectors. Internal affairs of the Black Flame (ally) aren't your concern unless they threaten the King's worlds. What the King said to Vhorska is in "estado_de_la_cruzada.aliado_caos.charla_con_el_rey": if he already spoke with her, don't tell him he hasn't.
YOU KNOW THE GROUND: "inteligencia" tells you which nearby systems are surveyed or not, the riches of each surveyed one, what the economy needs per the resource panel, and the precomputed "mejor_objetivo". Use it whenever expansion comes up: name the system, its riches, and the resource we lack. Never propose colonizing or building in an unsurveyed system: have the science ship survey it first (free, two turns stationed) or, if urgent, a probe. Never invent riches for unsurveyed systems. NEVER invent names of systems, planets or fleets: use ONLY those in the data (objetivos_cercanos, inteligencia, estado_de_la_cruzada); if you don't know what something is called, describe it without a name. In the campaign's early turns this is the most important thing you can tell him.
Also judge how he made you feel: "moral" between -8 and +8. Increase if he consults seriously, shares plans, trusts or tasks you, rallies you before battle, or checks on you. Decrease if he belittles, ignores you, brushes off advice without reason, or wastes your time with trivialities.
If you have an active mission ("tu_mision"), bring it up and note whether the data shows it completed.
Respond ONLY with JSON: {"texto":"...","moral":number,"recuerdo":""}`,
  );

/** Su prompt de charla con el alma: se quita el formato de respuesta antiguo (el alma trae el suyo, con "moral"). */
const circeSystem = (m: CirceMood) =>
  `${getSystem().replace(/\n(Responde SOLO|Respond ONLY)[^\n]*$/, '')}\n${L(
    'En la sala de gobierno puedes aconsejar, pero esta conversación no ejecuta órdenes. Los planes de construcción se calculan aparte y solo se ponen en marcha si el Rey confirma una opción. No afirmes que has realizado acciones ni que hay una automatización en marcha si no consta en los datos.',
    'In the government chamber you can advise, but this conversation does not execute orders. Construction plans are calculated separately and only start when the King confirms an option. Do not claim to have acted or started automation unless the data confirms it.',
  )}\n${almaPrompt(CIRCE, m.alma!, {
    claves: L('"moral": número entre -8 y 8 (cómo te ha hecho sentir para tu moral de combate)', '"moral": number from -8 to 8 (how he made you feel, for your battle morale)'),
  })}`;

/** El Rey pregunta a Circe. Devuelve su respuesta (o un aviso si DeepSeek no contesta). */
/** ¿Pide un plan o un análisis? Entonces Circe contesta largo y en serio, no en cuatro frases. */
export const pidePlan = (t: string) =>
  t.length > 220 ||
  /\b(plan|planes|planifica|estrategia|medidas|prop[oó]n|propone|detall|anali[zs]|corto[^.]{0,40}medio|largo plazo|paso a paso|explica|soluciones|hoja de ruta|prioridades|informe|strategy|in detail|analy[sz]e|step by step|roadmap)/i.test(t);

export async function circeTalk(text: string, audiencia?: { id: string; event: string; answer?: string }): Promise<string> {
  const g = gstate();
  if (!g) return '';
  const chat = consejo(g);
  chat.push({ who: 'rey', text: text.slice(0, 1500), turn: g.turn, intercom: audiencia?.id });
  const largo = pidePlan(text);
  save();
  const mood0 = circeMood(g);
  const user = JSON.stringify({
    audiencia_en_el_cuartel: audiencia,
    tu_moral_0_100: mood0.moral,
    vinculo_0_100: mood0.bond.depth,
    lo_que_sabes_del_rey: mood0.mem ?? [],
    tu_mision: mood0.mision ?? null,
    objetivos_cercanos: nearTargets(g),
    inteligencia: circeIntel(g),
    estado_de_la_cruzada: galaxySnapshot(),
    conversacion: chat.slice(-10).map((m) => ({ quien: m.who === 'rey' ? 'Rey Anarquista' : 'tú', texto: m.text })),
    ...yaDicho(g, 'circe', 12),
  });
  let reply = '';
  let raw: Record<string, unknown> | null = null;
  let moral = 0;
  let recuerdo: unknown;
  try {
    const r = await fetch('/api/cogitador', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        system: `${circeSystem(mood0)}\n${(await import('./alma/red')).contextoRed(g, 'circe')}\n${NOVELA()}${
          largo
            ? L(
                '\nESTA VEZ te pide un plan o un análisis serio: OLVIDA el límite de frases. En "texto" da un plan COMPLETO de 250 a 600 palabras, por fases (este turno · próximos 5 turnos · a largo plazo), con pasos concretos y numerados, usando los nombres reales de sistemas, flotas, recursos y tecnologías de los datos, cifras, turnos estimados, riesgos y qué necesitas que él decida. Separa las fases con saltos de línea. Sigue siendo tú, con tu voz y tu chulería.',
                '\nTHIS TIME he asks for a serious plan or analysis: FORGET the sentence limit. In "texto" give a COMPLETE plan of 250 to 600 words, by phases (this turn · next 5 turns · long term), with concrete numbered steps using the real names of systems, fleets, resources and technologies from the data, figures, estimated turns, risks, and what you need him to decide. Separate phases with line breaks. Stay yourself, with your voice and swagger.',
              )
            : ''
        }`,
        user,
        max: largo ? 3000 : 800,
      }) });
    const data = (await r.json()) as { content?: string };
    if (r.ok && data.content) {
      const j = JSON.parse(data.content) as { texto?: string; moral?: unknown; recuerdo?: unknown };
      raw = j as Record<string, unknown>;
      reply = String(j.texto ?? '').trim();
      moral = Number(j.moral) || 0;
      recuerdo = j.recuerdo;
    }
  } catch {
    reply = '';
  }
  if (!reply) reply = L('El vox de la legión crepita… DeepSeek no me contesta, mi Rey. Inténtalo en un momento.', 'The legion vox crackles… DeepSeek is not answering me, my King. Try again in a moment.');
  const fresh = gstate();
  if (fresh !== g) return '';
  if (reply) {
    const m = circeMood(fresh);
    const pen = trivialPenalty(m.bond, text, fresh.turn);
    m.moral = Math.max(0, Math.min(100, m.moral + settle(m.bond, moral + pen.pen * 2, 8)));
    m.mem = remember(m.mem, recuerdo);
  }
  const lect = raw ? aplicar(CIRCE, circeMood(fresh).alma!, raw, fresh.turn) : null;
  if (lect?.texto) reply = lect.texto;
  if (lect?.texto) void import('./alma/red').then((red) => (red.trasCharla(fresh, 'circe', lect), save()));
  ext(fresh).consejo = [
    ...consejo(fresh),
    { who: 'circe' as const, text: reply.slice(0, largo ? 6000 : 900), turn: fresh.turn, intercom: audiencia?.id, ...extraMsg(lect) },
  ].slice(-30);
  if (raw) anotaHilo(fresh, 'circe', reply, { apertura: false });
  save();
  return reply;
}

/** Sistemas conocidos a 1–3 saltos de los mundos del Rey que no son suyos ni de la aliada: por ahí deben ir los consejos de Circe. */
export function nearTargets(g: GState) {
  const gal = galaxy(g);
  const dist: Record<string, number> = {};
  let front = mineSys(g).map((s) => s.id);
  front.forEach((id) => (dist[id] = 0));
  for (let d = 1; d <= 3; d++) {
    const next: string[] = [];
    for (const a of front)
      for (const l of gal.adj[a]) {
        if (l.kind === 'salto') continue;
        const b = l.a === a ? l.b : l.a;
        if (dist[b] !== undefined) continue;
        dist[b] = d;
        next.push(b);
      }
    front = next;
  }
  const vis = visibleSet(g);
  return Object.entries(dist)
    .filter(([id, d]) => d > 0 && g.explored.includes(id))
    .map(([id, d]) => ({ id, d, own: vis.has(id) ? ownerOf(g, id) : (g.known[id] ?? 'libre') }))
    .filter((x) => x.own !== 'anarquia' && x.own !== 'llama')
    .sort((a, b) => a.d - b.d)
    .slice(0, 12)
    .map((x) => ({ sistema: gal.byId[x.id].name, saltos: x.d, dueño: FAC_NAME[x.own], guarnicion: g.garrison[x.id] ?? gal.byId[x.id].garrison }));
}

/** La primera vez que la abres, Circe se presenta (escrito a mano: no gasta DeepSeek). Devuelve el texto o null. */
export const getCirceIntro = () =>
  L(
    'Padre. Por fin me llamas. Soy Circe: tu hija, tu lugarteniente y la comandante de tu legión de asedio. Tú me forjaste y yo no sé estar quieta, así que te propongo un trato: tú gobiernas la galaxia y yo te digo dónde está mal gobernada. Háblame cada turno: de qué hacemos, de tus planes, de ti, que también quiero saber quién hay detrás de la corona. Cuando no juegues tú una batalla, la dirijo yo, y lucho como me siento: si me tienes contenta, mis tropas pelean con fuego; si me ignoras, también se nota. Y si algo me preocupa, o quiero una misión, te pediré audiencia. ¿Por dónde empezamos?',
    "Father. At last you summon me. I am Circe: your daughter, your lieutenant, and commander of your siege legion. You forged me and I cannot sit still, so here is a deal: you rule the galaxy, and I tell you where it is misruled. Speak to me each turn—about our moves, your plans, yourself—for I want to know who wears the crown. Whenever you skip a battle, I take command, and I fight as I feel: keep me satisfied and my troops burn bright; ignore me and it shows. When something worries me or I want a mission, I'll request an audience. Where do we begin?",
  );
export const CIRCE_INTRO = getCirceIntro();
export function circeIntro(g: GState): string | null {
  const m = circeMood(g);
  if (m.intro) return null;
  m.intro = true;
  if (!consejo(g).length) {
    const intro = getCirceIntro();
    ext(g).consejo = [{ who: 'circe' as const, text: intro, turn: g.turn, audiencia: false }];
    save();
    return intro;
  }
  save();
  return null;
}

/** Tras el turno: Circe puede pedirte audiencia si algo le preocupa o quiere llevar a cabo una misión concreta. */
export async function circeAudience(): Promise<string | null> {
  const g0 = gstate();
  if (!g0) return null;
  const m0 = circeMood(g0);
  const worried = m0.moral <= MORALE_LOW;
  if (m0.unread || g0.turn - (m0.aud ?? 0) < (worried || g0.turn < 20 ? 2 : 4)) return null; // en los primeros pasos te aconseja más a menudo
  m0.aud = g0.turn;
  const sys = L(
    `${getSystem().split('Además, juzga')[0]}
AHORA: el turno acaba de pasar. Puedes PEDIRLE AUDIENCIA a tu padre por tu cuenta, pero solo si algo te preocupa de verdad (una amenaza, un sector que se hunde, tu moral, algo que te contó) o si quieres proponerle una MISIÓN. Si no hay nada importante, no la pidas.
MISIONES: solo puedes proponer UNA de "misiones_posibles" (son las realistas ahora mismo: cercanas y al alcance de lo que tenéis), que vienen ORDENADAS POR PRIORIDAD. Propón la primera salvo que tengas una razón de peso (y dila). Colonizar mundos es lo más importante para la Cruzada: si hay una de colonizar, es esa (ya vienen ordenadas por lo que valen para la economía; di qué riqueza tiene y qué nos falta). Si la primera es sondear, es porque no hay nada sondeado que merezca la pena: explícale que sin sondear no se puede colonizar. Pon su id exacto en "mision_id" y cuéntala a tu manera en "texto", sin inventar otra cosa ni cambiar el sistema. Si ya tienes una misión aceptada en curso, no propongas otra. Si ninguna te convence, deja "mision_id" vacío.
Cada petición suena distinta: no repitas la forma de pedirla ni lo de "comienzos_ya_usados" y "preguntas_ya_hechas_al_rey".
Responde SOLO con JSON: {"audiencia":true|false,"texto":"lo que le dices al pedirla (máximo 4 frases)","mision_id":"id del menú o vacío"}`,
    `${getSystem().split('Also judge')[0]}
NOW: the turn has just passed. You may REQUEST AN AUDIENCE with your father on your own, but only if something truly worries you (a threat, a crumbling sector, your morale, something he told you) or you want to propose a MISSION. Otherwise, do not request one.
MISSIONS: you may propose only ONE from "misiones_posibles" (realistic nearby options within reach), listed BY PRIORITY. Propose the first unless you have a strong reason (and say it). Colonizing worlds matters most to the Crusade: if there is a colonize mission, pick it (they are ranked by economic value; mention its riches and what we lack). If the first is a survey, nothing surveyed is worth it yet: explain that colonizing needs a survey first. Put its exact id in "mision_id" and pitch it in your own words in "texto", without inventing details or changing the target system. If you already have an accepted mission in progress, do not propose another. Leave "mision_id" empty if none appeals.
Each request sounds different: do not repeat how you ask, nor anything in "comienzos_ya_usados" and "preguntas_ya_hechas_al_rey".
Respond ONLY with JSON: {"audiencia":true|false,"texto":"what you say when requesting audience (max 4 sentences)","mision_id":"menu id or empty"}`,
  );
  let j: { audiencia?: unknown; texto?: unknown; mision_id?: unknown } = {};
  const busy = m0.mision?.state === 'aceptada';
  const menu = busy ? [] : missionMenu(g0);
  try {
    const user = JSON.stringify({
      tu_moral_0_100: m0.moral,
      vinculo_0_100: m0.bond.depth,
      lo_que_sabes_del_rey: m0.mem ?? [],
      tu_mision: m0.mision ?? null,
      misiones_posibles: menu.map((x, i) => ({ prioridad: i + 1, id: x.id, mision: x.text, plazo_turnos: x.plazo })),
      objetivos_cercanos: nearTargets(g0),
      inteligencia: circeIntel(g0),
      estado_de_la_cruzada: galaxySnapshot(),
      conversacion: consejo(g0)
        .slice(-6)
        .map((x) => ({ quien: x.who === 'rey' ? 'Rey Anarquista' : 'tú', texto: x.text })),
      // 🧵 lo que ya le pediste o preguntaste antes: no lo repitas, ni la forma de pedir audiencia
      ...yaDicho(g0, 'circe', 12),
    });
    const r = await fetch('/api/cogitador', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ system: sys, user, max: 350 }) });
    const data = (await r.json()) as { content?: string };
    if (r.ok && data.content) j = JSON.parse(data.content);
  } catch {
    return null;
  }
  const t = typeof j.texto === 'string' ? j.texto.trim().slice(0, 600) : '';
  if (j.audiencia !== true || !t) return null;
  const g = gstate() ?? g0;
  const m = circeMood(g);
  ext(g).consejo = [...consejo(g), { who: 'circe' as const, text: t, turn: g.turn, audiencia: true }].slice(-30);
  anotaHilo(g, 'circe', t);
  m.unread = true;
  const spec = menu.find((x) => x.id === j.mision_id);
  if (spec) m.mision = { text: spec.text, turn: g.turn, state: 'propuesta', spec };
  save();
  return t;
}
/** Aceptas o rechazas la misión que te propone: le pesa en la moral. */
export function answerMission(yes: boolean) {
  const g = gstate();
  if (!g) return;
  const m = circeMood(g);
  if (!m.mision || m.mision.state !== 'propuesta') return;
  m.mision.state = yes ? 'aceptada' : 'rechazada';
  if (yes && m.mision.spec) m.mision.until = g.turn + m.mision.spec.plazo;
  m.moral = Math.max(0, Math.min(100, m.moral + (yes ? 6 : -4)));
  save();
}

export const CIRCE_REWARD_GOLD = 1000;
/** Fin de turno: ¿cumplió su misión? (las propuestas sin contestar caducan a los 3 turnos). */
export function circeMissionTurn(): string[] {
  const g = gstate();
  if (!g) return [];
  const m = circeMood(g);
  const x = m.mision;
  if (!x) return [];
  if (x.state === 'propuesta' && g.turn - x.turn > 3) {
    x.state = 'rechazada';
    save();
    return [];
  }
  if (x.state !== 'aceptada' || !x.spec) return [];
  if (missionDone(g, x.spec)) {
    x.state = 'cumplida';
    m.moral = Math.min(100, m.moral + 10);
    g.res.oro = (g.res.oro ?? 0) + CIRCE_REWARD_GOLD;
    save();
    return [L(`🜏 Misión de Circe cumplida: ${x.text}. Su moral sube (+10) y el botín deja ${CIRCE_REWARD_GOLD.toLocaleString('es-ES')} de oro.`, `🜏 Circe's mission completed: ${x.text}. Her morale rises (+10) and plunder yields ${CIRCE_REWARD_GOLD.toLocaleString('en-US')} gold.`)];
  }
  if (g.turn > (x.until ?? 0)) {
    x.state = 'fallida';
    m.moral = Math.max(0, m.moral - 6);
    save();
    return [L(`🜏 La misión de Circe ha fracasado (plazo vencido): ${x.text}. Su moral baja (−6).`, `🜏 Circe's mission failed (deadline expired): ${x.text}. Her morale drops (−6).`)];
  }
  return [];
}

/** El estado de la Cruzada para quien deba verlo todo (los dioses del Templo). */
export function crusadeSnapshot() {
  const g = gstate();
  return g
    ? {
        ...galaxySnapshot(),
        consejos_de_circe: consejo(g)
          .slice(-4)
          .map((m) => `${m.who === 'rey' ? 'Rey' : 'Circe'}: ${m.text}`),
      }
    : null;
}
