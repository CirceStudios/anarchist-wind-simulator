// Puente local hacia las voces: ElevenLabs (si hay ELEVENLABS_API_KEY) y Amazon Polly como respaldo.
// Las claves (.env.local) solo viven en el servidor de Vite: el navegador pide /api/voz con un papel
// ('cogitador' | 'circe' | …) y recibe el MP3. Si ElevenLabs falla (sin créditos, caído), habla Polly.
// Lo que dice ElevenLabs se guarda en .voz-cache/ (fuera del repo) para no pagar dos veces la misma frase.
// La petición a Polly se firma con AWS Signature V4 a mano (sin dependencias).
import { createHash, createHmac } from 'crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'fs';
import { join } from 'path';
import type { IncomingMessage, ServerResponse } from 'http';
import type { Plugin } from 'vite';
import { enRaras, limpiarCache } from './cache-util.ts';

export interface PollyEnv {
  keyId?: string;
  secret?: string;
  region?: string;
  engine?: string; // 'standard' (el más barato), 'neural' o 'generative' (la más natural; no en todas las regiones)
}

export interface ElevenEnv {
  key?: string;
  model?: string; // eleven_multilingual_v2 (por defecto), eleven_flash_v2_5 (mitad de créditos), eleven_v3…
  voices?: Record<string, string | undefined>; // ELEVENLABS_VOZ_<PAPEL>: id de voz que sustituye a la de serie
  modelVivo?: string; // ELEVENLABS_MODEL_VIVO: modelo para las frases con marcas de voz (por defecto eleven_v3; «no» = sin marcas)
}

type Role = 'cogitador' | 'circe' | 'khorne' | 'tzeentch' | 'nurgle' | 'slaanesh' | 'brandt' | 'bombast' | 'austral' | 'grakkuz' | 'vhorska' | 'morvax' | 'capitan' | 'becquer' | 'ysolda' | 'hombre' | 'hombre2' | 'mujer' | 'mujer2';
const ROLES: Role[] = ['cogitador', 'circe', 'khorne', 'tzeentch', 'nurgle', 'slaanesh', 'brandt', 'bombast', 'austral', 'grakkuz', 'vhorska', 'morvax', 'capitan', 'becquer', 'ysolda', 'hombre', 'hombre2', 'mujer', 'mujer2'];

// Voces: el Cogitador habla con Enrique (es-ES), Circe con Lucía (aguda, de chica) y los dioses con voces deformadas
type Engine = 'standard' | 'neural' | 'generative';
const VOICES: Record<Engine, Record<Role, { id: string; pitch?: string; rate?: string }>> = {
  standard: {
    cogitador: { id: 'Conchita', pitch: '-12%', rate: '92%' }, // grave y lenta
    circe: { id: 'Lucia', pitch: '+22%', rate: '110%' }, // una chica: voz joven y aguda
    // los cuatro dioses del Templo
    khorne: { id: 'Enrique', pitch: '-30%', rate: '84%' },
    tzeentch: { id: 'Penelope', pitch: '-12%', rate: '112%' },
    nurgle: { id: 'Miguel', pitch: '-22%', rate: '88%' },
    slaanesh: { id: 'Mia', pitch: '+4%', rate: '92%' },
    // los líderes de facción de la Cruzada
    brandt: { id: 'Conchita', pitch: '-6%', rate: '106%' },
    bombast: { id: 'Enrique', pitch: '-10%', rate: '114%' }, // el Lord Gobernador: grave, atropellado, encantado de oírse
    austral: { id: 'Miguel', pitch: '+6%', rate: '94%' },
    grakkuz: { id: 'Miguel', pitch: '-35%', rate: '82%' },
    vhorska: { id: 'Lucia', pitch: '-18%', rate: '88%' }, // la Señora de la Pira: grave, lenta, ardiente
    morvax: { id: 'Miguel', pitch: '-20%', rate: '94%' }, // el Dios Pirata: ronco, burlón
    capitan: { id: 'Enrique', pitch: '-8%', rate: '104%' }, // capitán de tu flota: órdenes por el vox
    becquer: { id: 'Lucia', pitch: '-4%', rate: '96%' }, // la Dama del Recuerdo: melancólica, pausada
    ysolda: { id: 'Conchita', pitch: '-16%', rate: '86%' }, // la vieja Ysolda
    hombre: { id: 'Enrique', rate: '102%' }, // gente del pueblo
    hombre2: { id: 'Miguel', pitch: '-6%' },
    mujer: { id: 'Conchita', pitch: '+6%', rate: '104%' },
    mujer2: { id: 'Lucia', pitch: '+4%', rate: '102%' },
  },
  neural: {
    cogitador: { id: 'Lucia', rate: '92%' },
    circe: { id: 'Lucia', rate: '112%' },
    khorne: { id: 'Sergio', rate: '84%' },
    tzeentch: { id: 'Andres', rate: '112%' },
    nurgle: { id: 'Pedro', rate: '88%' },
    slaanesh: { id: 'Mia', rate: '92%' },
    brandt: { id: 'Lupe', rate: '106%' },
    bombast: { id: 'Sergio', rate: '114%' },
    austral: { id: 'Andres', rate: '94%' },
    grakkuz: { id: 'Pedro', rate: '82%' },
    vhorska: { id: 'Lucia', rate: '86%' },
    morvax: { id: 'Andres', rate: '94%' },
    capitan: { id: 'Sergio', rate: '104%' },
    becquer: { id: 'Lucia', rate: '96%' },
    ysolda: { id: 'Lucia', rate: '86%' },
    hombre: { id: 'Sergio', rate: '102%' },
    hombre2: { id: 'Andres' },
    mujer: { id: 'Lupe', rate: '104%' },
    mujer2: { id: 'Lucia', rate: '104%' },
  },
  // generativas: texto plano (sin SSML de tono ni velocidad)
  generative: {
    cogitador: { id: 'Lucia' },
    circe: { id: 'Lucia' },
    khorne: { id: 'Sergio' },
    tzeentch: { id: 'Andres' },
    nurgle: { id: 'Pedro' },
    slaanesh: { id: 'Mia' },
    brandt: { id: 'Lupe' },
    bombast: { id: 'Sergio' },
    austral: { id: 'Andres' },
    grakkuz: { id: 'Pedro' },
    vhorska: { id: 'Lucia' },
    morvax: { id: 'Andres' },
    capitan: { id: 'Sergio' },
    becquer: { id: 'Lucia' },
    ysolda: { id: 'Lucia' },
    hombre: { id: 'Sergio' },
    hombre2: { id: 'Sergio' },
    mujer: { id: 'Lucia' },
    mujer2: { id: 'Lucia' },
  },
};

const VOICES_EN: Record<Engine, Record<Role, { id: string; pitch?: string; rate?: string }>> = {
  standard: {
    cogitador: { id: 'Amy', pitch: '-4%', rate: '104%' },
    circe: { id: 'Salli', pitch: '+18%', rate: '108%' },
    khorne: { id: 'Russell', pitch: '-28%', rate: '84%' },
    tzeentch: { id: 'Emma', pitch: '-10%', rate: '110%' },
    nurgle: { id: 'Geraint', pitch: '-22%', rate: '88%' },
    slaanesh: { id: 'Kimberly', pitch: '+4%', rate: '92%' },
    brandt: { id: 'Joanna', pitch: '-6%', rate: '106%' },
    bombast: { id: 'Matthew', pitch: '-10%', rate: '114%' },
    austral: { id: 'Joey', pitch: '+6%', rate: '94%' },
    grakkuz: { id: 'Russell', pitch: '-32%', rate: '82%' },
    vhorska: { id: 'Kendra', pitch: '-16%', rate: '88%' },
    morvax: { id: 'Geraint', pitch: '-18%', rate: '94%' },
    capitan: { id: 'Brian', pitch: '-8%', rate: '104%' },
    becquer: { id: 'Amy', pitch: '-4%', rate: '96%' },
    ysolda: { id: 'Kendra', pitch: '-14%', rate: '86%' },
    hombre: { id: 'Joey', rate: '102%' },
    hombre2: { id: 'Matthew', pitch: '-6%' },
    mujer: { id: 'Joanna', rate: '104%' },
    mujer2: { id: 'Salli', rate: '102%' },
  },
  neural: {
    cogitador: { id: 'Amy', rate: '104%' },
    circe: { id: 'Salli', rate: '110%' },
    khorne: { id: 'Matthew', rate: '84%' },
    tzeentch: { id: 'Arthur', rate: '112%' },
    nurgle: { id: 'Gregory', rate: '88%' },
    slaanesh: { id: 'Danielle', rate: '92%' },
    brandt: { id: 'Joanna', rate: '106%' },
    bombast: { id: 'Stephen', rate: '114%' },
    austral: { id: 'Joey', rate: '94%' },
    grakkuz: { id: 'Gregory', rate: '82%' },
    vhorska: { id: 'Ruth', rate: '86%' },
    morvax: { id: 'Kevin', rate: '94%' },
    capitan: { id: 'Matthew', rate: '104%' },
    becquer: { id: 'Amy', rate: '96%' },
    ysolda: { id: 'Kendra', rate: '86%' },
    hombre: { id: 'Joey', rate: '102%' },
    hombre2: { id: 'Matthew' },
    mujer: { id: 'Joanna', rate: '104%' },
    mujer2: { id: 'Salli', rate: '102%' },
  },
  generative: {
    cogitador: { id: 'Amy' },
    circe: { id: 'Ruth' },
    khorne: { id: 'Stephen' },
    tzeentch: { id: 'Brian' },
    nurgle: { id: 'Matthew' },
    slaanesh: { id: 'Danielle' },
    brandt: { id: 'Joanna' },
    bombast: { id: 'Stephen' },
    austral: { id: 'Matthew' },
    grakkuz: { id: 'Stephen' },
    vhorska: { id: 'Ruth' },
    morvax: { id: 'Brian' },
    capitan: { id: 'Matthew' },
    becquer: { id: 'Amy' },
    ysolda: { id: 'Ruth' },
    hombre: { id: 'Matthew' },
    hombre2: { id: 'Stephen' },
    mujer: { id: 'Danielle' },
    mujer2: { id: 'Joanna' },
  },
};


// ElevenLabs: voces de serie (hablan español con el modelo multilingüe). Cada una se cambia con ELEVENLABS_VOZ_<PAPEL>.
// speed 0,7–1,2; stability baja = más teatral; style alto = más carácter.
const ELEVEN: Record<Role, { id: string; speed?: number; stability?: number; style?: number }> = {
  cogitador: { id: 'pFZP5JQG7iQjIQuC4Bku', speed: 0.94, stability: 0.5, style: 0.45 }, // Lily (si falta la diseñada): grave, aterciopelada, sin prisa
  circe: { id: 'jBpfuIE2acCO8z3wKNLl', speed: 1.08, stability: 0.35, style: 0.55 }, // Gigi: una chica, viva y burlona
  khorne: { id: 'VR6AewLTigWG4xSOukaG', speed: 0.85, stability: 0.3, style: 0.8 }, // Arnold: rugido grave
  tzeentch: { id: 'pMsXgVXv3BLzUgSXRplE', speed: 1.1, stability: 0.3, style: 0.7 }, // Serena: susurros que cambian
  nurgle: { id: 'N2lVS1w4EtoT3dr4eOWO', speed: 0.88, stability: 0.35, style: 0.6 }, // Callum: ronco, paternal
  slaanesh: { id: 'piTKgcLEGmPE4e6mEKli', speed: 0.92, stability: 0.35, style: 0.7 }, // Nicole: susurro seductor
  brandt: { id: 'XrExE9yKIg1WjnnlVkGL', speed: 1.05, stability: 0.5, style: 0.35 }, // Matilda
  bombast: { id: 'JBFqnCBsd6RMkjVDRZzb', speed: 1.12, stability: 0.3, style: 0.75 }, // George: encantado de oírse
  austral: { id: 'nPczCjzI2devNBz1zQrb', speed: 0.95, stability: 0.5, style: 0.3 }, // Brian
  grakkuz: { id: '2EiwWnXFnvU5JabPnv8n', speed: 0.85, stability: 0.3, style: 0.7 }, // Clyde: veterano bronco
  vhorska: { id: 'z9fAnlkpzviPz146aGWa', speed: 0.88, stability: 0.35, style: 0.65 }, // Glinda: la Señora de la Pira
  morvax: { id: 'CYw3kZ02Hs0563khs1Fj', speed: 0.95, stability: 0.3, style: 0.7 }, // Dave: ronco, burlón
  capitan: { id: 'pNInz6obpgDQGcFmaJgB', speed: 1.08, stability: 0.35, style: 0.6 }, // Adam: capitán de tu flota, grave y urgente
  becquer: { id: 'EXAVITQu4vr4xnSDxMaL', speed: 1.0, stability: 0.4, style: 0.5 }, // Sarah, solo de respaldo: la Dama habla con la muestra 3 de la Cogitadora original (la de Circe; voces-elegidas.json)
  // 🎭 voces del pueblo para los diálogos de las narraciones (voces de serie que hablan español con el modelo multilingüe)
  ysolda: { id: 'Xb7hH8MSUJpSbSDYk0k2', speed: 0.86, stability: 0.45, style: 0.55 }, // Alice: la vieja Ysolda, pausada y seca
  hombre: { id: 'CwhRBWXzGAHq8TQ4Fs17', speed: 1.02, stability: 0.4, style: 0.5 }, // Roger: delegado, obrero
  hombre2: { id: 'onwK4e9ZLuTAKqWW03F9', speed: 0.98, stability: 0.4, style: 0.45 }, // Daniel: otro hombre del pueblo, más grave
  mujer: { id: 'FGY2WhTYpPnrIDTdsKH5', speed: 1.04, stability: 0.4, style: 0.5 }, // Laura: mujer de las forjas
  mujer2: { id: 'cgSgspJ2msm6clMCkdW9', speed: 1.0, stability: 0.4, style: 0.5 }, // Jessica: otra mujer del pueblo
};

const CACHE_DIR = join(process.cwd(), '.voz-cache');
const enVuelo = new Map<string, Promise<Buffer>>(); // dos clientes que piden la misma frase a la vez: se paga una vez
const mantenerCache = enRaras(
  () =>
    limpiarCache(CACHE_DIR, {
      maxBytes: (Number(process.env.AW_VOZ_CACHE_MB) || 300) * 1_048_576,
      maxAgeMs: (Number(process.env.AW_VOZ_CACHE_DAYS) || 60) * 86_400_000,
    }),
  60_000,
);

const MAX_CHARS = 1500;

// ───────── Turbopepino: voz viva ─────────
/** Cómo cambia la voz con el tono del mensaje (se suma a los ajustes de cada papel). */
const TONO_VOZ: Record<string, { stability?: number; style?: number; speed?: number }> = {
  burlon: { style: 0.2, speed: 1.03 },
  coqueto: { style: 0.3, speed: 0.94, stability: -0.05 },
  enfadado: { style: 0.35, speed: 1.06, stability: -0.2 },
  comodo: { style: 0.1, stability: 0.05 },
  confidente: { speed: 0.92, stability: 0.1 },
  amenazante: { style: 0.25, speed: 0.9, stability: 0.1 },
  triste: { speed: 0.9, stability: 0.1, style: 0.1 },
  euforico: { style: 0.4, speed: 1.08, stability: -0.2 },
  asustado: { speed: 1.1, stability: -0.25, style: 0.15 },
  agil: { speed: 1.1 }, // el turbotutorial: ágil sin distorsionar (el navegador ya no la acelera)
};
/** Las marcas que escribe DeepSeek en español, en las etiquetas que entiende ElevenLabs v3. */
const MARCA_EN: [RegExp, string][] = [
  [/^susurr/i, 'whispers'],
  [/^(se )?r[ií]e|^carcaj|^risa/i, 'laughs'],
  [/^suspir/i, 'sighs'],
  [/^grit|^chill/i, 'shouts'],
  [/^rug/i, 'growls'],
  [/desprecio|desd[eé]n/i, 'scornfully'],
  [/sorna|iron[ií]a|burl/i, 'sarcastically'],
  [/^(con )?voz baja|^en voz baja/i, 'quietly'],
  [/^(con )?rabia|^furios|^enfad/i, 'angrily'],
  [/^ton?se|^tose/i, 'coughs'],
  [/^pausa|^silencio/i, 'pause'],
  [/^(con )?ternura|^dulce|^cari[ñn]/i, 'tenderly'],
  [/^(con )?miedo|^nervios/i, 'nervously'],
  [/^ronrone/i, 'purrs'],
];
const tagsV3 = (t: string) =>
  t.replace(/\[([^\]\n]{1,40})\]/g, (_m, x: string) => {
    const k = x.trim();
    const hit = MARCA_EN.find(([re]) => re.test(k));
    return `[${hit ? hit[1] : k}]`;
  });
const near = (v: number, opts: number[]) => opts.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));

function readBody(req: IncomingMessage, limit = 20_000): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const parts: Buffer[] = [];
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('demasiado grande'));
        req.destroy();
      } else parts.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(parts).toString('utf8')));
    req.on('error', reject);
  });
}

const sendJson = (res: ServerResponse, code: number, data: unknown) => {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
};

const sha256 = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');
const hmac = (k: Buffer | string, s: string) => createHmac('sha256', k).update(s, 'utf8').digest();

const escapeXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Firma AWS SigV4 de una petición POST JSON. */
function signedHeaders(env: Required<Pick<PollyEnv, 'keyId' | 'secret' | 'region'>>, host: string, path: string, body: string) {
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, ''); // 20261205T130000Z
  const day = amzDate.slice(0, 8);
  const service = 'polly';
  const canonical = ['POST', path, '', `content-type:application/json\nhost:${host}\nx-amz-date:${amzDate}\n`, 'content-type;host;x-amz-date', sha256(body)].join('\n');
  const scope = `${day}/${env.region}/${service}/aws4_request`;
  const toSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256(canonical)].join('\n');
  const kSigning = hmac(hmac(hmac(hmac(`AWS4${env.secret}`, day), env.region), service), 'aws4_request');
  const signature = createHmac('sha256', kSigning).update(toSign, 'utf8').digest('hex');
  return {
    'Content-Type': 'application/json',
    'X-Amz-Date': amzDate,
    Authorization: `AWS4-HMAC-SHA256 Credential=${env.keyId}/${scope}, SignedHeaders=content-type;host;x-amz-date, Signature=${signature}`,
  };
}

async function polly(cfg: { keyId: string; secret: string; region: string; engine: Engine }, r: Role, clean: string, lang?: string): Promise<Buffer> {
  const { engine, region } = cfg;
  const v = (lang === 'es' ? VOICES : VOICES_EN)[engine][r];
  const prosody = [v.pitch && engine === 'standard' ? `pitch="${v.pitch}"` : '', v.rate ? `rate="${v.rate}"` : ''].filter(Boolean).join(' ');
  const ssml = `<speak>${prosody ? `<prosody ${prosody}>` : ''}${escapeXml(clean)}${prosody ? '</prosody>' : ''}</speak>`;
  const host = `polly.${region}.amazonaws.com`;
  const path = '/v1/speech';
  const body = JSON.stringify(
    engine === 'generative'
      ? { Text: clean, TextType: 'text', VoiceId: v.id, Engine: engine, OutputFormat: 'mp3', SampleRate: '24000' }
      : { Text: ssml, TextType: 'ssml', VoiceId: v.id, Engine: engine, OutputFormat: 'mp3', SampleRate: engine === 'neural' ? '24000' : '22050' },
  );
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20_000);
  try {
    const out = await fetch(`https://${host}${path}`, { method: 'POST', signal: ctrl.signal, headers: signedHeaders({ keyId: cfg.keyId, secret: cfg.secret, region }, host, path, body), body });
    if (!out.ok) throw new Error(`Polly ${out.status}: ${(await out.text()).slice(0, 300)}`);
    return Buffer.from(await out.arrayBuffer());
  } finally {
    clearTimeout(timer);
  }
}

// Voces diseñadas para el juego (scripts/voces-elevenlabs.mjs guardar …): { papel: { es: id, en: id } }.
const ELEGIDAS = join(process.cwd(), 'scripts', 'voces-elegidas.json');
function designed(r: Role, lang: string): string | undefined {
  try {
    const all = JSON.parse(readFileSync(ELEGIDAS, 'utf8')) as Record<string, { es?: string; en?: string }>;
    return all[r]?.[lang === 'en' ? 'en' : 'es'];
  } catch {
    return undefined;
  }
}

async function eleven(env: ElevenEnv, model: string, r: Role, clean: string, lang = 'es', tono?: string): Promise<Buffer> {
  const base = ELEVEN[r];
  const t = (tono && TONO_VOZ[tono]) || {};
  const lim = (x: number, a: number, b: number) => Math.round(Math.max(a, Math.min(b, x)) * 100) / 100;
  const v = {
    id: base.id,
    stability: lim((base.stability ?? 0.5) + (t.stability ?? 0), 0, 1),
    style: lim((base.style ?? 0) + (t.style ?? 0), 0, 1),
    speed: lim((base.speed ?? 1) * (t.speed ?? 1), 0.7, 1.2),
  };
  // v3 solo admite estabilidad 0 (creativa), 0,5 (natural) o 1 (robusta)
  if (model.startsWith('eleven_v3')) v.stability = near(v.stability, [0, 0.5, 1]);
  // prioridad: ELEVENLABS_VOZ_<PAPEL> de .env.local → la voz diseñada para ese idioma → la de serie
  const id = env.voices?.[r]?.trim() || designed(r, lang) || v.id;
  const file = join(CACHE_DIR, `${sha256(`${id}|${model}|${tono ? `${v.speed}|${v.stability}|${v.style}` : `${base.speed}|${base.stability}|${base.style}`}|${clean}`)}.mp3`);
  if (existsSync(file)) return readFileSync(file);
  const previa = enVuelo.get(file);
  if (previa) return previa;
  const p = elevenPide(env, id, model, v, clean, file);
  enVuelo.set(file, p);
  return p.finally(() => enVuelo.delete(file));
}

async function elevenPide(env: ElevenEnv, id: string, model: string, v: { stability: number; style: number; speed: number }, clean: string, file: string): Promise<Buffer> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30_000);
  try {
    const out = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(id)}?output_format=mp3_44100_128`, {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'xi-api-key': env.key!, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
      body: JSON.stringify({
        text: clean,
        model_id: model,
        voice_settings: { stability: v.stability ?? 0.5, similarity_boost: 0.75, style: v.style ?? 0, use_speaker_boost: true, speed: v.speed ?? 1 },
      }),
    });
    if (!out.ok) throw new Error(`ElevenLabs ${out.status}: ${(await out.text()).slice(0, 300)}`);
    const audio = Buffer.from(await out.arrayBuffer());
    try {
      mkdirSync(CACHE_DIR, { recursive: true });
      writeFileSync(file, audio);
      mantenerCache();
    } catch {
      /* sin caché en disco: no pasa nada */
    }
    return audio;
  } finally {
    clearTimeout(timer);
  }
}

export function vozProxy(env: PollyEnv, el: ElevenEnv = {}): Plugin {
  // las claves se leen en cada petición: valen las del entorno del servidor o las de .env.local
  const resolveEnv = () => {
    const keyId = process.env.AWS_ACCESS_KEY_ID?.trim() || env.keyId?.trim() || '';
    const secret = process.env.AWS_SECRET_ACCESS_KEY?.trim() || env.secret?.trim() || '';
    const region = process.env.AWS_REGION?.trim() || env.region?.trim() || 'eu-west-1';
    const rawEng = process.env.POLLY_ENGINE?.trim() || env.engine?.trim();
    const engine: Engine = rawEng === 'neural' || rawEng === 'generative' ? rawEng : 'standard';
    const elKey = process.env.ELEVENLABS_API_KEY?.trim() || el.key?.trim() || '';
    const model = process.env.ELEVENLABS_MODEL?.trim() || el.model?.trim() || 'eleven_multilingual_v2';
    const modelVivo = process.env.ELEVENLABS_MODEL_VIVO?.trim() || el.modelVivo?.trim() || 'eleven_v3';
    const pollyReady = !!(keyId && secret);
    return { keyId, secret, region, engine, elKey, model, modelVivo, pollyReady, elevenReady: !!elKey, ready: pollyReady || !!elKey };
  };
  let elevenDownUntil = 0; // tras un fallo de ElevenLabs (sin créditos…), un rato solo con Polly
  const handler = async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (!req.url?.startsWith('/api/voz')) return next();
    const cfg = resolveEnv();
    if (req.method === 'GET') return sendJson(res, 200, { ok: cfg.ready, provider: cfg.elevenReady ? 'elevenlabs' : 'polly', engine: cfg.elevenReady ? cfg.model : cfg.engine, respaldo: cfg.elevenReady && cfg.pollyReady });
    if (req.method !== 'POST') return sendJson(res, 405, { error: 'método no permitido' });
    if (!cfg.ready) return sendJson(res, 503, { error: 'Faltan ELEVENLABS_API_KEY o AWS_ACCESS_KEY_ID y AWS_SECRET_ACCESS_KEY en las variables de entorno del servidor' });
    try {
      const { text, role, lang, tono, marcas } = JSON.parse(await readBody(req)) as { text?: string; role?: string; lang?: string; tono?: string; marcas?: string };
      const r = ROLES.find((x) => x === role);
      const clean = typeof text === 'string' ? text.replace(/\s+/g, ' ').trim().slice(0, MAX_CHARS) : '';
      if (!r || !clean) return sendJson(res, 400, { error: 'petición inválida' });
      let audio: Buffer | null = null;
      let fail = '';
      if (cfg.elevenReady && Date.now() >= elevenDownUntil) {
        try {
          const env = { ...el, key: cfg.elKey };
          const vivo = typeof marcas === 'string' && /\[[^\]]+\]/.test(marcas) && cfg.modelVivo !== 'no' ? marcas.replace(/\s+/g, ' ').trim().slice(0, MAX_CHARS) : '';
          if (vivo) {
            // con marcas: el modelo vivo (v3) las interpreta; si falla por otra cosa que la clave, el normal sin marcas
            try {
              audio = await eleven(env, cfg.modelVivo, r, tagsV3(vivo), lang, typeof tono === 'string' ? tono : undefined);
            } catch (e) {
              const m = e instanceof Error ? e.message : '';
              if (/ 40[12]:|quota/i.test(m)) throw e;
              console.warn(`[voz] ${cfg.modelVivo}: ${m} → ${cfg.model}`);
            }
          }
          audio ??= await eleven(env, cfg.model, r, clean, lang, typeof tono === 'string' ? tono : undefined);
        } catch (e) {
          fail = e instanceof Error ? e.message : 'ElevenLabs falló';
          // sin créditos o clave mala: no insistir durante 10 minutos; otro fallo: solo esta frase
          if (/ 40[12]:|quota/i.test(fail)) elevenDownUntil = Date.now() + 10 * 60_000;
          console.warn(`[voz] ${fail}${cfg.pollyReady ? ' → Polly' : ''}`);
        }
      }
      if (!audio && cfg.pollyReady) audio = await polly(cfg, r, clean, lang);
      if (!audio) return sendJson(res, 502, { error: fail || 'sin voz' });
      res.statusCode = 200;
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Cache-Control', 'no-store');
      res.end(audio);
    } catch (e) {
      sendJson(res, 502, { error: e instanceof Error ? e.message : 'error' });
    }
  };
  return { name: 'voz-proxy', configureServer: (server) => void server.middlewares.use(handler), configurePreviewServer: (server) => void server.middlewares.use(handler) };
}
