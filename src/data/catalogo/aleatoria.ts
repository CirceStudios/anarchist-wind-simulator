// Creador de ejércitos, fase F: listas aleatorias válidas (con semilla) para las baterías de equilibrio motor contra
// motor. Cada lista lleva un Señor de la Guerra, personajes unidos cuando pueden, equipo al azar y apura los puntos.
import { CATALOGO, cuantas, fichasDe, validarEquipo } from './catalogo';
import { DESTACAMENTOS, destacamento, FORMATOS, maxCopias, mejoras, puedeLlevar, puntosLista, validarLista, type Formato, type Lista, type UnidadLista } from './listas';
import type { Eleccion, Faccion, Ficha } from './tipos';
import { L } from '../../i18n';

/** Generador pseudoaleatorio con semilla (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = <T>(r: () => number, xs: T[]): T => xs[Math.floor(r() * xs.length)];

function equipoAlAzar(r: () => number, f: Ficha, models: number): Eleccion[] {
  const picks: Eleccion[] = [];
  for (const c of f.options?.choices ?? []) {
    const max = cuantas(c.max, models);
    if (max < 1 || r() < 0.5) continue;
    const one = (c.pick ?? 'one') === 'one';
    picks.push({ option: c.id, ...(one ? { weapon: pick(r, c.gives) } : {}), models: 1 + Math.floor(r() * max) });
    if (validarEquipo(f, models, picks).length) picks.pop();
  }
  return picks;
}

/** Una lista válida al azar (reintenta hasta 40 veces; si no, null). */
export function listaAleatoria(faction: Faccion, seed: number, formato: Formato = 1000): Lista | null {
  const r = rng(seed);
  for (let intento = 0; intento < 40; intento++) {
    const dets = [pick(r, DESTACAMENTOS[faction])];
    // a veces, un segundo destacamento si cabe en el límite de DP
    const otro = pick(r, DESTACAMENTOS[faction]);
    if (r() < 0.4 && otro !== dets[0] && destacamento(faction, dets[0])!.dp + destacamento(faction, otro)!.dp <= FORMATOS[formato].dp) dets.push(otro);
    const l: Lista = { id: `azar_${faction}_${seed}`, name: L(`Al azar ${seed}`, `Random ${seed}`), faction, format: formato, detachments: dets, units: [] };
    const fichas = fichasDe(faction);
    const chars = fichas.filter((f) => f.keywords.includes('CHARACTER'));
    const tropa = fichas.filter((f) => !f.keywords.includes('CHARACTER'));
    let n = 0;
    const add = (f: Ficha, extra: Partial<UnidadLista> = {}) => {
      const sizes = f.sizes.filter((s) => puntosLista(l) + s.points <= formato);
      if (!sizes.length || l.units.filter((u) => u.ficha === f.id).length >= maxCopias(f, formato)) return null;
      const size = pick(r, sizes);
      const u: UnidadLista = { uid: `u${n++}`, ficha: f.id, models: size.models, picks: equipoAlAzar(r, f, size.models), ...extra };
      l.units.push(u);
      if (puntosLista(l) > formato) {
        u.picks = [];
        if (puntosLista(l) > formato) {
          l.units.pop();
          return null;
        }
      }
      return u;
    };
    add(pick(r, chars), { warlord: true });
    // tropa hasta que no quepa nada (con algún personaje más de vez en cuando)
    for (let k = 0; k < 60 * (formato / 1000); k++) {
      const f = r() < 0.15 ? pick(r, chars) : pick(r, tropa);
      add(f);
      if (formato - puntosLista(l) < 45) break;
    }
    // personajes unidos: a una unidad de su ficha con hueco libre
    const usados = new Set<string>();
    for (const u of l.units) {
      const f = CATALOGO[u.ficha];
      if (!f.leads) continue;
      const kind = f.abilities.includes('SUPPORT') ? 'S' : 'L';
      const hosts = l.units.filter((h) => h !== u && !h.joins && f.leads!.includes(h.ficha) && !usados.has(h.uid + kind));
      if (hosts.length && r() < 0.85) {
        const h = pick(r, hosts);
        u.joins = h.uid;
        usados.add(h.uid + kind);
      }
    }
    // los personajes que hacen de anfitrión no pueden unirse a otro
    for (const u of l.units) if (u.joins && l.units.some((x) => x.joins === u.uid)) delete u.joins;
    // una mejora si cabe
    const ms = mejoras(faction, dets);
    const portador = l.units.find((u) => ms.some((m) => puedeLlevar(CATALOGO[u.ficha], m)));
    if (portador && r() < 0.6) {
      const m = pick(
        r,
        ms.filter((x) => puedeLlevar(CATALOGO[portador.ficha], x)),
      );
      portador.enhancement = m.id;
      if (puntosLista(l) > formato) delete portador.enhancement;
    }
    if (l.units.length >= 3 && !validarLista(l).length) return l;
  }
  return null;
}
