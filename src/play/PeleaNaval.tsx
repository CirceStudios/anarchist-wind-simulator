// 🌌 Batalla de exhibición (?pelea): dos flotas grandes en el radar, sin tocar la Cruzada. Cada vez, otra semilla y
// otro enemigo. Sirve para enseñar el combate naval y para probarlo.
import { useState } from 'react';
import { L } from '../i18n';
import NavalViewer from './NavalViewer';
import { simulate, type EnemyFac, type NavalRecord } from './galaxia/naval';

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
      ordenes: { crucero: 'abordar' },
      orden: 'avance',
      troops: 20,
      legion: true,
      mods: { escudos: 1, misiles: 1 },
      rank: 2,
    },
    // espejo de tu flota (los cruceros de asalto, como destructores): un combate igualado que deciden los abordajes
    theirs: { name: foe.name(), fac: foe.fac, hulls: [4, 3, 3, 2, 2, 2, 2, 2, 1, 1, 1, 1], rank: 2 },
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
