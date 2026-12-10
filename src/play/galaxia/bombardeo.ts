// ☄ BOMBARDEO ORBITAL (Turbotecnología, Guerra II): una flota de guerra parada sobre un sistema enemigo o un nido
// pirata machaca la guarnición desde la órbita, −1 por turno (nunca por debajo de 1: el asalto sigue haciendo falta).
// Solo con la órbita dominada (ninguna patrulla hostil más fuerte que tu flota) y, contra una facción, en guerra.
// Bombardear a una facción sube la Amenaza y le agria el ánimo.
import { L } from '../../i18n';
import { galaxy, garrisonOf, gstate, ownerOf, save, type GState } from './estado';
import { armada, fl, fleetById, type Fleet } from './flotas';
import { atPeace, dip } from './diplomacia';
import { lockReason } from './tecnologia';

export const BOMBARD_MIN = 4; // Armada mínima para bombardear
type Bomb = Fleet & { bomb?: string };
export const bombingAt = (f: Fleet) => (f as Bomb).bomb;
const hostileHere = (g: GState, sys: string, pw: number) => fl(g).patrols.some((p) => p.at === sys && !p.civil && p.str > pw && (p.fac === 'piratas' || p.fac === 'libre' || !atPeace(p.fac, g)));

export function bombardBlock(g: GState, f: Fleet): string | null {
  const lock = lockReason(g, 'nuevo:bombardeo');
  if (lock) return lock;
  if (f.prog) return L('Está en mitad de una ruta.', 'It is mid-lane.');
  const own = ownerOf(g, f.at);
  if (own === 'anarquia' || own === 'llama') return L('No vas a bombardear a los tuyos.', 'You will not bomb your own.');
  if (garrisonOf(g, f.at) <= 1) return L('No queda guarnición que machacar: ya puedes asaltar.', 'No garrison left to pound: you can assault now.');
  if (own !== 'libre' && atPeace(own, g)) return L('Solo contra una facción con la que estás en guerra.', 'Only against a faction you are at war with.');
  if (armada(f) < BOMBARD_MIN) return L(`Hace falta una Armada de ${BOMBARD_MIN} o más.`, `Requires Fleet Power ${BOMBARD_MIN} or more.`);
  if (hostileHere(g, f.at, armada(f))) return L('La órbita no es tuya: hay una flota hostil más fuerte en el sistema.', 'You do not hold the orbit: a stronger hostile fleet is here.');
  return null;
}
export function toggleBombard(id: string): string | null {
  const g = gstate();
  const f = g && (fleetById(g, id) as Bomb | undefined);
  if (!g || !f) return L('Esa flota ya no existe.', 'That fleet no longer exists.');
  if (f.bomb) {
    f.bomb = undefined;
    save();
    return null;
  }
  const why = bombardBlock(g, f);
  if (why) return why;
  f.bomb = f.at;
  f.path = [];
  f.convoy = undefined;
  save();
  return null;
}
/** Fin de turno (tras mover las flotas): cada flota que sigue sobre su objetivo lo machaca. */
export function bombardTurn(g: GState): string[] {
  const notes: string[] = [];
  const gal = galaxy(g);
  for (const f0 of fl(g).fleets) {
    const f = f0 as Bomb;
    if (!f.bomb) continue;
    const name = gal.byId[f.bomb]?.name ?? f.bomb;
    // se ha ido, o ya no puede: deja de bombardear
    if (f.at !== f.bomb || f.prog || f.path.length) {
      f.bomb = undefined;
      continue;
    }
    if (hostileHere(g, f.at, armada(f)) || armada(f) < BOMBARD_MIN) {
      notes.push(L(`☄ ${f.name} no puede bombardear ${name} este turno: no domina la órbita.`, `☄ ${f.name} cannot bombard ${name} this turn: it does not hold the orbit.`));
      continue;
    }
    const gar = garrisonOf(g, f.at);
    const own = ownerOf(g, f.at);
    if (gar <= 1) {
      f.bomb = undefined;
      notes.push(L(`☄ La guarnición de ${name} está hecha trizas (1): ${f.name} cesa el fuego. Es el momento de asaltar.`, `☄ ${name}’s garrison is in tatters (1): ${f.name} ceases fire. Time to assault.`));
      continue;
    }
    g.garrison[f.at] = gar - 1;
    if (own !== 'libre') {
      g.threat += 1;
      const rel = dip(g).rel[own as 'imperio' | 'tau' | 'orkos'];
      if (rel) rel.att = Math.max(-100, rel.att - 2);
    }
    notes.push(
      L(
        `☄ ${f.name} bombardea ${name} desde la órbita: guarnición ${gar} → ${gar - 1}.${own !== 'libre' ? ' (+1 Amenaza)' : ''}`,
        `☄ ${f.name} bombards ${name} from orbit: garrison ${gar} → ${gar - 1}.${own !== 'libre' ? ' (+1 Threat)' : ''}`,
      ),
    );
  }
  return notes;
}
