import { useState } from 'react';
import App from './App.tsx';
import PlayMode from './play/PlayMode.tsx';
import { stopMusic } from './play/sfx';
import TutorialMode from './tutorial/TutorialMode.tsx';

// Pantalla de inicio: el tutorial guiado. Desde ahí, la partida libre o el simulador completo.
export default function Root() {
  const [mode, setMode] = useState<'TUTORIAL' | 'PLAY' | 'ADVANCED'>(() =>
    new URLSearchParams(window.location.search).has('partida') ? 'PLAY' : 'TUTORIAL'
  );

  if (mode === 'TUTORIAL')
    return (
      <TutorialMode
        onExit={() => {
          stopMusic();
          setMode('ADVANCED');
        }}
        onPlay={() => setMode('PLAY')}
      />
    );
  if (mode === 'PLAY') return <PlayMode onExit={() => setMode('TUTORIAL')} />;

  return (
    <>
      <App />
      <button
        onClick={() => setMode('TUTORIAL')}
        className="fixed bottom-4 right-4 z-[100] rounded-full border border-emerald-500/50 bg-emerald-950/90 px-4 py-2 text-sm font-bold text-emerald-200 shadow-lg hover:bg-emerald-900"
      >
        ← Volver al tutorial
      </button>
    </>
  );
}
