// 🔊 Genera la batería de efectos con ElevenLabs (texto → efecto de sonido).
//   node scripts/sfx-elevenlabs.mjs            genera lo que falte de scripts/sfx.json
//   node scripts/sfx-elevenlabs.mjs bolter ... solo esas claves
//   --otra-vez                                 rehace aunque existan
// La clave se lee de ELEVENLABS_API_KEY o de .env.local (nunca se imprime).
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { escribirAtomico, indiceDeCarpeta } from './medios-util.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'sfx');
const key =
  process.env.ELEVENLABS_API_KEY?.trim() ||
  (existsSync(join(ROOT, '.env.local')) ? (readFileSync(join(ROOT, '.env.local'), 'utf8').match(/^ELEVENLABS_API_KEY=(.*)$/m)?.[1] ?? '').trim().replace(/^['"]|['"]$/g, '') : '');
if (!key) {
  console.error('Falta ELEVENLABS_API_KEY (en el entorno o en .env.local).');
  process.exit(1);
}
const cat = JSON.parse(readFileSync(join(ROOT, 'scripts', 'sfx.json'), 'utf8'));
const args = process.argv.slice(2);
const again = args.includes('--otra-vez');
const only = args.filter((a) => !a.startsWith('--'));
mkdirSync(OUT, { recursive: true });

async function gen(p, d, loop) {
  for (let tries = 0; tries < 3; tries++) {
    const r = await fetch('https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128', {
      method: 'POST',
      headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(90_000),
      body: JSON.stringify({ text: p, duration_seconds: d, prompt_influence: 0.55, ...(loop ? { loop: true } : {}) }),
    });
    if (r.ok) return Buffer.from(await r.arrayBuffer());
    const t = (await r.text()).slice(0, 200);
    if (r.status === 401 || r.status === 402) throw new Error(`ElevenLabs ${r.status}: ${t}`);
    console.warn(`  reintento (${r.status}): ${t}`);
    await new Promise((ok) => setTimeout(ok, 2000 * (tries + 1)));
  }
  throw new Error('demasiados fallos');
}

let fallos = 0;
for (const [k, v] of Object.entries(cat)) {
  if (k === '_' || (only.length && !only.includes(k))) continue;
  for (let i = 1; i <= v.n; i++) {
    const file = join(OUT, `${k}-${i}.mp3`);
    if (existsSync(file) && !again) continue;
    // cada variante pide lo mismo con un matiz distinto, para que no salgan clónicas
    const tweak = ['', ', variation with a different rhythm', ', slightly heavier and more distant', ', sharper and more aggressive', ', with a longer tail'][(i - 1) % 5];
    try {
      escribirAtomico(file, await gen(v.p + tweak, v.d, v.loop));
      console.log(`✓ ${k}-${i}`);
    } catch (e) {
      console.error(`✗ ${k}-${i}: ${e.message}`);
      fallos++;
      if (/40[12]/.test(e.message)) (escribirAtomico(join(OUT, 'index.json'), JSON.stringify(indiceDeCarpeta(OUT), null, 1)), process.exit(1));
    }
  }
}
// índice: las variantes que existen de verdad (un hueco intermedio no se elige)
const idx = indiceDeCarpeta(OUT);
escribirAtomico(join(OUT, 'index.json'), JSON.stringify(idx, null, 1));
console.log(`Índice: ${Object.keys(idx).length} efectos.`);
// lote incompleto: salida distinta de cero (aunque lo generado se haya conservado)
const faltan = Object.entries(cat).filter(([k, v]) => k !== '_' && (!only.length || only.includes(k)) && Array.from({ length: v.n }, (_, i) => i + 1).some((n) => !idx[k]?.includes(n)));
if (fallos || faltan.length) {
  console.error(`Lote incompleto: ${fallos} fallos${faltan.length ? `; faltan variantes de ${faltan.map(([k]) => k).join(', ')}` : ''}.`);
  process.exit(1);
}
