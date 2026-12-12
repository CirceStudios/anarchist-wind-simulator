import { lazy, Suspense, useState } from 'react';
import { L, useLang } from './i18n';
import PlayMode from './play/PlayMode.tsx';
import { stopMusic } from './play/sfx';
const App = lazy(() => import('./App.tsx'));
const TutorialMode = lazy(() => import('./tutorial/TutorialMode.tsx'));

const Cargando = () => <div className="flex min-h-screen items-center justify-center bg-black text-slate-400">{L('Cargando…', 'Loading…')}</div>;

// Pantalla de inicio: la configuración de la partida libre. Desde ahí, el tutorial guiado o el simulador completo.
export default function Root() {
  return (
    <Suspense fallback={<Cargando />}>
      <Pantallas />
    </Suspense>
  );
}

function Pantallas() {
  const lang = useLang();
  const [mode, setMode] = useState<'TUTORIAL' | 'PLAY' | 'ADVANCED'>(() =>
    new URLSearchParams(window.location.search).has('tutorial') ? 'TUTORIAL' : 'PLAY'
  );

  if (mode === 'TUTORIAL')
    return (
      <TutorialMode
        key={lang}
        onExit={() => {
          stopMusic();
          setMode('ADVANCED');
        }}
        onPlay={() => setMode('PLAY')}
      />
    );
  if (mode === 'PLAY') return <PlayMode key={lang} onExit={() => setMode('TUTORIAL')} onAdvanced={() => setMode('ADVANCED')} />;

  return (
    <>
      <App key={lang} />
      <button
        onClick={() => setMode('PLAY')}
        className="fixed bottom-4 right-4 z-[100] rounded-full border border-emerald-500/50 bg-emerald-950/90 px-4 py-2 text-sm font-bold text-emerald-200 shadow-lg hover:bg-emerald-900"
      >
        {L('← Volver al inicio', '← Back to Home')}
      </button>
    </>
  );
}
