// 🎬 Vuelve a rodar una película (o varias) con el algoritmo de ahora: quita de la partida sus cuadros ya pintados
// (g.ilus: peli_<id>_*, escena_<id>) y su biblia y guion (g.cine[id]). Al abrirla de nuevo, el director la rueda entera otra vez
// (biblia, planta fija, planos maestros, revisor). Con --intro también se repintan los cuadros de las audiencias de la intro.
//   node scripts/repintar-pelicula.mjs [carpeta del juego] [id…] [--intro] [--todas]
// Sin id: la primera película. Antes de tocar nada, copia data/cruzada.json a «Warhammer 40k/respaldos-peliculas/».
// Sube rev para que una pestaña abierta con la partida vieja no la pise: después, F5 en el juego.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'fs';
import { join, resolve } from 'path';

const args = process.argv.slice(2);
const dir = resolve(args.find((a) => !a.startsWith('--') && a.includes('/')) ?? '.');
const ids = args.filter((a) => !a.startsWith('--') && !a.includes('/'));
const intro = args.includes('--intro');
const todas = args.includes('--todas');
const file = join(dir, 'data', 'cruzada.json');
const doc = JSON.parse(readFileSync(file, 'utf8'));
const g = doc.crusade;
if (!g) throw new Error(`No hay partida en ${file}`);
const escenas = g.bq?.escenas ?? [];
const pelis = Object.keys(g.cine ?? {});
const objetivo = todas ? [...new Set([...pelis, ...escenas.map((e) => e.id)])] : ids.length ? ids : [pelis[0] ?? escenas[0]?.id].filter(Boolean);
if (!objetivo.length && !intro) throw new Error('No hay películas que repintar');

const respaldo = join(dir, '..', 'respaldos-peliculas');
mkdirSync(respaldo, { recursive: true });
const copia = join(respaldo, `${new Date().toISOString().replace(/[:.]/g, '-')}-${dir.split('/').pop()}-cruzada.json`);
copyFileSync(file, copia);

let quitados = 0;
for (const k of Object.keys(g.ilus ?? {})) {
  const suya = objetivo.some((id) => k.startsWith(`peli_${id}_`) || k === `escena_${id}`);
  if (suya || (intro && k.startsWith('audience_v2_first-'))) delete g.ilus[k], quitados++;
}
for (const id of objetivo) if (g.cine) delete g.cine[id];
doc.rev = (doc.rev ?? 0) + 1;
delete doc.writeId;
doc.updated = Date.now();
writeFileSync(`${file}.tmp`, JSON.stringify(doc));
renameSync(`${file}.tmp`, file);
console.log(`Películas: ${objetivo.join(', ') || '—'}${intro ? ' + intro' : ''} · ${quitados} cuadros quitados · rev ${doc.rev}`);
console.log(`Respaldo: ${copia}`);
console.log('Ahora pulsa F5 en el juego y vuelve a abrir la película: se rodará de nuevo.');
