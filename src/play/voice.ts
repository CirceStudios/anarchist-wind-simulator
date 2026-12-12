// Voces (ElevenLabs o Amazon Polly a través de /api/voz): cola ordenada, una frase tras otra, con caché en memoria.
// Se activa/desactiva con el botón 🔊 (localStorage 'aw-voz'); si el servidor no tiene credenciales, calla.
import { useEffect, useState } from 'react';
import { getLang, L } from '../i18n';
import { setVoicing } from './sfx';
import { reparto } from './reparto';

export type VoiceRole = 'cogitador' | 'circe' | 'khorne' | 'tzeentch' | 'nurgle' | 'slaanesh' | 'brandt' | 'bombast' | 'austral' | 'grakkuz' | 'vhorska' | 'morvax' | 'capitan' | 'becquer' | 'ysolda' | 'hombre' | 'hombre2' | 'mujer' | 'mujer2';

const KEY = 'aw-voz';
let enabled = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) !== '0' : false;
let available: Promise<boolean> | null = null;
const listeners = new Set<() => void>();

export function voiceAvailable(): Promise<boolean> {
  if (!available)
    available = fetch('/api/voz')
      .then((r) => r.json())
      .then((d: { ok?: boolean }) => !!d.ok)
      .catch(() => false);
  return available;
}

export const voiceEnabled = () => enabled;

export function setVoiceEnabled(on: boolean) {
  enabled = on;
  try {
    localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    /* sin almacenamiento */
  }
  if (!on) hush();
  listeners.forEach((f) => f());
}

/** Estado del botón: [disponible en el servidor, activado]. */
export function useVoice(): [boolean, boolean] {
  const [, bump] = useState(0);
  const [ok, setOk] = useState(false);
  useEffect(() => {
    let live = true;
    voiceAvailable().then((v) => live && setOk(v));
    const f = () => bump((n) => n + 1);
    listeners.add(f);
    return () => {
      live = false;
      listeners.delete(f);
    };
  }, []);
  return [ok, enabled];
}

/** Quita lo que no se lee bien en voz alta: emojis, markdown, glitches, identificadores. */
export function speakable(text: string): string {
  return text
    .replace(/‹[^›]*›/g, ' ')
    .replace(/[▓░▒█]+/g, ' ')
    .replace(/\*\*|__|`|#+\s/g, '')
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '')
    .replace(/[«»"]/g, '')
    .replace(/^\s*[•·-]\s*/gm, '')
    .replace(/(\d+)"/g, L('$1 pulgadas', '$1 inches'))
    .replace(/\s+/g, ' ')
    .trim();
}

const cache = new Map<string, Promise<string | null>>(); // texto → URL del MP3
function fetchAudio(text: string, role: VoiceRole, viva?: Viva): Promise<string | null> {
  const lang = getLang();
  const k = `${lang}|${role}|${viva?.tono ?? ''}|${viva?.marcas ?? ''}|${text}`;
  let p = cache.get(k);
  if (!p) {
    p = fetch('/api/voz', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, role, lang, ...(viva?.tono ? { tono: viva.tono } : {}), ...(viva?.marcas ? { marcas: viva.marcas } : {}) }) })
      .then((r) => (r.ok ? r.blob() : null))
      .then((b) => (b ? URL.createObjectURL(b) : null))
      .catch(() => null);
    cache.set(k, p);
    void p.then((u) => {
      if (!u && cache.get(k) === p) cache.delete(k); // un fallo temporal no se recuerda: «Escuchar» vuelve a pedirlo
    });
    if (cache.size > 80) {
      const first = cache.keys().next().value as string;
      cache.get(first)?.then((u) => u && URL.revokeObjectURL(u));
      cache.delete(first);
    }
  }
  return p;
}

/** Pide ya el audio de una frase que sonará pronto (sin reproducirla): así no hay espera al llegar. */
export function prefetch(raw: string, role: VoiceRole, viva?: Viva) {
  if (!enabled) return;
  const text = speakable(raw);
  if (text.length >= 2) void fetchAudio(text, role, viva);
}

/** Resultado de una lectura concreta: la esperan solo quienes la pidieron, no el reproductor global. */
export interface Reading {
  state: 'playing' | 'done' | 'interrupted' | 'failed';
  left: number;
  failed: boolean;
}
const readings = new Set<Reading>();
function settle(h: Reading | undefined, ok: boolean) {
  if (!h || h.state !== 'playing') return;
  if (!ok) h.failed = true;
  if (--h.left <= 0) (h.state = h.failed ? 'failed' : 'done'), readings.delete(h);
}

const queue: { text: string; role: VoiceRole; audio: Promise<string | null>; rate?: number; h?: Reading }[] = [];
let current: HTMLAudioElement | null = null;
let playing = false;
let gen = 0; // cambia al callar: las reproducciones viejas ya no siguen la cola
let stop: (() => void) | null = null;

async function pump() {
  if (playing) return;
  const item = queue.shift();
  if (!item) return;
  playing = true;
  const my = gen;
  const url = await item.audio; // (la siguiente ya se está pidiendo: se piden al encolar)
  if (my !== gen) return;
  const played = !!url && enabled;
  if (url && enabled) {
    await new Promise<void>((done) => {
      stop = done;
      const a = new Audio(url);
      current = a;
      a.volume = 0.95;
      // más deprisa al reproducir (sin cambiar el tono): ElevenLabs no pasa de 1,2
      if (item.rate && item.rate !== 1) (a.preservesPitch = true), (a.playbackRate = item.rate);
      setVoicing(true);
      a.onended = a.onerror = () => done();
      a.play().catch(() => done()); // el navegador puede bloquearlo hasta la primera interacción
    });
  }
  if (my !== gen) return;
  settle(item.h, played);
  current = null;
  stop = null;
  playing = false;
  if (!queue.length) setVoicing(false);
  void pump();
}

/** Turbopepino: cómo lo dice. `tono` ajusta la voz; `marcas` es el texto con [susurra], [ríe]… para ElevenLabs v3. */
export interface Viva {
  tono?: string;
  marcas?: string;
  rate?: number; // velocidad de reproducción en el navegador (1 = normal)
}
/** Habla un mensaje de un personaje con alma (con su tono y sus marcas si las tiene). */
export const speakMsg = (m: { text: string; tono?: string; voz?: string }, role: VoiceRole) =>
  speak(m.text, role, { tono: m.tono, marcas: m.voz ? speakable(m.voz) : undefined });

/** Textos largos (leyendas, narraciones): en trozos que quepan en la voz, cortando por párrafos y frases. */
export function speakLong(raw: string, role: VoiceRole, max = 1300): Reading {
  const out: string[] = [];
  let cur = '';
  for (let part of raw.trim().split(/(?<=[.!?…»])\s+|\n+/)) {
    if (cur && cur.length + 1 + part.length > max) (out.push(cur), (cur = ''));
    while (part.length > max) {
      const end = part.lastIndexOf(' ', max);
      const cut = end > 0 ? end : max;
      out.push(part.slice(0, cut));
      part = part.slice(cut).trimStart();
    }
    cur = cur ? `${cur} ${part}` : part;
  }
  if (cur) out.push(cur);
  const parts = out.slice(0, 10);
  const h: Reading = { state: 'playing', left: parts.length, failed: false };
  if (!enabled || !parts.length) return { ...h, state: 'done', left: 0 };
  readings.add(h);
  parts.forEach((t) => speak(t, role, undefined, h));
  return h;
}

/** 🎭 Una narración con su reparto: el narrador lee lo que se cuenta y cada personaje dice sus diálogos con su propia voz. */
export function speakScene(raw: string, narrador: VoiceRole = 'becquer', max = 1300): Reading {
  const parts: { t: string; voz: VoiceRole }[] = [];
  for (const tr of reparto(raw.replace(/\*\*|\*|_/g, ''), narrador)) {
    // los trozos largos del narrador, por frases (como speakLong)
    let cur = '';
    for (const f of tr.texto.split(/(?<=[.!?…])\s+/)) {
      if (cur && cur.length + 1 + f.length > max) (parts.push({ t: cur, voz: tr.voz }), (cur = ''));
      cur = cur ? `${cur} ${f}` : f;
    }
    if (cur) parts.push({ t: cur, voz: tr.voz });
  }
  const ps = parts.slice(0, 30);
  const h: Reading = { state: 'playing', left: ps.length, failed: false };
  if (!enabled || !ps.length) return { ...h, state: 'done', left: 0 };
  readings.add(h);
  ps.forEach((p) => speak(p.t, p.voz, undefined, h));
  return h;
}

/** Encola una frase. Si hay mucha cola, las más viejas se saltan para no ir por detrás de la partida. */
export function speak(raw: string, role: VoiceRole, viva?: Viva, h?: Reading) {
  if (!enabled) return settle(h, true);
  const text = speakable(raw);
  if (text.length < 2) return settle(h, true);
  pending++; // cuenta ya como «hablando»: nadie escribe en el hueco hasta que la frase entra en la cola
  const my = gen;
  void voiceAvailable().then((ok) => {
    if (my === gen) pending = Math.max(0, pending - 1);
    if (!ok) return settle(h, false);
    if (!enabled || my !== gen) return;
    queue.push({ text, role, audio: fetchAudio(text, role, viva), rate: viva?.rate, h });
    while (queue.length > 32) queue.shift(); // (una escena con reparto encola muchas frases cortas)
    void pump();
  });
}
let pending = 0;

/** Hay una frase sonando, esperando turno o a punto de encolarse. */
export const speaking = () => enabled && (playing || queue.length > 0 || pending > 0);

/** Calla ya (al desactivar o al salir de la partida). */
export function hush() {
  gen++;
  readings.forEach((h) => (h.state = 'interrupted'));
  readings.clear();
  pending = 0;
  queue.length = 0;
  current?.pause();
  current = null;
  stop?.();
  stop = null;
  playing = false;
  setVoicing(false);
}
