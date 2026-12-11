// 🏫 LA ESCUELA Y SUS FRUTOS (estado ligero, sin dependencias pesadas: lo lee la economía).
// En el Anarquismo nadie posee las empresas: cada edificio lo gestiona su asamblea de trabajadores y es de todos.
// Las escuelas crían talento; quien destaca y fue impulsado desde pequeño acaba presentándose a la Asamblea como
// ciudadano ilustre (un personaje con IA: ciudadanos.ts). Y los discursos del Rey por la causa, si convencen a la
// sala, levantan la producción unas jornadas (la arenga).
import type { GState } from './estado';

/** A qué se dedica: decide en qué ayuda a su mundo. */
export type Familia = 'arte' | 'cuidado' | 'oficio' | 'ciencia' | 'mando';
export interface Ciudadano {
  id: string;
  nombre: string;
  fem: boolean;
  oficio: string; // «cineasta», «escultora», «general»…
  familia: Familia;
  sys: string; // el mundo donde se crio (su escuela)
  cuerpo: string; // nombre del planeta de su escuela
  desde: number; // jornada en que se presentó a la Asamblea
  bio: string;
  caracter: string;
  saludo: string; // cómo da los buenos días
  aspecto?: string; // su físico, en inglés, para pintar el retrato
  retrato?: string; // URL del retrato pintado (Gemini, /api/imagen)
  chat: { who: 'rey' | 'yo'; text: string; turn: number }[];
}
export interface EscuelaSt {
  semilla: number; // talento acumulado por las escuelas (cada 10, alguien destaca)
  turn: number; // última jornada contada
  pendiente?: { sys: string; turn: number }; // alguien destaca: se presentará en cuanto el narrador lo cuente
  ciudadanos: Ciudadano[];
  arenga?: { hasta: number; pct: number; turn: number }; // el último discurso que convenció a la sala
}
export const escuelaSt = (g: GState): EscuelaSt => ((g as GState & { escuela?: EscuelaSt }).escuela ??= { semilla: 0, turn: g.turn, ciudadanos: [] });
export const UMBRAL_TALENTO = 10;

/** Moral que dan los ciudadanos ilustres a su mundo (arte y cuidados: +1 cada uno; los de mando, también: orgullo). */
export const moralCiudadanos = (g: GState, sys: string) =>
  ((g as GState & { escuela?: EscuelaSt }).escuela?.ciudadanos ?? []).filter((c) => c.sys === sys && (c.familia === 'arte' || c.familia === 'cuidado' || c.familia === 'mando')).length;
/** Producción extra de su mundo por ingenieras, arquitectos, agrónomas y científicos (+4 % cada uno). */
export const prodCiudadanos = (g: GState, sys: string) =>
  0.04 * ((g as GState & { escuela?: EscuelaSt }).escuela?.ciudadanos ?? []).filter((c) => c.sys === sys && (c.familia === 'oficio' || c.familia === 'ciencia')).length;
/** La arenga: +3 % de producción por punto de Respeto ganado con un discurso, durante 3 jornadas. */
export const arengaPct = (g: GState) => {
  const a = (g as GState & { escuela?: EscuelaSt }).escuela?.arenga;
  return a && g.turn <= a.hasta ? a.pct : 0;
};
