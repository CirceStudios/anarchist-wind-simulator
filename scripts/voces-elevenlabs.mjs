// Diseño de voces con ElevenLabs (Voice Design) a partir de scripts/voces.json.
//
//   node scripts/voces-elevenlabs.mjs muestras [papel ...] [--lang es|en]
//     Pide 3 muestras de cada voz y las guarda en «Diseño/Muestras de voz/<papel>-<idioma>-<n>.mp3».
//     No crea nada en la cuenta. Se puede relanzar: salta lo que ya existe (con --otra-vez lo repite).
//
//   node scripts/voces-elevenlabs.mjs guardar cogitador-es=2 cogitador-en=1 circe-es=cogitador-es-3 ...
//     Guarda en la cuenta la muestra elegida de cada voz y anota su voice_id en scripts/voces-elegidas.json.
//
// La clave se lee de ELEVENLABS_API_KEY (entorno o .env.local) y nunca se imprime.
import fs from 'node:fs';
import path from 'node:path';
import { escribirAtomico, parseSeleccion } from './medios-util.mjs';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'Diseño', 'Muestras de voz');
const MUESTRAS = path.join(OUT, 'muestras.json');
const ELEGIDAS = path.join(ROOT, 'scripts', 'voces-elegidas.json');
const API = 'https://api.elevenlabs.io/v1';
const POR_VOZ = 3;

function clave() {
  if (process.env.ELEVENLABS_API_KEY?.trim()) return process.env.ELEVENLABS_API_KEY.trim();
  try {
    const m = fs.readFileSync(path.join(ROOT, '.env.local'), 'utf8').match(/^\s*ELEVENLABS_API_KEY\s*=\s*["']?([^"'\s#]+)/m);
    if (m) return m[1];
  } catch {}
  console.error('Falta ELEVENLABS_API_KEY en .env.local.');
  process.exit(1);
}
const KEY = clave();
const leer = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const escribir = (f, v) => escribirAtomico(f, JSON.stringify(v, null, 2) + '\n');

async function post(ruta, body) {
  for (let intento = 0; intento < 4; intento++) {
    const r = await fetch(`${API}${ruta}`, { method: 'POST', headers: { 'xi-api-key': KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (r.ok) return r.json();
    const txt = (await r.text()).slice(0, 400);
    if ((r.status === 409 || r.status === 429 || r.status >= 500) && intento < 3) { await new Promise((ok) => setTimeout(ok, 3000 * (intento + 1))); continue; }
    throw new Error(`${r.status} ${txt}`);
  }
}

const voces = leer(path.join(ROOT, 'scripts', 'voces.json'), []);
const [orden, ...resto] = process.argv.slice(2);

if (orden === 'muestras') {
  const li = resto.indexOf('--lang');
  const langs = li >= 0 ? [resto[li + 1]] : ['es', 'en'];
  const otraVez = resto.includes('--otra-vez');
  const papeles = resto.filter((x, i) => !x.startsWith('--') && resto[i - 1] !== '--lang');
  fs.mkdirSync(OUT, { recursive: true });
  const reg = leer(MUESTRAS, {});
  for (const v of voces.filter((x) => !papeles.length || papeles.includes(x.papel))) {
    for (const lang of langs) {
      const k = `${v.papel}-${lang}`;
      if (!otraVez && reg[k]?.length >= POR_VOZ) { console.log(`· ${k}: ya está`); continue; }
      reg[k] = [];
      try {
        for (let vuelta = 0; reg[k].length < POR_VOZ && vuelta < POR_VOZ; vuelta++) {
          const res = await post('/text-to-voice/design?output_format=mp3_44100_128', { voice_description: v[lang].descripcion, text: v[lang].texto, model_id: 'eleven_multilingual_ttv_v2' });
          for (const p of res.previews ?? []) {
            if (reg[k].length >= POR_VOZ) break;
            const n = reg[k].length + 1;
            fs.writeFileSync(path.join(OUT, `${k}-${n}.mp3`), Buffer.from(p.audio_base_64, 'base64'));
            reg[k].push({ n, generated_voice_id: p.generated_voice_id, segundos: p.duration_secs });
          }
        }
        console.log(`✓ ${k}: ${reg[k].length} muestras`);
      } catch (e) {
        console.error(`✗ ${k}: ${e.message}`);
        if (/40[13]/.test(e.message)) { escribir(MUESTRAS, reg); process.exit(1); }
      }
      escribir(MUESTRAS, reg);
    }
  }
} else if (orden === 'guardar') {
  const reg = leer(MUESTRAS, {});
  const eleg = leer(ELEGIDAS, {});
  // primero se comprueba toda la selección: nada se crea en ElevenLabs si algún argumento o muestra no existe
  const plan = [];
  const errores = [];
  for (const par of resto) {
    try {
      const s = parseSeleccion(par);
      const v = voces.find((x) => x.papel === s.papel);
      if (!v) throw new Error(`«${par}»: no hay un papel «${s.papel}»`);
      const m = reg[s.src]?.find((x) => x.n === s.n);
      if (!m) throw new Error(`«${par}»: no existe la muestra ${s.src}-${s.n}`);
      plan.push({ par, ...s, v, m });
    } catch (e) {
      errores.push(e.message);
    }
  }
  if (errores.length || !plan.length) {
    for (const e of errores) console.error(`✗ ${e}`);
    if (!plan.length && !errores.length) console.error('✗ no se indicó ninguna selección');
    process.exit(1);
  }
  let fallos = 0;
  for (const { k, papel, lang, src, n, v, m } of plan) {
    try {
      const res = await post('/text-to-voice', {
        voice_name: `Anarchist Wind · ${v.nombre} (${lang.toUpperCase()})`,
        voice_description: v[lang].descripcion.slice(0, 1000),
        generated_voice_id: m.generated_voice_id,
        labels: { juego: 'anarchist-wind', papel, idioma: lang },
      });
      eleg[papel] = { ...eleg[papel], [lang]: res.voice_id };
      escribir(ELEGIDAS, eleg);
      console.log(`✓ ${k} guardada (muestra ${src}-${n})`);
    } catch (e) {
      fallos++;
      console.error(`✗ ${k}: ${e.message}`);
    }
  }
  if (fallos) process.exit(1);
} else {
  console.log('Uso: node scripts/voces-elevenlabs.mjs muestras [papel ...] [--lang es|en] [--otra-vez]\n     node scripts/voces-elevenlabs.mjs guardar papel-idioma=n ...');
}
