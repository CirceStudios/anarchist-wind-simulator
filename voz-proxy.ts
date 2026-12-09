// Puente local hacia las voces: ElevenLabs (si hay ELEVENLABS_API_KEY) y Amazon Polly como respaldo.
// Las claves (.env.local) solo viven en el servidor de Vite: el navegador pide /api/voz con un papel
// ('cogitador' | 'circe' | 'rival' | …) y recibe el MP3. Si ElevenLabs falla (sin créditos, caído), habla Polly.
// Lo que dice ElevenLabs se guarda en .voz-cache/ (fuera del repo) para no pagar dos veces la misma frase.
// La petición a Polly se firma con AWS Signature V4 a mano (sin dependencias).
import { createHash, createHmac } from 'crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'fs';
import { join } from 'path';
import type { IncomingMessage, ServerResponse } from 'http';
import type { Plugin } from 'vite';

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
}

type Role = 'cogitador' | 'circe' | 'rival' | 'khorne' | 'tzeentch' | 'nurgle' | 'slaanesh' | 'varn' | 'brandt' | 'bombast' | 'austral' | 'grakkuz' | 'vhorska' | 'morvax';
const ROLES: Role[] = ['cogitador', 'circe', 'rival', 'khorne', 'tzeentch', 'nurgle', 'slaanesh', 'varn', 'brandt', 'bombast', 'austral', 'grakkuz', 'vhorska', 'morvax'];

// Voces: el Cogitador habla con Enrique (es-ES), Circe con Lucía (aguda, de chica), el comandante rival con Miguel (es-US) y los dioses con voces deformadas
type Engine = 'standard' | 'neural' | 'generative';
const VOICES: Record<Engine, Record<Role, { id: string; pitch?: string; rate?: string }>> = {
  standard: {
    cogitador: { id: 'Enrique', pitch: '-4%', rate: '104%' },
    circe: { id: 'Lucia', pitch: '+22%', rate: '110%' }, // una chica: voz joven y aguda
    rival: { id: 'Miguel', pitch: '-6%', rate: '102%' },
    // los cuatro dioses del Templo
    khorne: { id: 'Enrique', pitch: '-30%', rate: '84%' },
    tzeentch: { id: 'Penelope', pitch: '-12%', rate: '112%' },
    nurgle: { id: 'Miguel', pitch: '-22%', rate: '88%' },
    slaanesh: { id: 'Mia', pitch: '+4%', rate: '92%' },
    // los líderes de facción de la Cruzada
    varn: { id: 'Enrique', pitch: '-14%', rate: '92%' },
    brandt: { id: 'Conchita', pitch: '-6%', rate: '106%' },
    bombast: { id: 'Enrique', pitch: '-10%', rate: '114%' }, // el Lord Gobernador: grave, atropellado, encantado de oírse
    austral: { id: 'Miguel', pitch: '+6%', rate: '94%' },
    grakkuz: { id: 'Miguel', pitch: '-35%', rate: '82%' },
    vhorska: { id: 'Lucia', pitch: '-18%', rate: '88%' }, // la Señora de la Pira: grave, lenta, ardiente
    morvax: { id: 'Miguel', pitch: '-20%', rate: '94%' }, // el Dios Pirata: ronco, burlón
  },
  neural: {
    cogitador: { id: 'Sergio', rate: '104%' },
    circe: { id: 'Lucia', rate: '112%' },
    rival: { id: 'Pedro', rate: '102%' },
    khorne: { id: 'Sergio', rate: '84%' },
    tzeentch: { id: 'Andres', rate: '112%' },
    nurgle: { id: 'Pedro', rate: '88%' },
    slaanesh: { id: 'Mia', rate: '92%' },
    varn: { id: 'Sergio', rate: '92%' },
    brandt: { id: 'Lupe', rate: '106%' },
    bombast: { id: 'Sergio', rate: '114%' },
    austral: { id: 'Andres', rate: '94%' },
    grakkuz: { id: 'Pedro', rate: '82%' },
    vhorska: { id: 'Lucia', rate: '86%' },
    morvax: { id: 'Andres', rate: '94%' },
  },
  // generativas: texto plano (sin SSML de tono ni velocidad)
  generative: {
    cogitador: { id: 'Sergio' },
    circe: { id: 'Lucia' },
    rival: { id: 'Pedro' },
    khorne: { id: 'Sergio' },
    tzeentch: { id: 'Andres' },
    nurgle: { id: 'Pedro' },
    slaanesh: { id: 'Mia' },
    varn: { id: 'Sergio' },
    brandt: { id: 'Lupe' },
    bombast: { id: 'Sergio' },
    austral: { id: 'Andres' },
    grakkuz: { id: 'Pedro' },
    vhorska: { id: 'Lucia' },
    morvax: { id: 'Andres' },
  },
};

const VOICES_EN: Record<Engine, Record<Role, { id: string; pitch?: string; rate?: string }>> = {
  standard: {
    cogitador: { id: 'Amy', pitch: '-4%', rate: '104%' },
    circe: { id: 'Salli', pitch: '+18%', rate: '108%' },
    rival: { id: 'Brian', pitch: '-6%', rate: '102%' },
    khorne: { id: 'Russell', pitch: '-28%', rate: '84%' },
    tzeentch: { id: 'Emma', pitch: '-10%', rate: '110%' },
    nurgle: { id: 'Geraint', pitch: '-22%', rate: '88%' },
    slaanesh: { id: 'Kimberly', pitch: '+4%', rate: '92%' },
    varn: { id: 'Brian', pitch: '-14%', rate: '92%' },
    brandt: { id: 'Joanna', pitch: '-6%', rate: '106%' },
    bombast: { id: 'Matthew', pitch: '-10%', rate: '114%' },
    austral: { id: 'Joey', pitch: '+6%', rate: '94%' },
    grakkuz: { id: 'Russell', pitch: '-32%', rate: '82%' },
    vhorska: { id: 'Kendra', pitch: '-16%', rate: '88%' },
    morvax: { id: 'Geraint', pitch: '-18%', rate: '94%' },
  },
  neural: {
    cogitador: { id: 'Amy', rate: '104%' },
    circe: { id: 'Salli', rate: '110%' },
    rival: { id: 'Brian', rate: '102%' },
    khorne: { id: 'Matthew', rate: '84%' },
    tzeentch: { id: 'Arthur', rate: '112%' },
    nurgle: { id: 'Gregory', rate: '88%' },
    slaanesh: { id: 'Danielle', rate: '92%' },
    varn: { id: 'Brian', rate: '92%' },
    brandt: { id: 'Joanna', rate: '106%' },
    bombast: { id: 'Stephen', rate: '114%' },
    austral: { id: 'Joey', rate: '94%' },
    grakkuz: { id: 'Gregory', rate: '82%' },
    vhorska: { id: 'Ruth', rate: '86%' },
    morvax: { id: 'Kevin', rate: '94%' },
  },
  generative: {
    cogitador: { id: 'Amy' },
    circe: { id: 'Ruth' },
    rival: { id: 'Matthew' },
    khorne: { id: 'Stephen' },
    tzeentch: { id: 'Brian' },
    nurgle: { id: 'Matthew' },
    slaanesh: { id: 'Danielle' },
    varn: { id: 'Brian' },
    brandt: { id: 'Joanna' },
    bombast: { id: 'Stephen' },
    austral: { id: 'Matthew' },
    grakkuz: { id: 'Stephen' },
    vhorska: { id: 'Ruth' },
    morvax: { id: 'Brian' },
  },
};


// ElevenLabs: voces de serie (hablan español con el modelo multilingüe). Cada una se cambia con ELEVENLABS_VOZ_<PAPEL>.
// speed 0,7–1,2; stability baja = más teatral; style alto = más carácter.
const ELEVEN: Record<Role, { id: string; speed?: number; stability?: number; style?: number }> = {
  cogitador: { id: 'XB0fDUnXU5powFXDhCwa', speed: 1.02, stability: 0.5, style: 0.35 }, // Charlotte: la comisaria, fría y segura
  circe: { id: 'jBpfuIE2acCO8z3wKNLl', speed: 1.08, stability: 0.35, style: 0.55 }, // Gigi: una chica, viva y burlona
  rival: { id: 'TxGEqnHWrfWFTfGW9XjX', speed: 1.0, stability: 0.45, style: 0.4 }, // Josh
  khorne: { id: 'VR6AewLTigWG4xSOukaG', speed: 0.85, stability: 0.3, style: 0.8 }, // Arnold: rugido grave
  tzeentch: { id: 'pMsXgVXv3BLzUgSXRplE', speed: 1.1, stability: 0.3, style: 0.7 }, // Serena: susurros que cambian
  nurgle: { id: 'N2lVS1w4EtoT3dr4eOWO', speed: 0.88, stability: 0.35, style: 0.6 }, // Callum: ronco, paternal
  slaanesh: { id: 'piTKgcLEGmPE4e6mEKli', speed: 0.92, stability: 0.35, style: 0.7 }, // Nicole: susurro seductor
  varn: { id: 'onwK4e9ZLuTAKqWW03F9', speed: 0.92, stability: 0.55, style: 0.35 }, // Daniel: autoridad
  brandt: { id: 'XrExE9yKIg1WjnnlVkGL', speed: 1.05, stability: 0.5, style: 0.35 }, // Matilda
  bombast: { id: 'JBFqnCBsd6RMkjVDRZzb', speed: 1.12, stability: 0.3, style: 0.75 }, // George: encantado de oírse
  austral: { id: 'nPczCjzI2devNBz1zQrb', speed: 0.95, stability: 0.5, style: 0.3 }, // Brian
  grakkuz: { id: '2EiwWnXFnvU5JabPnv8n', speed: 0.85, stability: 0.3, style: 0.7 }, // Clyde: veterano bronco
  vhorska: { id: 'z9fAnlkpzviPz146aGWa', speed: 0.88, stability: 0.35, style: 0.65 }, // Glinda: la Señora de la Pira
  morvax: { id: 'CYw3kZ02Hs0563khs1Fj', speed: 0.95, stability: 0.3, style: 0.7 }, // Dave: ronco, burlón
};

const CACHE_DIR = join(process.cwd(), '.voz-cache');

const MAX_CHARS = 1500;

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

async function eleven(env: ElevenEnv, model: string, r: Role, clean: string, lang = 'es'): Promise<Buffer> {
  const v = ELEVEN[r];
  // prioridad: ELEVENLABS_VOZ_<PAPEL> de .env.local → la voz diseñada para ese idioma → la de serie
  const id = env.voices?.[r]?.trim() || designed(r, lang) || v.id;
  const file = join(CACHE_DIR, `${sha256(`${id}|${model}|${v.speed}|${v.stability}|${v.style}|${clean}`)}.mp3`);
  if (existsSync(file)) return readFileSync(file);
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
    const pollyReady = !!(keyId && secret);
    return { keyId, secret, region, engine, elKey, model, pollyReady, elevenReady: !!elKey, ready: pollyReady || !!elKey };
  };
  let elevenDownUntil = 0; // tras un fallo de ElevenLabs (sin créditos…), un rato solo con Polly
  const handler = async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (!req.url?.startsWith('/api/voz')) return next();
    const cfg = resolveEnv();
    if (req.method === 'GET') return sendJson(res, 200, { ok: cfg.ready, provider: cfg.elevenReady ? 'elevenlabs' : 'polly', engine: cfg.elevenReady ? cfg.model : cfg.engine, respaldo: cfg.elevenReady && cfg.pollyReady });
    if (req.method !== 'POST') return sendJson(res, 405, { error: 'método no permitido' });
    if (!cfg.ready) return sendJson(res, 503, { error: 'Faltan ELEVENLABS_API_KEY o AWS_ACCESS_KEY_ID y AWS_SECRET_ACCESS_KEY en las variables de entorno del servidor' });
    try {
      const { text, role, lang } = JSON.parse(await readBody(req)) as { text?: string; role?: string; lang?: string };
      const r = ROLES.find((x) => x === role);
      const clean = typeof text === 'string' ? text.replace(/\s+/g, ' ').trim().slice(0, MAX_CHARS) : '';
      if (!r || !clean) return sendJson(res, 400, { error: 'petición inválida' });
      let audio: Buffer | null = null;
      let fail = '';
      if (cfg.elevenReady && Date.now() >= elevenDownUntil) {
        try {
          audio = await eleven({ ...el, key: cfg.elKey }, cfg.model, r, clean, lang);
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
