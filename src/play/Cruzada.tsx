// 🌌 Entrada de la Cruzada: sin campaña, la pantalla para empezar la Gran Cruzada; con ella, la galaxia.
import { useEffect, useState } from 'react';
import { L, useLang } from '../i18n';
import * as sfx from './sfx';
import Galaxia from './Galaxia';
import IntroCruzada from './IntroCruzada';
import { startGalaxy } from './galaxia/estado';
import type { BattleConfig } from './battle';
import { loadTemple, onTemple, temple, templeAvailable } from './templo';
import TempleSaveNotice from './TempleSaveNotice';

export default function Cruzada({ onClose, onLaunch }: { onClose: () => void; onLaunch: (over: Partial<BattleConfig>) => void }) {
  useLang();
  useEffect(() => {
    sfx.sceneMusic('entropy');
    return () => sfx.leaveScene('entropy');
  }, []);
  const [, tick] = useState(0);
  useEffect(() => onTemple(() => tick((n) => n + 1)), []);
  const [ready, setReady] = useState(false);
  const [intro, setIntro] = useState<'nueva' | 'ver' | null>(null);
  useEffect(() => void loadTemple().then(() => setReady(true)), []);
  const raw = temple().crusade as { v?: number } | undefined;
  if (intro)
    return (
      <IntroCruzada
        onDone={() => {
          if (intro === 'nueva' && !(temple().crusade as { v?: number } | undefined)) startGalaxy();
          setIntro(null);
          sfx.sceneMusic('entropy');
        }}
      />
    );
  if (!ready) return <div className="fixed inset-0 z-[120] flex items-center justify-center bg-[#0A0405] text-slate-400">{L('Abriendo los mapas estelares…', 'Opening the star charts…')}</div>;
  if (!templeAvailable()) return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-[#0A0405] text-slate-400">
      <TempleSaveNotice />
      <button onClick={onClose} className="rounded border border-white/15 px-3 py-2">{L('Volver al menú', 'Back to menu')}</button>
    </div>
  );
  if (raw?.v === 2) return <><Galaxia onClose={onClose} onLaunch={onLaunch} /><TempleSaveNotice /></>;
  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-[#0A0405] p-4 text-slate-100">
      <TempleSaveNotice />
      <button onClick={onClose} className="absolute right-3 top-2 rounded-md px-2 py-1 text-slate-400 hover:bg-white/10" title={L('Volver al menú', 'Back to menu')}>
        ✕
      </button>
      <div className="max-w-2xl space-y-4 text-center">
        <div className="font-display text-sm font-bold uppercase tracking-[0.35em] text-slate-400">{temple().name ?? L('Nueva cruzada', 'New Crusade')}</div>
        <div className="text-lg text-slate-200">{L('Roca Negra. Un asteroide hueco, dos legiones y ningún amo.', 'Black Rock. A hollow asteroid, two legions, and no master.')}</div>
        <div className="text-sm text-slate-400">
          {L(
            "Una galaxia entera, distinta cada vez: cientos de sistemas solares, el Imperio, los T'au y los orkos en sus fronteras y, entre ellos, la zona muerta. Tú empiezas en un sector aislado, en el centro, sin ver más allá de tus vecinos. El final es conquistarlo todo… o perecer en el intento.",
            "An entire galaxy, different every time: hundreds of star systems, the Imperium, the T'au and Orks at its borders, and the dead zone between them. You start in an isolated core sector, seeing nothing beyond your neighbors. The end is conquering it all… or perishing in the attempt.",
          )}
        </div>
        <button onClick={() => setIntro('nueva')} className="rounded-lg bg-red-700 px-6 py-3 font-display text-lg font-bold uppercase tracking-wider hover:bg-red-600">
          {L('Empezar la Cruzada', 'Begin the Crusade')}
        </button>
        <div>
          <button onClick={() => startGalaxy()} className="text-[12px] text-slate-500 hover:text-slate-300">
            {L('empezar sin la intro', 'start without intro')}
          </button>
        </div>
      </div>
    </div>
  );
}
