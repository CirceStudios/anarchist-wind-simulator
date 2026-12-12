import { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import Root from './Root.tsx';
import './index.css';

import { installClickSounds } from './play/sfx';
installClickSounds();
import { watchReset } from './play/reset';
watchReset();
// ?pelea: batalla naval de exhibición en el radar (se carga solo si se pide)
const PeleaNaval = lazy(() => import('./play/PeleaNaval'));
createRoot(document.getElementById('root')!).render(
  new URLSearchParams(location.search).has('pelea') ? (
    <Suspense fallback={null}>
      <PeleaNaval />
    </Suspense>
  ) : (
    <Root />
  )
);
