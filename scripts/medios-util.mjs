// Utilidades de los scripts que generan medios (efectos, voces): lo que se escribe es atómico y lo que se elige, comprobado antes.
import { readdirSync, renameSync, writeFileSync } from 'node:fs';

/** Escribe en un temporal y lo renombra: un corte a medias no deja un archivo roto. */
export function escribirAtomico(destino, contenido) {
  const tmp = `${destino}.${process.pid}.tmp`;
  writeFileSync(tmp, contenido);
  renameSync(tmp, destino);
}

/** Índice de variantes que existen de verdad: { efecto: [1, 3] } (no «hasta el mayor número»). */
export function indiceDeVariantes(nombres) {
  const idx = {};
  for (const f of nombres) {
    const m = f.match(/^(.+)-(\d+)\.mp3$/);
    if (m) (idx[m[1]] ??= []).push(Number(m[2]));
  }
  for (const k of Object.keys(idx)) idx[k].sort((a, b) => a - b);
  return Object.fromEntries(Object.entries(idx).sort(([a], [b]) => a.localeCompare(b)));
}
export const indiceDeCarpeta = (dir) => indiceDeVariantes(readdirSync(dir));

/** «papel-idioma=n» o «papel-idioma=otro-idioma-n». Lanza con un mensaje claro si el argumento no vale. */
export function parseSeleccion(par) {
  const i = par.indexOf('=');
  if (i < 0) throw new Error(`«${par}»: falta «=» (formato papel-idioma=n)`);
  const k = par.slice(0, i);
  const sel = par.slice(i + 1);
  const ms = sel.match(/^(?:(\w+-\w+)-)?(\d+)$/);
  if (!ms) throw new Error(`«${par}»: la muestra debe ser n o papel-idioma-n`);
  const [papel, lang, ...sobra] = k.split('-');
  if (!papel || !['es', 'en'].includes(lang) || sobra.length) throw new Error(`«${par}»: la clave debe ser papel-es o papel-en`);
  return { k, papel, lang, src: ms[1] ?? k, n: Number(ms[2]) };
}
