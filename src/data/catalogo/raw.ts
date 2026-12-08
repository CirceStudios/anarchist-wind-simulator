// Formato compacto en el que llegan las fichas de Wahapedia 11ª (una por línea en sm.ts / csm.ts). El conversor
// (catalogo.ts) las normaliza al modelo Ficha: así los datos quedan tal cual se leyeron y las correcciones viven en un sitio.

/** [nombre, 'R'|'M', alcance, ataques, habilidad, F, FP, daño, habilidades, reparto] */
export type RawArma = [string, 'R' | 'M', number, number | string, number | null, number, number, number | string, string[], string | number | { per: number; n?: number }];

/** [resumen, arma(s) que sustituye, armas que da, máximo, puntos] */
export type RawOpcion = [string, string | string[] | null, string[], string, number | null];

export interface RawFicha {
  id: string;
  name: string;
  url: string;
  role: string;
  sizes: [number, number][];
  base: number | [number, number] | null;
  M: number;
  T: number;
  Sv: number;
  inv: number | null;
  fnp: number | null;
  W: number;
  Ld: number;
  OC: number;
  kw: string[];
  abil: string[];
  leads?: string[] | null;
  w: RawArma[];
  opt?: RawOpcion[];
  ow?: RawArma[];
  rules: [string, string][];
}
