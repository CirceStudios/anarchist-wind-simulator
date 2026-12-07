// ⛧ HITOS DE LA CRUZADA: los Dioses del Caos no están siempre a mano. Se manifiestan cuando el Rey logra una gesta
// (mundos, la primera victoria naval, la primera legión, un monumento…) y el Templo abre sus puertas durante unos
// turnos: audiencia, bendiciones y ofrendas. Luego vuelven a callar hasta la siguiente gesta.
import { galaxy, mineSys, ownerOf, save, type GState } from './estado';
import { fl } from './flotas';
import { gu } from './guerra';
import { obras } from './obras';

export interface Hito {
  id: string;
  title: string;
  text: string; // cómo lo cuentan (y lo que reciben los dioses)
  test: (g: GState, st: HitosState) => boolean;
}
export interface HitosState {
  got: string[]; // hitos ya alcanzados
  open: { id: string; until: number } | null; // audiencia abierta (el Templo, hasta el turno `until` incluido)
  greeted?: string; // audiencia en la que los dioses ya han hablado primero
  navalWins: number;
  navalSeen: string[];
}
/** Turnos que dura una audiencia (el turno del hito y el siguiente). */
export const AUDIENCE_TURNS = 2;

const worlds = (n: number) => (g: GState) => mineSys(g).length >= n;
export const HITOS: Hito[] = [
  { id: 'mundos_2', title: 'El primer mundo', text: 'El Rey ha plantado su bandera en un mundo más allá de Roca Negra.', test: worlds(2) },
  { id: 'legion', title: 'La primera legión', text: 'Una legión entera ha jurado la causa anarquista en los cuarteles de Roca Negra.', test: (g) => gu(g).legions.some((l) => l.recruited && !l.training) },
  { id: 'naval', title: 'Sangre en el vacío', text: 'La flota del Rey ha ganado su primera batalla naval.', test: (_g, st) => st.navalWins >= 1 },
  {
    id: 'xeno',
    title: 'Botín de un imperio',
    text: 'El Rey ha arrebatado su primer mundo a uno de los grandes imperios rivales.',
    test: (g) => mineSys(g).some((s) => ['imperio', 'tau', 'orkos'].includes(galaxy(g).byId[s.id].owner)),
  },
  { id: 'mundos_5', title: 'Cinco mundos', text: 'Cinco mundos obedecen ya al Rey Anarquista.', test: worlds(5) },
  { id: 'monumento', title: 'Piedra para un dios', text: 'El Rey ha levantado su primer monumento a un dios del Caos.', test: (g) => Object.entries(obras(g).sys).some(([id, o]) => o.monumento && ownerOf(g, id) === 'anarquia') },
  { id: 'naval_5', title: 'Señor del vacío', text: 'Cinco victorias navales: las rutas tiemblan al paso de su flota.', test: (_g, st) => st.navalWins >= 5 },
  { id: 'mundos_10', title: 'Diez mundos', text: 'Diez mundos: la Cruzada ya es un imperio.', test: worlds(10) },
  { id: 'mundos_20', title: 'Veinte mundos', text: 'Veinte mundos: los imperios rivales pronuncian su nombre con miedo.', test: worlds(20) },
  { id: 'mundos_35', title: 'La galaxia arde', text: 'Treinta y cinco mundos: la mitad del sector arde bajo la bandera negra.', test: worlds(35) },
];
export const hitoById = (id: string) => HITOS.find((h) => h.id === id);

export function hitos(g: GState): HitosState {
  const e = g as GState & { hitos?: HitosState };
  if (!e.hitos) {
    // cruzadas ya empezadas: lo logrado cuenta, sin audiencias atrasadas… salvo la última gesta, que abre una ahora
    const st: HitosState = { got: [], open: null, navalWins: 0, navalSeen: [] };
    countNaval(g, st);
    st.got = HITOS.filter((h) => h.test(g, st)).map((h) => h.id);
    if (st.got.length) st.open = { id: st.got.at(-1)!, until: g.turn + AUDIENCE_TURNS - 1 };
    e.hitos = st;
  }
  return e.hitos;
}
function countNaval(g: GState, st: HitosState) {
  for (const r of fl(g).naval ?? []) {
    if (st.navalSeen.includes(r.id)) continue;
    st.navalSeen = [...st.navalSeen, r.id].slice(-40);
    if (r.result?.winner === 'P') st.navalWins++;
  }
}

/** La audiencia abierta (o null si los dioses callan). */
export function audience(g: GState): (HitosState['open'] & { hito: Hito }) | null {
  const o = hitos(g).open;
  const h = o && o.until >= g.turn ? hitoById(o.id) : undefined;
  return o && h ? { ...o, hito: h } : null;
}

/** Comprueba las gestas (al acabar el turno, con ahead = 1 porque el turno aún no ha avanzado, y al volver de una batalla). */
export function hitosCheck(g: GState, ahead = 0): string[] {
  const st = hitos(g);
  const now = g.turn + ahead;
  if (st.open && st.open.until < now) st.open = null;
  countNaval(g, st);
  const fresh = HITOS.filter((h) => !st.got.includes(h.id) && h.test(g, st));
  if (!fresh.length) return [];
  st.got.push(...fresh.map((h) => h.id));
  const last = fresh.at(-1)!;
  st.open = { id: last.id, until: now + AUDIENCE_TURNS - 1 };
  st.greeted = undefined;
  return [
    ...fresh.map((h) => `🏆 Hito: ${h.title}. ${h.text}`),
    `⛧ Los Dioses del Caos se manifiestan: el Templo abre sus puertas durante ${AUDIENCE_TURNS} turnos (botón ⛧ arriba).`,
  ];
}
/** Igual que hitosCheck, pero guarda (para llamarlo fuera del fin de turno). */
export function hitosCheckNow(g: GState): string[] {
  const n = hitosCheck(g);
  if (n.length) save();
  return n;
}
/** Marca que los dioses ya saludaron en esta audiencia (para no repetir su entrada). */
export function markGreeted(g: GState) {
  const o = hitos(g).open;
  if (o) {
    hitos(g).greeted = o.id;
    save();
  }
}
