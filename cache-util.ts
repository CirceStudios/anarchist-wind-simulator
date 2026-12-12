// Mantenimiento de las cachés en disco (voces e ilustraciones): tamaño máximo, caducidad opcional y ficheros protegidos.
import { readdirSync, readFileSync, statSync, unlinkSync } from 'fs';
import { join } from 'path';

export interface LimiteCache {
  maxBytes: number; // 0 = sin tope
  maxAgeMs: number; // 0 = no caduca
  protegido?: (nombre: string) => boolean; // p. ej. ilustraciones que una partida aún enseña
  ahora?: number;
}

/** Borra por caducidad y, si aún sobra, lo más antiguo primero hasta caber. Devuelve los ficheros borrados. */
export function limpiarCache(dir: string, lim: LimiteCache): string[] {
  const ahora = lim.ahora ?? Date.now();
  let ficheros: { nombre: string; size: number; t: number }[];
  try {
    ficheros = readdirSync(dir).flatMap((nombre) => {
      try {
        const s = statSync(join(dir, nombre));
        return s.isFile() ? [{ nombre, size: s.size, t: s.mtimeMs }] : [];
      } catch {
        return [];
      }
    });
  } catch {
    return [];
  }
  const borrados: string[] = [];
  const quitar = (f: { nombre: string; size: number }) => {
    try {
      unlinkSync(join(dir, f.nombre));
      borrados.push(f.nombre);
      return true;
    } catch {
      return false;
    }
  };
  const libres = ficheros.filter((f) => !lim.protegido?.(f.nombre));
  let restante = ficheros.reduce((n, f) => n + f.size, 0);
  const vivos: typeof libres = [];
  for (const f of libres.sort((a, b) => a.t - b.t)) {
    if (lim.maxAgeMs && ahora - f.t > lim.maxAgeMs && quitar(f)) restante -= f.size;
    else vivos.push(f);
  }
  for (const f of vivos) {
    if (!lim.maxBytes || restante <= lim.maxBytes) break;
    if (quitar(f)) restante -= f.size;
  }
  return borrados;
}

/** Nombres de fichero `/api/imagen/<nombre>` que aparecen en los guardados (los JSON de `data/`, sin la propia caché). */
export function imagenesEnUso(dataDir: string): Set<string> {
  const usadas = new Set<string>();
  const visita = (d: string) => {
    let nombres: string[];
    try {
      nombres = readdirSync(d);
    } catch {
      return;
    }
    for (const n of nombres) {
      const p = join(d, n);
      try {
        if (statSync(p).isDirectory()) {
          if (n !== 'retratos') visita(p);
        } else if (n.endsWith('.json')) {
          for (const m of readFileSync(p, 'utf8').matchAll(/\/api\/imagen\/([a-z0-9_-]{1,60}\.(?:png|jpg|webp))/gi)) usadas.add(m[1]);
        }
      } catch {
        /* guardado ilegible: se ignora */
      }
    }
  };
  visita(dataDir);
  return usadas;
}

/** Ejecuta `f` como mucho una vez por intervalo. */
export function enRaras(f: () => void, cadaMs: number) {
  let ultimo = 0;
  return () => {
    const t = Date.now();
    if (t - ultimo < cadaMs) return;
    ultimo = t;
    try {
      f();
    } catch {
      /* el mantenimiento nunca rompe una petición */
    }
  };
}
