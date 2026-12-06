// 📜 PRIMEROS PASOS (fase H): el tutorial jugable de la Gran Cruzada. Diez metas que enseñan cada sistema del juego,
// cada una con su recompensa. Se comprueban mirando el estado (no hay que «activarlas»).
import { galaxy, log, ownerOf, save, type GRes, type GState } from './estado';
import { ECO, x100 } from './escala';
import { eco } from './economia';
import { fl, shipCount } from './flotas';
import { emp } from './empireo';
import { dip } from './diplomacia';
import { obras } from './obras';

type Bag = Partial<Record<GRes, number>>;
export interface Paso {
  id: string;
  title: string;
  how: string;
  done: (g: GState) => boolean;
  reward: Bag;
  research?: number;
}
const mine = (g: GState) => galaxy(g).systems.filter((s) => ownerOf(g, s.id) === 'anarquia');
export const PASOS: Paso[] = [
  {
    id: 'mina',
    title: 'Haz crecer Roca Negra',
    how: 'Pulsa un planeta de Roca Negra, pulsa un hueco libre (＋) y encarga un edificio; tu nave de construcción lo levanta en unos turnos.',
    done: (g) => g.log.some((l) => l.text.startsWith('⚒ ') && l.text.includes(' terminada en ')),
    reward: x100({ ceramita: 15 }),
  },
  { id: 'sonda', title: 'Mira más allá de la niebla', how: 'Pulsa un sistema explorado y lanza una sonda.', done: (g) => g.log.some((l) => l.kind === 'sonda'), reward: x100({ oro: 8 }) },
  {
    id: 'colonia',
    title: 'Libera un segundo mundo',
    how: 'Coloniza un sistema libre vecino (ficha del sistema → Colonizar).',
    done: (g) => mine(g).length >= 2,
    reward: x100({ alimentos: 12, agua: 12 }),
  },
  {
    id: 'nave',
    title: 'Bota una nave',
    how: 'En el astillero de Roca Negra, pon una nave en grada y pasa turnos.',
    done: (g) => fl(g).fleets.reduce((a, f) => a + shipCount(f), 0) >= 4,
    reward: x100({ armas: 12 }),
  },
  { id: 'convoy', title: 'Monta un convoy', how: 'Con una flota con cargueros: «Convoy» y elige el sistema aislado.', done: (g) => fl(g).fleets.some((f) => !!f.convoy), reward: x100({ oro: 12 }) },
  {
    id: 'ciencia',
    title: 'Estudia la disformidad',
    how: 'Laboratorio sobre una anomalía o nave científica en un fenómeno; luego investiga en 🔮 Empíreo.',
    done: (g) => emp(g).techs.length >= 1,
    reward: x100({}),
    research: 15,
  },
  {
    id: 'voz',
    title: 'Habla con un enemigo',
    how: 'Cuando un líder te llame (📡 Comunicador), acepta, rechaza o negocia.',
    done: (g) => dip(g).calls.some((c) => c.state !== 'pendiente' && c.state !== 'expirada'),
    reward: x100({ oro: 10 }),
  },
  {
    id: 'naval',
    title: 'Gana una batalla naval',
    how: 'Lleva una flota de combate a donde haya una patrulla y acaba el turno allí.',
    done: (g) => (fl(g).naval ?? []).some((r) => r.result?.winner === 'P'),
    reward: x100({ explosivos: 12 }),
  },
  {
    id: 'asalto',
    title: 'Toma un mundo por la fuerza',
    how: 'Flota con escuadras en un sistema con guarnición: «Asaltar» y gana la batalla.',
    done: (g) => g.log.some((l) => l.text.startsWith('⚑ Asalto victorioso')),
    reward: x100({ diamantes: 6 }),
  },
  {
    id: 'monumento',
    title: 'Alza un monumento',
    how: 'En la ficha de un sistema tuyo, en Obras, alza un monumento a uno de los dioses.',
    done: (g) => Object.values(obras(g).sys).some((o) => !!o.monumento),
    reward: x100({ materia: 6 }),
  },
];
const claimed = (g: GState) => ((g as GState & { pasos?: string[] }).pasos ??= []);
export const pasosState = (g: GState) => PASOS.map((p) => ({ p, done: claimed(g).includes(p.id) || p.done(g), claimed: claimed(g).includes(p.id) }));
export function claim(g: GState, id: string): string | null {
  const p = PASOS.find((x) => x.id === id);
  if (!p || claimed(g).includes(id) || !p.done(g)) return null;
  claimed(g).push(id);
  for (const [k, v] of Object.entries(p.reward)) g.res[k as GRes] += v ?? 0;
  if (p.research) {
    const e = emp(g);
    e.total += p.research;
    if (e.goal) e.prog = (e.prog ?? 0) + p.research;
    else e.research += p.research;
  }
  log(g, 'sistema', `📜 Primer paso: ${p.title}.`);
  save();
  return p.title;
}
