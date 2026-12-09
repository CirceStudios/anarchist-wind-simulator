// ⛧ HITOS DE LA CRUZADA: los Dioses del Caos no están siempre a mano. Se manifiestan cuando el Rey logra una gesta
// (mundos, la primera victoria naval, la primera legión, un monumento…) y el Templo abre sus puertas durante unos
// turnos: audiencia, bendiciones y ofrendas. Luego vuelven a callar hasta la siguiente gesta.
import { L } from '../../i18n';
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
const h = (id: string, titleEs: string, titleEn: string, textEs: string, textEn: string, test: (g: GState, st: HitosState) => boolean): Hito => ({
  id,
  get title() {
    return L(titleEs, titleEn);
  },
  get text() {
    return L(textEs, textEn);
  },
  test,
});
export const HITOS: Hito[] = [
  h('mundos_2', 'El primer mundo', 'The First World', 'El Rey ha plantado su bandera en un mundo más allá de Roca Negra.', 'The King has planted his banner on a world beyond Black Rock.', worlds(2)),
  h('legion', 'La primera legión', 'The First Legion', 'Una legión entera ha jurado la causa anarquista en los cuarteles de Roca Negra.', 'An entire legion has sworn the anarchist cause in the barracks of Black Rock.', (g) => gu(g).legions.some((l) => l.recruited && !l.training)),
  h('naval', 'Sangre en el vacío', 'Blood in the Void', 'La flota del Rey ha ganado su primera batalla naval.', "The King's fleet has won its first naval battle.", (_g, st) => st.navalWins >= 1),
  h(
    'xeno',
    'Botín de un imperio',
    'Spoils of an Empire',
    'El Rey ha arrebatado su primer mundo a uno de los grandes imperios rivales.',
    'The King has seized his first world from one of the great rival empires.',
    (g) => mineSys(g).some((s) => ['imperio', 'tau', 'orkos'].includes(galaxy(g).byId[s.id].owner)),
  ),
  h('mundos_5', 'Cinco mundos', 'Five Worlds', 'Cinco mundos obedecen ya al Rey Anarquista.', 'Five worlds now obey the Anarchist King.', worlds(5)),
  h(
    'monumento',
    'Piedra para un dios',
    'Stone for a God',
    'El Rey ha levantado su primer monumento a un dios del Caos.',
    'The King has raised his first monument to a Chaos god.',
    (g) => Object.entries(obras(g).sys).some(([id, o]) => o.monumento && ownerOf(g, id) === 'anarquia'),
  ),
  h('naval_5', 'Señor del vacío', 'Lord of the Void', 'Cinco victorias navales: las rutas tiemblan al paso de su flota.', 'Five naval victories: the lanes tremble at the passing of his fleet.', (_g, st) => st.navalWins >= 5),
  h('mundos_10', 'Diez mundos', 'Ten Worlds', 'Diez mundos: la Cruzada ya es un imperio.', 'Ten worlds: the Crusade is now an empire.', worlds(10)),
  h('mundos_20', 'Veinte mundos', 'Twenty Worlds', 'Veinte mundos: los imperios rivales pronuncian su nombre con miedo.', 'Twenty worlds: the rival empires whisper his name in fear.', worlds(20)),
  h('mundos_35', 'La galaxia arde', 'The Galaxy Burns', 'Treinta y cinco mundos: la mitad del sector arde bajo la bandera negra.', 'Thirty-five worlds: half the sector burns beneath the black banner.', worlds(35)),
];
export const hitoById = (id: string) => HITOS.find((x) => x.id === id);

export function hitos(g: GState): HitosState {
  const e = g as GState & { hitos?: HitosState };
  if (!e.hitos) {
    // cruzadas ya empezadas: lo logrado cuenta, sin audiencias atrasadas… salvo la última gesta, que abre una ahora
    const st: HitosState = { got: [], open: null, navalWins: 0, navalSeen: [] };
    countNaval(g, st);
    st.got = HITOS.filter((x) => x.test(g, st)).map((x) => x.id);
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
  const x = o && o.until >= g.turn ? hitoById(o.id) : undefined;
  return o && x ? { ...o, hito: x } : null;
}

/** Comprueba las gestas (al acabar el turno, con ahead = 1 porque el turno aún no ha avanzado, y al volver de una batalla). */
export function hitosCheck(g: GState, ahead = 0): string[] {
  const st = hitos(g);
  const now = g.turn + ahead;
  if (st.open && st.open.until < now) st.open = null;
  countNaval(g, st);
  const fresh = HITOS.filter((x) => !st.got.includes(x.id) && x.test(g, st));
  if (!fresh.length) return [];
  st.got.push(...fresh.map((x) => x.id));
  const last = fresh.at(-1)!;
  st.open = { id: last.id, until: now + AUDIENCE_TURNS - 1 };
  st.greeted = undefined;
  return [
    ...fresh.map((x) => L(`🏆 Hito: ${x.title}. ${x.text}`, `🏆 Milestone: ${x.title}. ${x.text}`)),
    L(
      `⛧ Los Dioses del Caos se manifiestan: el Templo abre sus puertas durante ${AUDIENCE_TURNS} turnos (botón ⛧ arriba).`,
      `⛧ The Chaos Gods manifest: the Temple opens its doors for ${AUDIENCE_TURNS} turns (⛧ button above).`,
    ),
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
