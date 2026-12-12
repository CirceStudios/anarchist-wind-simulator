// Sonido de la partida libre: la BSO de fondo (sube en combate), efectos sintetizados y la batería de efectos de
// ElevenLabs (public/sfx: bólteres, espadas sierra, gritos de carga, macrocañones, escudos…; scripts/sfx-elevenlabs.mjs).
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let music: HTMLAudioElement | null = null;
let musicOn = true;
let sfxOn = true;
let intensity = 0.3;

function ac(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function noise(c: AudioContext, seconds: number): AudioBufferSourceNode {
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * seconds), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  return src;
}

function env(c: AudioContext, g: GainNode, t: number, peak: number, attack: number, decay: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

// ───────────── música ─────────────

const TRACKS = {
  anarchy: `${import.meta.env.BASE_URL}music/wind-of-anarchy.mp3`,
  veterans: `${import.meta.env.BASE_URL}music/veterans-of-the-long-war.mp3`,
  chaos: `${import.meta.env.BASE_URL}music/chaos.mp3`,
  entropy: `${import.meta.env.BASE_URL}music/enthropy-will-win.mp3`,
  details: `${import.meta.env.BASE_URL}music/chaotic-details.mp3`,
  ceremony: `${import.meta.env.BASE_URL}music/dark-ceremony.mp3`,
  octopus: `${import.meta.env.BASE_URL}music/octopus-rage.mp3`,
  change: `${import.meta.env.BASE_URL}music/winds-of-anarchic-change.mp3`,
  welcome: `${import.meta.env.BASE_URL}music/welcome-to-the-kingdom.mp3`,
  awaits: `${import.meta.env.BASE_URL}music/the-kingdom-awaits.mp3`,
  victory: `${import.meta.env.BASE_URL}music/victory.mp3`,
};
export type Track = keyof typeof TRACKS;
// En batalla se alternan los temas; en el menú suena el himno de la banda.
const BATTLE_LIST: Track[] = ['veterans', 'chaos', 'anarchy', 'entropy'];
// En la Cruzada suena toda la BSO, empezando por Enthropy Will Win.
const CAMPAIGN_LIST: Track[] = ['entropy', 'details', 'ceremony', 'veterans', 'octopus', 'change', 'chaos', 'anarchy', 'welcome', 'awaits'];
/** Pantallas con lista de reproducción propia en vez de un tema en bucle. */
const SCENE_LISTS: Partial<Record<Track, Track[]>> = { entropy: CAMPAIGN_LIST };
let current: Track | null = null;
let playlist: Track[] | null = null;

let voicing = false; // alguien habla (Polly): la música sigue, pero un poco más baja

function targetVolume() {
  return (0.18 + intensity * 0.32) * (voicing ? 0.55 : 1);
}

/** Mientras suena una voz, la música baja suavemente; al acabar, vuelve. Nunca se para. */
export function setVoicing(on: boolean) {
  if (voicing === on) return;
  voicing = on;
  if (music) music.volume = targetVolume();
}

function play(track: Track) {
  if (music && current === track && !music.paused) return;
  music?.pause();
  current = track;
  music = new Audio(TRACKS[track]);
  music.volume = targetVolume();
  music.loop = !playlist;
  music.onended = () => {
    if (!playlist) return;
    const i = playlist.indexOf(track);
    play(playlist[(i + 1) % playlist.length]);
  };
  if (musicOn) void music.play().catch(() => retryOnGesture());
}

/** Si el navegador bloquea el sonido hasta que el jugador toque algo, se reintenta al primer clic o tecla. */
let retryArmed = false;
function retryOnGesture() {
  if (retryArmed || typeof window === 'undefined') return;
  retryArmed = true;
  const go = () => {
    retryArmed = false;
    window.removeEventListener('pointerdown', go);
    window.removeEventListener('keydown', go);
    if (musicOn && music && music.paused) void music.play().catch(() => retryOnGesture());
  };
  window.addEventListener('pointerdown', go);
  window.addEventListener('keydown', go);
}

/** Música de batalla: lista de reproducción con los temas de la BSO. */
export function startMusic() {
  sceneOwner = null;
  playlist = BATTLE_LIST;
  if (current && BATTLE_LIST.includes(current) && music && !music.paused) {
    music.loop = false;
    return;
  }
  play(BATTLE_LIST[0]);
}

/** Música del menú: Wind of Anarchy en bucle. */
export function menuMusic() {
  // con una pantalla abierta encima del menú (Cruzada, Templo) manda su música, no el himno
  if (scenes.length) return;
  sceneOwner = null;
  playlist = null;
  play('anarchy');
  if (music) music.loop = true;
}

/** Música de una pantalla (Templo: Chaos en bucle · Cruzada: toda la BSO, empezando por Enthropy Will Win). */
const scenes: Track[] = []; // pantallas abiertas una encima de otra (Cruzada → Templo)
let sceneOwner: Track | null = null; // la pantalla cuya música suena ahora

function playScene(track: Track) {
  sceneOwner = track;
  const list = SCENE_LISTS[track];
  if (list) {
    playlist = list;
    // si ya suena un tema de su lista, sigue sonando sin cortarlo
    if (current && list.includes(current) && music && !music.paused) {
      music.loop = false;
      return;
    }
    play(list[0]);
    return;
  }
  playlist = null;
  play(track);
  if (music) music.loop = true;
}

export function sceneMusic(track: Track) {
  if (scenes[scenes.length - 1] !== track) scenes.push(track);
  playScene(track);
}

/** Al cerrar esa pantalla vuelve la de debajo o el himno del menú (salvo que ya haya empezado la batalla). */
export function leaveScene(track: Track) {
  const i = scenes.lastIndexOf(track);
  if (i >= 0) scenes.splice(i, 1);
  if (sceneOwner !== track) return;
  sceneOwner = null;
  const under = scenes[scenes.length - 1];
  if (under) playScene(under);
  else menuMusic();
}

export function stopMusic() {
  music?.pause();
}

/** 0 = calma, 1 = combate. La música sube poco a poco. */
export function setIntensity(v: number) {
  intensity = Math.max(0, Math.min(1, v));
  if (!music) return;
  const from = music.volume;
  const to = targetVolume();
  let k = 0;
  const id = setInterval(() => {
    k++;
    if (music) music.volume = from + ((to - from) * k) / 20;
    if (k >= 20) clearInterval(id);
  }, 60);
}

export function setMusic(on: boolean) {
  musicOn = on;
  if (!on) stopMusic();
  else if (music) void music.play().catch(() => retryOnGesture());
  else startMusic();
}

export function setSfx(on: boolean) {
  sfxOn = on;
}

export const isMusicOn = () => musicOn;
export const isSfxOn = () => sfxOn;

/** Mientras dura un momento cinematográfico, la música baja para oír el redoble. */
export function duck(ms: number) {
  if (!music) return;
  const v = music.volume;
  music.volume = v * 0.35;
  setTimeout(() => {
    if (music) music.volume = targetVolume();
  }, ms);
}

// ───────────── efectos de ElevenLabs (muestras) ─────────────
// public/sfx/index.json dice cuántas variantes hay de cada efecto; se elige una distinta cada vez (con su propio
// generador: nunca toca Math.random, que en la partida va con semilla).
// Formato: { efecto: [1, 3] } con las variantes que existen (el antiguo { efecto: n } significa 1..n).
let index: Record<string, number[]> | null = null;
let indexP: Promise<Record<string, number[]>> | null = null;
const buffers = new Map<string, Promise<AudioBuffer | null>>();
const lastPick = new Map<string, number>();
let seed = 0x9e3779b9;
const rnd = () => ((seed = (Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x632be59b) >>> 0) / 4294967296);
const variantes = (v: unknown): number[] => (Array.isArray(v) ? v.filter((n): n is number => Number.isInteger(n) && n > 0) : typeof v === 'number' ? Array.from({ length: v }, (_, i) => i + 1) : []);
function loadIndex(): Promise<Record<string, number[]>> {
  if (index) return Promise.resolve(index);
  indexP ??= fetch(`${import.meta.env.BASE_URL}sfx/index.json`)
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({}))
    .then((j: Record<string, unknown>) => (index = Object.fromEntries(Object.entries(j).map(([k, v]) => [k, variantes(v)]))));
  return indexP;
}
function buffer(file: string): Promise<AudioBuffer | null> {
  let p = buffers.get(file);
  if (!p) {
    const c = ac();
    p = c
      ? fetch(`${import.meta.env.BASE_URL}sfx/${file}.mp3`)
          .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))
          .then((b) => c.decodeAudioData(b))
          .catch(() => null)
      : Promise.resolve(null);
    buffers.set(file, p);
  }
  return p;
}
/** ¿Hay muestras de este efecto? (para caer en el sintetizado si aún no se han generado). */
export const hasSample = (name: string) => !!index?.[name]?.length;
/** Precarga unos efectos (para que el primer disparo no llegue tarde). */
export function preload(...names: string[]) {
  void loadIndex().then((ix) => names.forEach((n) => (ix[n] ?? []).forEach((v) => buffer(`${n}-${v}`))));
}
export interface SampleOpts {
  vol?: number;
  delay?: number; // segundos
  rate?: number; // velocidad de reproducción (tono)
  pan?: number; // −1 izquierda · 1 derecha
}
/** Suena una variante del efecto. Devuelve false si no hay muestras (el que llama puede sintetizar algo). */
export async function sample(name: string, o: SampleOpts = {}): Promise<boolean> {
  if (!sfxOn) return true;
  const ix = await loadIndex();
  const vs = ix[name] ?? [];
  const c = ac();
  if (!vs.length || !c || !master) return false;
  let i = vs[Math.floor(rnd() * vs.length)];
  if (vs.length > 1 && i === lastPick.get(name)) i = vs[(vs.indexOf(i) + 1) % vs.length];
  lastPick.set(name, i);
  const b = await buffer(`${name}-${i}`);
  if (!b) return false;
  const src = c.createBufferSource();
  src.buffer = b;
  src.playbackRate.value = (o.rate ?? 1) * (0.94 + rnd() * 0.12);
  const g = c.createGain();
  g.gain.value = o.vol ?? 0.8;
  let out: AudioNode = src.connect(g);
  if (o.pan) {
    const pn = c.createStereoPanner();
    pn.pan.value = Math.max(-1, Math.min(1, o.pan));
    out = out.connect(pn);
  }
  out.connect(master);
  src.start(c.currentTime + (o.delay ?? 0));
  return true;
}
/** Un efecto en bucle (motores, ambiente del puente). Devuelve con qué pararlo. */
export function loop(name: string, vol = 0.35): () => void {
  let stopped = false;
  let src: AudioBufferSourceNode | null = null;
  let g: GainNode | null = null;
  void loadIndex().then(async (ix) => {
    const c = ac();
    if (!ix[name] || !c || !master || stopped || !sfxOn) return;
    const b = await buffer(`${name}-1`);
    if (!b || stopped) return;
    src = c.createBufferSource();
    src.buffer = b;
    src.loop = true;
    g = c.createGain();
    g.gain.setValueAtTime(0.0001, c.currentTime);
    g.gain.exponentialRampToValueAtTime(vol, c.currentTime + 1.2);
    src.connect(g).connect(master);
    src.start();
  });
  return () => {
    stopped = true;
    const c = ctx;
    if (src && g && c) {
      g.gain.setTargetAtTime(0.0001, c.currentTime, 0.3);
      const s0 = src;
      setTimeout(() => s0.stop(), 1200);
    }
  };
}

// ───────────── efectos sintetizados ─────────────

export function dice() {
  const c = ac();
  if (!c || !sfxOn || !master) return;
  const t = c.currentTime;
  for (let i = 0; i < 4; i++) {
    const n = noise(c, 0.05);
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 2200 + Math.random() * 1800;
    const g = c.createGain();
    env(c, g, t + i * 0.045, 0.35, 0.002, 0.04);
    n.connect(f).connect(g).connect(master);
    n.start(t + i * 0.045);
  }
}

/** Redoble de tambor que acelera (tirada decisiva). */
export function drumroll(seconds = 1.6) {
  const c = ac();
  if (!c || !sfxOn || !master) return;
  const t0 = c.currentTime;
  let t = 0;
  let gap = 0.11;
  while (t < seconds) {
    const n = noise(c, 0.08);
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 900;
    const g = c.createGain();
    env(c, g, t0 + t, 0.25 + (t / seconds) * 0.35, 0.003, 0.07);
    n.connect(f).connect(g).connect(master);
    n.start(t0 + t);
    t += gap;
    gap = Math.max(0.035, gap * 0.93);
  }
}

export function boom() {
  if (hasSample('explosion')) return void sample('explosion', { vol: 0.9 });
  const c = ac();
  if (!c || !sfxOn || !master) return;
  const t = c.currentTime;
  const o = c.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(120, t);
  o.frequency.exponentialRampToValueAtTime(30, t + 0.8);
  const g = c.createGain();
  env(c, g, t, 0.9, 0.01, 0.9);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + 1);
  const n = noise(c, 1.2);
  const f = c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(3000, t);
  f.frequency.exponentialRampToValueAtTime(200, t + 1.1);
  const g2 = c.createGain();
  env(c, g2, t, 0.6, 0.005, 1.1);
  n.connect(f).connect(g2).connect(master);
  n.start(t);
}

/** Coro grave y disonante: los dioses escuchan el Pacto Oscuro. */
export function chant() {
  const c = ac();
  if (!c || !sfxOn || !master) return;
  const t = c.currentTime;
  const f = c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(300, t);
  f.frequency.linearRampToValueAtTime(1100, t + 1);
  f.frequency.linearRampToValueAtTime(250, t + 2.2);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.22, t + 0.5);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
  f.connect(g).connect(master);
  for (const hz of [55, 82.4, 77.8, 110.6]) {
    for (const det of [-7, 7]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = hz;
      o.detune.value = det;
      o.connect(f);
      o.start(t);
      o.stop(t + 2.5);
    }
  }
}

/** Grito distorsionado: cae una de tus unidades. */
export function scream() {
  if (hasSample('grito_muerte')) return void sample('grito_muerte', { vol: 0.8 });
  const c = ac();
  if (!c || !sfxOn || !master) return;
  const t = c.currentTime;
  const n = noise(c, 1);
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = 6;
  f.frequency.setValueAtTime(1400, t);
  f.frequency.exponentialRampToValueAtTime(220, t + 0.9);
  const o = c.createOscillator();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(420, t);
  o.frequency.exponentialRampToValueAtTime(90, t + 0.9);
  const g = c.createGain();
  env(c, g, t, 0.35, 0.03, 0.9);
  n.connect(f).connect(g);
  o.connect(g);
  g.connect(master);
  n.start(t);
  o.start(t);
  o.stop(t + 1);
}

/** Chasquido de radio antes de que hable el Capitán rival. */
export function radio() {
  const c = ac();
  if (!c || !sfxOn || !master) return;
  const t = c.currentTime;
  const n = noise(c, 0.35);
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = 1800;
  f.Q.value = 1.5;
  const g = c.createGain();
  env(c, g, t, 0.18, 0.005, 0.3);
  n.connect(f).connect(g).connect(master);
  n.start(t);
}

function fanfare(notes: number[], type: OscillatorType) {
  const c = ac();
  if (!c || !sfxOn || !master) return;
  const t = c.currentTime;
  notes.forEach((hz, i) => {
    const o = c.createOscillator();
    o.type = type;
    o.frequency.value = hz;
    const g = c.createGain();
    env(c, g, t + i * 0.28, 0.25, 0.02, 0.6);
    o.connect(g).connect(master!);
    o.start(t + i * 0.28);
    o.stop(t + i * 0.28 + 0.8);
  });
}

/** Victoria: suena el tema Victory una vez (sin lista); con la música apagada, la fanfarria de siempre. */
export const victory = () => {
  if (!musicOn) return fanfare([196, 247, 294, 392], 'sawtooth');
  playlist = null;
  play('victory');
  if (music) music.loop = false;
};
export const defeat = () => fanfare([220, 207.7, 196, 146.8], 'triangle');

// ───────────── clics: cada elemento interactivo suena distinto ─────────────
export type Click = 'tap' | 'tab' | 'select' | 'build' | 'deny' | 'toggle';
/** Un clic corto y metálico; cada tipo con su timbre. */
export function click(kind: Click = 'tap') {
  const c = ac();
  if (!c || !sfxOn || !master) return;
  const t = c.currentTime;
  const tone = (freq: number, to: number, type: OscillatorType, peak: number, dur: number, at = 0) => {
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t + at);
    o.frequency.exponentialRampToValueAtTime(to, t + at + dur);
    const g = c.createGain();
    env(c, g, t + at, peak, 0.002, dur);
    o.connect(g).connect(master!);
    o.start(t + at);
    o.stop(t + at + dur + 0.02);
  };
  if (kind === 'tap') tone(1400, 700, 'square', 0.06, 0.05);
  else if (kind === 'tab') (tone(900, 900, 'triangle', 0.08, 0.04), tone(1350, 1350, 'triangle', 0.07, 0.05, 0.045));
  else if (kind === 'select') tone(520, 1040, 'sine', 0.12, 0.09);
  else if (kind === 'toggle') tone(700, 1100, 'square', 0.05, 0.04);
  else if (kind === 'build') {
    tone(180, 90, 'sawtooth', 0.12, 0.12);
    const n = noise(c, 0.08);
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1800;
    const g = c.createGain();
    env(c, g, t + 0.02, 0.25, 0.002, 0.07);
    n.connect(f).connect(g).connect(master);
    n.start(t + 0.02);
  } else tone(220, 140, 'sawtooth', 0.09, 0.14);
}
let clicksOn = false;
/** Instala los sonidos de clic en toda la aplicación (botones, pestañas, casillas, selectores). */
export function installClickSounds() {
  if (clicksOn || typeof document === 'undefined') return;
  clicksOn = true;
  document.addEventListener(
    'pointerdown',
    (e) => {
      const el = (e.target as Element | null)?.closest?.('button, [role="tab"], input[type="checkbox"], input[type="radio"], select, a, [data-sfx]') as HTMLElement | null;
      if (!el) return;
      const want = el.dataset.sfx as Click | undefined;
      if (want) return click(want);
      if ((el as HTMLButtonElement).disabled) return click('deny');
      if (el.matches('input[type="checkbox"], input[type="radio"]')) return click('toggle');
      if (el.getAttribute('role') === 'tab' || el.className.includes('rounded-t')) return click('tab');
      click('tap');
    },
    true,
  );
}
