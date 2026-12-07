// Puente local hacia Amazon Polly: las voces del Cogitador, de Circe y del comandante rival.
// Las credenciales (AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY en .env.local) solo viven en el servidor de Vite:
// el navegador pide /api/voz con un papel ('cogitador' | 'circe' | 'rival') y recibe el MP3.
// La petición se firma con AWS Signature V4 a mano (sin dependencias).
import { createHash, createHmac } from 'crypto';
import type { IncomingMessage, ServerResponse } from 'http';
import type { Plugin } from 'vite';

export interface PollyEnv {
  keyId?: string;
  secret?: string;
  region?: string;
  engine?: string; // 'standard' (el más barato), 'neural' o 'generative' (la más natural; no en todas las regiones)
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

export function vozProxy(env: PollyEnv): Plugin {
  const ready = !!(env.keyId && env.secret);
  const region = env.region || 'eu-west-1';
  const engine: Engine = env.engine === 'neural' || env.engine === 'generative' ? env.engine : 'standard';
  const handler = async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (!req.url?.startsWith('/api/voz')) return next();
    if (req.method === 'GET') return sendJson(res, 200, { ok: ready, engine });
    if (req.method !== 'POST') return sendJson(res, 405, { error: 'método no permitido' });
    if (!ready) return sendJson(res, 503, { error: 'Faltan AWS_ACCESS_KEY_ID y AWS_SECRET_ACCESS_KEY en .env.local' });
    try {
      const { text, role } = JSON.parse(await readBody(req)) as { text?: string; role?: string };
      const r = ROLES.find((x) => x === role);
      const clean = typeof text === 'string' ? text.replace(/\s+/g, ' ').trim().slice(0, MAX_CHARS) : '';
      if (!r || !clean) return sendJson(res, 400, { error: 'petición inválida' });
      const v = VOICES[engine][r];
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
      const out = await fetch(`https://${host}${path}`, { method: 'POST', signal: ctrl.signal, headers: signedHeaders({ keyId: env.keyId!, secret: env.secret!, region }, host, path, body), body });
      clearTimeout(timer);
      if (!out.ok) {
        const msg = (await out.text()).slice(0, 300);
        return sendJson(res, 502, { error: `Polly ${out.status}: ${msg}` });
      }
      const audio = Buffer.from(await out.arrayBuffer());
      res.statusCode = 200;
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Cache-Control', 'no-store');
      res.end(audio);
    } catch (e) {
      sendJson(res, 500, { error: e instanceof Error ? e.message : 'error' });
    }
  };
  return { name: 'voz-proxy', configureServer: (server) => void server.middlewares.use(handler), configurePreviewServer: (server) => void server.middlewares.use(handler) };
}
