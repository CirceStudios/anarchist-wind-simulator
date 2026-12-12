// Guardia de acceso para el servidor de Vite (desarrollo y preview): por defecto solo atiende a la propia máquina.
// - Host: solo localhost, direcciones IP y los nombres de AW_ALLOWED_HOSTS (evita el «DNS rebinding»).
// - Origen: las peticiones que escriben (POST, PUT, DELETE…) a /api/ solo valen desde la propia página.
// - LAN (AW_LAN=1): exige un token (AW_TOKEN o uno aleatorio que se imprime al arrancar) por cookie, cabecera x-aw-token o
//   ?aw_token=. Es un único «jugador de confianza»: el token no separa partidas entre personas.
// - Servicios de pago (/api/cogitador, /api/voz, /api/imagen): tope de peticiones por minuto y de concurrencia por cliente.
import { randomBytes, timingSafeEqual } from 'crypto';
import type { IncomingMessage, ServerResponse } from 'http';
import type { Plugin } from 'vite';

export interface GuardiaConfig {
  lan: boolean;
  token?: string;
  hosts: string[];
  porMinuto: number;
  concurrentes: number;
  ahora?: () => number;
}

const PAGO = ['/api/cogitador', '/api/voz', '/api/imagen'];
const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

const iguales = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
const nombreDe = (host: string) => host.replace(/:\d+$/, '').toLowerCase();
const esIp = (h: string) => /^\d{1,3}(\.\d{1,3}){3}$/.test(h) || h.startsWith('[');
const cookie = (req: IncomingMessage, k: string) => req.headers.cookie?.split(/;\s*/).find((c) => c.startsWith(`${k}=`))?.slice(k.length + 1);
const loopbackIp = (a?: string) => a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1';

export function crearGuardia(cfg: GuardiaConfig) {
  const ahora = cfg.ahora ?? Date.now;
  const marcas = new Map<string, number[]>();
  const enCurso = new Map<string, number>();
  const hosts = new Set(cfg.hosts.map((h) => h.toLowerCase()));
  const negar = (res: ServerResponse, code: number, msg: string, extra: Record<string, string> = {}) => {
    res.statusCode = code;
    for (const [k, v] of Object.entries(extra)) res.setHeader(k, v);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: msg }));
  };
  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const host = req.headers.host ?? '';
    const nombre = nombreDe(host);
    if (!LOOPBACK.has(nombre) && !esIp(nombre) && !hosts.has(nombre)) return negar(res, 403, 'host not allowed');
    const url = new URL(req.url ?? '/', 'http://x');
    const api = url.pathname.startsWith('/api/');
    const escribe = !['GET', 'HEAD', 'OPTIONS'].includes(req.method ?? 'GET');
    const origen = req.headers.origin;
    if (api && escribe && origen) {
      let oh = '';
      try {
        oh = new URL(origen).host;
      } catch {
        /* origen ilegible */
      }
      if (oh.toLowerCase() !== host.toLowerCase()) return negar(res, 403, 'cross-origin write refused');
    }
    let cliente = req.socket?.remoteAddress ?? 'desconocido';
    if (cfg.lan && cfg.token && !loopbackIp(req.socket?.remoteAddress)) {
      const dado = url.searchParams.get('aw_token');
      if (dado && iguales(dado, cfg.token)) {
        url.searchParams.delete('aw_token');
        res.statusCode = 302;
        res.setHeader('Set-Cookie', `aw-token=${cfg.token}; HttpOnly; SameSite=Strict; Path=/`);
        res.setHeader('Location', url.pathname + url.search);
        return void res.end();
      }
      const t = cookie(req, 'aw-token') ?? (typeof req.headers['x-aw-token'] === 'string' ? req.headers['x-aw-token'] : '');
      if (!t || !iguales(t, cfg.token)) return negar(res, 401, 'token required');
      cliente = `token:${cfg.token}|${cliente}`;
    }
    const ruta = PAGO.find((p) => url.pathname.startsWith(p));
    if (ruta && req.method === 'POST') {
      const k = `${ruta}|${cliente}`;
      const t = ahora();
      const recientes = (marcas.get(k) ?? []).filter((x) => t - x < 60_000);
      if (recientes.length >= cfg.porMinuto) return negar(res, 429, 'rate limit', { 'Retry-After': String(Math.max(1, Math.ceil((60_000 - (t - recientes[0])) / 1000))) });
      if ((enCurso.get(k) ?? 0) >= cfg.concurrentes) return negar(res, 429, 'too many concurrent requests', { 'Retry-After': '2' });
      recientes.push(t);
      marcas.set(k, recientes);
      enCurso.set(k, (enCurso.get(k) ?? 0) + 1);
      let libre = false;
      const soltar = () => {
        if (libre) return;
        libre = true;
        enCurso.set(k, Math.max(0, (enCurso.get(k) ?? 1) - 1));
      };
      res.on('close', soltar);
      res.on('finish', soltar);
    }
    next();
  };
}

export function accesoProxy(env: Record<string, string | undefined> = process.env): Plugin {
  const lan = env.AW_LAN === '1';
  const token = lan ? env.AW_TOKEN?.trim() || randomBytes(16).toString('hex') : undefined;
  const guardia = crearGuardia({
    lan,
    token,
    hosts: (env.AW_ALLOWED_HOSTS ?? '').split(',').map((h) => h.trim()).filter(Boolean),
    porMinuto: Number(env.AW_LIMIT_PER_MIN) || 300,
    concurrentes: Number(env.AW_MAX_CONCURRENT) || 16,
  });
  const aviso = () => {
    if (lan) console.log(`[acceso] modo LAN: abre /?aw_token=${token} desde el otro dispositivo (una sola vez).`);
    else console.log('[acceso] solo local (127.0.0.1). Para la red: npm run dev:lan');
  };
  return {
    name: 'acceso-proxy',
    configureServer(server) {
      aviso();
      server.middlewares.use(guardia);
    },
    configurePreviewServer(server) {
      aviso();
      server.middlewares.use(guardia);
    },
  };
}
