// 🌌 Batalla de exhibición (?pelea): dos flotas grandes en el radar, sin tocar la Cruzada. Cada vez, otra semilla y
// otro enemigo. Sirve para enseñar el combate naval y para probarlo.
import { useState } from 'react';
import { L } from '../i18n';
import NavalViewer from './NavalViewer';
import { simulate, systemMap, type EnemyFac, type NavalRecord } from './galaxia/naval';
import type { Body, Sys } from './galaxia/gen';

const FOES: { fac: EnemyFac; name: () => string }[] = [
  { fac: 'imperio', name: () => L('Flota de batalla de Gótica', 'Gothic Battlefleet') },
  { fac: 'orkos', name: () => L('Waaagh! de Grakkuz', 'Grakkuz’s Waaagh!') },
  { fac: 'tau', name: () => L('Armada del Fuego Austral', 'Southern Fire Armada') },
];

/** El Cinturón de Osario: un sistema inventado para la exhibición (con la misma estructura que los generados). */
function osario(seed: number): Sys {
  const B = (id: string, name: string, kind: Body['kind'], type: Body['type'], orbit: number, angle: number, size: number, pop = 0): Body => ({ id, name, kind, type, orbit, angle: (angle + seed * 37) % 360, size, minerals: 50, water: 20, gold: 10, diamonds: 5, habit: 20, moons: kind === 'gigante' ? 3 : 1, pop });
  return {
    id: 'osario',
    name: L('Osario', 'Ossuary'),
    x: 0,
    y: 0,
    region: 'imperial' as Sys['region'],
    owner: 'imperio' as Sys['owner'],
    capital: false,
    garrison: 0,
    star: { kind: 'gigante roja', color: '#fb923c', size: 12 },
    bodies: [
      B('o1', L('Osario I', 'Ossuary I'), 'planeta', 'volcanico', 46, 20, 6),
      B('o2', L('Osario II', 'Ossuary II'), 'planeta', 'desertico', 74, 150, 7, 300),
      B('o3', L('Cinturón de Osario', 'Ossuary Belt'), 'asteroides', undefined, 100, 250, 0),
      B('o4', L('Osario IV', 'Ossuary IV'), 'gigante', 'gaseoso', 128, 330, 13),
      B('o5', L('Osario V', 'Ossuary V'), 'planeta', 'toxico', 160, 80, 5),
      B('o6', L('Osario VI', 'Ossuary VI'), 'planeta', 'oceanico', 190, 200, 8, 900),
    ],
    wealth: 50,
    water: 30,
    stability: 50,
    corruption: 30,
  } as Sys;
}

/** ?pelea=epica: dos armadas enormes con todas las mejoras del astillero. */
const EPICA = typeof location !== 'undefined' && new URLSearchParams(location.search).get('pelea') === 'epica';

export function peleaRec(seed: number): NavalRecord {
  const foe = FOES[seed % FOES.length];
  if (EPICA)
    return {
      id: `epica-${seed}`,
      v: 3,
      turn: 0,
      where: L('Cinturón de Osario', 'Ossuary Belt'),
      seed,
      ours: {
        name: L('Gran Armada del Rey Anarquista', 'Grand Armada of the Anarchist King'),
        ships: { fortaleza: 3, fragata: 5, destructor: 6, corbeta: 8, crucero: 4, barcaza: 2, carguero: 1 },
        ordenes: { crucero: 'abordar', barcaza: 'abordar' },
        orden: 'avance',
        formacion: 'pinza',
        retirada: 'muy',
        troops: 48,
        legion: true,
        mods: { reactor: 3, escudos: 2, misiles: 2, defensa: 2, salto: 2, teleporte: 2, lanchas: 2, senuelos: 2, minas: 2 },
        rank: 3,
      },
      // una armada a la altura: acorazados de primera línea y un enjambre de escoltas
      theirs: { name: foe.name(), fac: foe.fac, hulls: [4, 4, 4, 3, 3, 3, 3, 3, 3, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], rank: 3 },
      map: systemMap(osario(seed), seed),
    };
  return {
    id: `pelea-${seed}`,
    v: 3,
    turn: 0,
    where: L('Cinturón de Osario', 'Ossuary Belt'),
    seed,
    ours: {
      name: L('Armada del Viento Negro', 'Black Wind Armada'),
      ships: { fortaleza: 1, fragata: 2, destructor: 3, corbeta: 4, crucero: 2, carguero: 1 },
      ordenes: { crucero: 'abordar' },
      orden: 'avance',
      troops: 20,
      legion: true,
      mods: { escudos: 1, misiles: 1 },
      rank: 2,
    },
    // espejo de tu flota (los cruceros de asalto, como destructores): un combate igualado que deciden los abordajes
    theirs: { name: foe.name(), fac: foe.fac, hulls: [4, 3, 3, 2, 2, 2, 2, 2, 1, 1, 1, 1], rank: 2 },
    map: systemMap(osario(seed), seed),
  };
}

/** Prepara la batalla de exhibición: si tus escuadras llegan a la masa crítica, se detiene para el asalto. */
const conPausa = (rec: NavalRecord): NavalRecord => {
  const p = simulate(rec, false, { pause: true }).pausa;
  const out = { ...rec };
  if (p) out.pausa = p;
  else delete out.pausa;
  return out;
};

export default function PeleaNaval() {
  const [seed, setSeed] = useState(() => (Date.now() % 100000) + 1);
  const [rec, setRec] = useState(() => conPausa(peleaRec(seed)));
  const [from, setFrom] = useState<number | undefined>(undefined);
  const next = () => {
    const s2 = seed + 7;
    setSeed(s2);
    setFrom(undefined);
    setRec(conPausa(peleaRec(s2)));
  };
  // en la exhibición no hay tablero: el asalto se decide a los dados (como lo haría Circe al instante)
  const onAsalto = (_how: unknown, salto: boolean) => {
    const p = rec.pausa!;
    const odds = Math.max(0.2, Math.min(0.93, 0.6 + 0.7 * (p.troops / Math.max(0.5, p.need) - 1) + (p.elite ? 0.08 : 0)));
    const r = Math.random() < odds ? (salto ? 'salto' : 'P') : 'E';
    setFrom(p.t);
    setRec(conPausa({ ...rec, asaltos: [...(rec.asaltos ?? []), { e: p.e, r }] }));
  };
  return (
    <>
      <NavalViewer key={`${seed}-${rec.asaltos?.length ?? 0}`} rec={rec} from={from} onAsalto={rec.pausa ? onAsalto : undefined} onClose={next} />
      <button onClick={next} className="fixed bottom-3 right-3 z-[210] rounded border border-red-500/60 bg-red-950/80 px-3 py-1.5 text-[12px] font-bold text-red-100 hover:bg-red-900">
        ⟳ {L('Otra batalla', 'Another battle')}
      </button>
    </>
  );
}
