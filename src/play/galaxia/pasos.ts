// 📜 PRIMEROS PASOS (fase H): el tutorial jugable de la Gran Cruzada. Diez metas que enseñan cada sistema del juego,
// cada una con su recompensa. Se comprueban mirando el estado (no hay que «activarlas»).
import { L } from '../../i18n';
import { galaxy, log, ownerOf, save, type GRes, type GState } from './estado';
import { x100 } from './escala';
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
const paso = (id: string, tEs: string, tEn: string, hEs: string, hEn: string, done: (g: GState) => boolean, reward: Bag, research?: number): Paso => ({
  id,
  get title() {
    return L(tEs, tEn);
  },
  get how() {
    return L(hEs, hEn);
  },
  done,
  reward,
  research,
});
export const PASOS: Paso[] = [
  paso(
    'mina',
    'Haz crecer Roca Negra',
    'Grow Black Rock',
    'Pulsa un planeta de Roca Negra, pulsa un hueco libre (＋) y encarga un edificio; tu nave de construcción lo levanta en unos turnos.',
    'Click a planet in Black Rock, press an empty slot (＋) and queue a building; your construction ship builds it in a few turns.',
    (g) => g.log.some((l) => l.text.startsWith('⚒ ') && (l.text.includes(' terminada en ') || l.text.includes(' finished on '))),
    x100({ ceramita: 15 }),
  ),
  paso(
    'sonda',
    'Mira más allá de la niebla',
    'Peer beyond the fog',
    'Pulsa un sistema explorado y lanza una sonda.',
    'Select an explored system and launch a probe.',
    (g) => g.log.some((l) => l.kind === 'sonda'),
    x100({ oro: 8 }),
  ),
  paso(
    'colonia',
    'Libera un segundo mundo',
    'Liberate a second world',
    'Coloniza un sistema libre vecino (ficha del sistema → Colonizar).',
    'Colonize a neighboring free system (system panel → Colonize).',
    (g) => mine(g).length >= 2,
    x100({ alimentos: 12, agua: 12 }),
  ),
  paso(
    'nave',
    'Bota una nave',
    'Launch a ship',
    'En el astillero de Roca Negra, pon una nave en grada y pasa turnos.',
    'In Black Rock’s shipyard, queue a ship and pass turns.',
    (g) => fl(g).fleets.reduce((a, f) => a + shipCount(f), 0) >= 4,
    x100({ armas: 12 }),
  ),
  paso(
    'convoy',
    'Monta un convoy',
    'Set up a convoy',
    'Con una flota con cargueros: «Convoy» y elige el sistema aislado.',
    'With a fleet containing cargo ships: click “Convoy” and pick the isolated system.',
    (g) => fl(g).fleets.some((f) => !!f.convoy),
    x100({ oro: 12 }),
  ),
  paso(
    'ciencia',
    'Estudia la disformidad',
    'Study the Warp',
    'Laboratorio sobre una anomalía o nave científica en un fenómeno; luego investiga en 🔮 Empíreo.',
    'Build a lab on an anomaly or send a science ship to a phenomenon; then research in 🔮 Empyrean.',
    (g) => emp(g).techs.length >= 1,
    x100({}),
    15,
  ),
  paso(
    'voz',
    'Habla con un enemigo',
    'Speak with an enemy',
    'Cuando un líder te llame (📡 Comunicador), acepta, rechaza o negocia.',
    'When a leader hails you (📡 Comms), accept, reject, or negotiate.',
    (g) => dip(g).calls.some((c) => c.state !== 'pendiente' && c.state !== 'expirada'),
    x100({ oro: 10 }),
  ),
  paso(
    'naval',
    'Gana una batalla naval',
    'Win a naval battle',
    'Lleva una flota de combate a donde haya una patrulla y acaba el turno allí.',
    'Move a combat fleet to a system with a patrol and end the turn there.',
    (g) => (fl(g).naval ?? []).some((r) => r.result?.winner === 'P'),
    x100({ explosivos: 12 }),
  ),
  paso(
    'asalto',
    'Toma un mundo por la fuerza',
    'Take a world by force',
    'Flota con escuadras en un sistema con guarnición: «Asaltar» y gana la batalla.',
    'Bring a fleet with squads to a garrisoned system: click “Assault” and win the battle.',
    (g) => g.log.some((l) => l.text.startsWith('⚑ Asalto victorioso') || l.text.startsWith('⚑ Victorious assault')),
    x100({ diamantes: 6 }),
  ),
  paso(
    'monumento',
    'Alza un monumento',
    'Raise a monument',
    'En la ficha de un sistema tuyo, en Obras, alza un monumento a uno de los dioses.',
    'In one of your system panels, under Works, raise a monument to one of the gods.',
    (g) => Object.values(obras(g).sys).some((o) => !!o.monumento),
    x100({ materia: 6 }),
  ),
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
  log(g, 'sistema', L(`📜 Primer paso: ${p.title}.`, `📜 First step: ${p.title}.`));
  save();
  return p.title;
}
