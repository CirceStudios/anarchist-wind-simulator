// 🌌 Batalla de exhibición (?pelea): dos flotas grandes en el radar, sin tocar la Cruzada. Cada vez, otra semilla y
// otro enemigo. Sirve para enseñar el combate naval y para probarlo.
import { useMemo, useState } from 'react';
import { L } from '../i18n';
import NavalViewer from './NavalViewer';
import { type EnemyFac, type NavalRecord } from './galaxia/naval';

const FOES: { fac: EnemyFac; name: () => string }[] = [
  { fac: 'imperio', name: () => L('Flota de batalla de Gótica', 'Gothic Battlefleet') },
  { fac: 'orkos', name: () => L('Waaagh! de Grakkuz', 'Grakkuz’s Waaagh!') },
  { fac: 'tau', name: () => L('Armada del Fuego Austral', 'Southern Fire Armada') },
];

export function peleaRec(seed: number): NavalRecord {
  const foe = FOES[seed % FOES.length];
  return {
    id: `pelea-${seed}`,
    v: 3,
    turn: 0,
    where: L('Cinturón de Osario', 'Ossuary Belt'),
    seed,
    ours: {
      name: L('Armada del Viento Negro', 'Black Wind Armada'),
      ships: { fortaleza: 1, fragata: 2, destructor: 3, corbeta: 4, crucero: 2, carguero: 1 },
      ordenes: { crucero: 'abordar', corbeta: 'quemarropa' },
      orden: 'avance',
      troops: 18,
      legion: true,
      mods: { escudos: 1, misiles: 1 },
      rank: 2,
    },
    // espejo de tu flota (los cruceros de asalto, como destructores): un combate igualado que deciden los abordajes
    theirs: { name: foe.name(), fac: foe.fac, hulls: [4, 3, 3, 2, 2, 2, 2, 2, 1, 1, 1, 1], rank: 2 },
  };
}

export default function PeleaNaval() {
  const [seed, setSeed] = useState(() => (Date.now() % 100000) + 1);
  const rec = useMemo(() => peleaRec(seed), [seed]);
  return (
    <>
      <NavalViewer key={seed} rec={rec} onClose={() => setSeed((s) => s + 7)} />
      <button onClick={() => setSeed((s) => s + 7)} className="fixed bottom-3 right-3 z-[210] rounded border border-red-500/60 bg-red-950/80 px-3 py-1.5 text-[12px] font-bold text-red-100 hover:bg-red-900">
        ⟳ {L('Otra batalla', 'Another battle')}
      </button>
    </>
  );
}
