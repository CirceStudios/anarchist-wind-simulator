// 🎭 El reparto de voces de una narración: separa lo que cuenta el narrador de lo que dicen los personajes (diálogos con
// raya —así—, entre «comillas» o “así”) y adivina quién habla por lo que la narración acaba de nombrar. Cada personaje con
// voz propia suena con la suya; la gente del pueblo, con voces de hombre o de mujer que se reparten por escena.
// Puro (sin audio): lo usa speakScene en voice.ts.
import type { VoiceRole } from './voice';

export interface Trozo {
  texto: string;
  voz: VoiceRole;
}

/** Personajes con voz propia: cómo se les nombra en la narración. */
const NOMBRADOS: [RegExp, VoiceRole | 'narrador'][] = [
  [/\bCirce\b/gi, 'circe'],
  [/\bDama\b/g, 'becquer'],
  [/\bYsolda\b/gi, 'ysolda'],
  [/\bCogitador[a]?\b|\bcomisaria\b/gi, 'cogitador'],
  [/\bVhorska\b|Señora de la Pira/gi, 'vhorska'],
  [/\bMorvax\b|Dios Pirata/gi, 'morvax'],
  [/\bBombast\b|Lord Gobernador/gi, 'bombast'],
  [/\bBrandt\b/gi, 'brandt'],
  [/\bAustral\b/gi, 'austral'],
  [/\bGrakkuz\b/gi, 'grakkuz'],
  [/\bKhorne\b/g, 'khorne'],
  [/\bTzeentch\b/g, 'tzeentch'],
  [/\bNurgle\b/g, 'nurgle'],
  [/\bSlaanesh\b/g, 'slaanesh'],
  [/\bcapit[aá]n\b|\bcaptain\b/gi, 'capitan'],
  // las palabras del Rey no se inventan con otra voz: si se le cita, lo lee el narrador
  [/\b(el|al|del) Rey\b|\bthe King\b/g, 'narrador'],
];
const W = '[\\wáéíóúüñÁÉÍÓÚÑ]+';
const RESTO = `(?:\\s+(?:de|del|de la|de los|de las|of|of the|from)\\s+${W}(?:\\s+${W})?)?`;
const MUJER = new RegExp(
  `\\b(?:una|la|esa|otra|a|the)\\s+(?:vieja|anciana|mujer|delegada|obrera|madre|muchacha|chica|niña|herrera|minera|tejedora|comunera|sindicalista|contrabandista|woman|old woman|girl|mother)${RESTO}`,
  'gi',
);
const HOMBRE = new RegExp(
  `\\b(?:un|el|ese|otro|a|the)\\s+(?:hombre|viejo|anciano|delegado|obrero|contrabandista|minero|herrero|estibador|capataz|chico|muchacho|niño|soldado|veterano|sindicalista|comunero|tipo|forjador|man|old man|boy|delegate|worker|smuggler)${RESTO}`,
  'gi',
);

interface Mencion {
  at: number;
  voz: VoiceRole | 'narrador';
  clave?: string; // gente del pueblo: quién es (para darle siempre la misma voz en la escena)
  genero?: 'h' | 'm';
}
function menciones(t: string): Mencion[] {
  const out: Mencion[] = [];
  for (const [re, voz] of NOMBRADOS) for (const m of t.matchAll(re)) out.push({ at: (m.index ?? 0) + m[0].length, voz });
  for (const m of t.matchAll(MUJER)) out.push({ at: (m.index ?? 0) + m[0].length - 0.5, voz: 'mujer', clave: m[0].toLowerCase().replace(/^\S+\s+/, ''), genero: 'm' });
  for (const m of t.matchAll(HOMBRE)) out.push({ at: (m.index ?? 0) + m[0].length - 0.5, voz: 'hombre', clave: m[0].toLowerCase().replace(/^\S+\s+/, ''), genero: 'h' });
  return out.sort((a, b) => a.at - b.at);
}

const HABLA = /(?:dice|dijo|vocea|grita|gritó|murmura|susurra|pregunta|responde|replica|añade|suelta|ruge|clama|escupe|sentencia|concluye|insiste|interrumpe|exclama|says|said|shouts|asks|replies|whispers|mutters|adds|growls)[\s,:]*$/i;
/** Comillas dentro de la narración: lo que va entre «» o “” es diálogo. */
function comillas(t: string): { d: boolean; t: string }[] {
  const out: { d: boolean; t: string }[] = [];
  const re = /«([^»]*)»|“([^”]*)”/g;
  let last = 0;
  for (const m of t.matchAll(re)) {
    if ((m.index ?? 0) > last) out.push({ d: false, t: t.slice(last, m.index) });
    out.push({ d: true, t: m[1] ?? m[2] ?? '' });
    last = (m.index ?? 0) + m[0].length;
  }
  if (last < t.length) out.push({ d: false, t: t.slice(last) });
  return out;
}
/** Corta el texto en narración y diálogos (sin perder nada). Con raya: «—Habla —acotación—. Sigue hablando—» o
 *  «—Habla —murmura—. Narración nueva». Tras una acotación, lo que viene es narración si nombra a alguien o acaba en un
 *  verbo de habla (presenta a otro que va a hablar); si no, es el mismo personaje que sigue. */
function cortar(raw: string): { d: boolean; t: string }[] {
  const out: { d: boolean; t: string }[] = [];
  raw.split('\n').forEach((para, n) => {
    if (n) out.push({ d: false, t: '\n' });
    const piezas = para.split(/[—―]/);
    let prev: 'n' | 'd' | 'tag' = 'n';
    piezas.forEach((pz, i) => {
      let kind: 'n' | 'd' | 'tag';
      if (i === 0) kind = 'n';
      else if (prev === 'd') kind = 'tag';
      // tras una acotación: narración si presenta a otro que va a hablar (acaba en verbo de habla, o nombra a alguien y
      // después viene otro diálogo en el párrafo); si no, el mismo personaje sigue hablando
      else if (prev === 'tag') kind = HABLA.test(pz.trim()) || (menciones(pz).length && i < piezas.length - 1) ? 'n' : 'd';
      else kind = 'd';
      prev = kind;
      if (kind === 'd') out.push({ d: true, t: pz });
      else out.push(...comillas(pz));
    });
  });
  return out;
}

const letras = (t: string) => (t.match(/[\p{L}\p{N}]/gu) ?? []).length;

/** Reparte una narración en trozos con su voz. `narrador` lee todo lo que no es diálogo (y lo que no sabe de quién es). */
export function reparto(raw: string, narrador: VoiceRole): Trozo[] {
  const partes = cortar(raw);
  const pueblo = new Map<string, VoiceRole>();
  let h = 0;
  let m = 0;
  const vozDe = (x: Mencion): VoiceRole => {
    if (x.voz === 'narrador') return narrador;
    if (!x.clave) return x.voz;
    let v = pueblo.get(x.clave);
    if (!v) {
      v = x.genero === 'm' ? (m++ % 2 ? 'mujer2' : 'mujer') : h++ % 2 ? 'hombre2' : 'hombre';
      pueblo.set(x.clave, v);
    }
    return v;
  };
  let ultima: VoiceRole | null = null; // quien habló en el último diálogo (para réplicas seguidas)
  const out: Trozo[] = [];
  partes.forEach((p, i) => {
    if (!p.d || letras(p.t) < 2) return void out.push({ texto: p.t, voz: narrador });
    // ¿quién habla? lo último nombrado antes, o lo que nombra la acotación de justo después («—… —dice Ysolda—»)
    const antes = partes
      .slice(0, i)
      .filter((x) => !x.d)
      .map((x) => x.t)
      .join(' ')
      .slice(-260);
    const despues = partes[i + 1] && !partes[i + 1].d ? partes[i + 1].t.slice(0, 90) : '';
    // la acotación de justo después solo cuenta si de verdad es acotación («—… —dice Ysolda—»): empieza en minúscula
    const tras = /^\s*[a-záéíóúñ,]/.test(despues) ? menciones(despues).find((x) => x.at < 60) : undefined;
    const previa = menciones(antes).pop();
    // réplica tras una acotación sin nombre («—… —dice—. Sigue…»): el mismo que hablaba
    const tag = i > 0 && !partes[i - 1].d && /^\s*[a-záéíóúñ,]/.test(partes[i - 1].t) && !menciones(partes[i - 1].t).length && i > 1 && partes[i - 2].d;
    const quien = tras ?? (tag && ultima ? undefined : previa);
    const voz = quien ? vozDe(quien) : (ultima ?? narrador);
    ultima = voz;
    out.push({ texto: p.t, voz });
  });
  // une los trozos seguidos de la misma voz
  const unidos: Trozo[] = [];
  for (const t of out) {
    const prev = unidos[unidos.length - 1];
    if (prev && prev.voz === t.voz) prev.texto += t.voz === narrador ? t.texto : ` ${t.texto}`;
    else unidos.push({ ...t });
  }
  return unidos.map((t) => ({ ...t, texto: t.texto.replace(/\s+/g, ' ').trim() })).filter((t) => letras(t.texto) >= 2);
}
