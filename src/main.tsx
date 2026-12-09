import { createRoot } from 'react-dom/client';
import Root from './Root.tsx';
import './index.css';

import { installClickSounds } from './play/sfx';
installClickSounds();
import { watchReset } from './play/reset';
watchReset();
import PeleaNaval from './play/PeleaNaval';
// ?pelea: batalla naval de exhibición en el radar
createRoot(document.getElementById('root')!).render(new URLSearchParams(location.search).has('pelea') ? <PeleaNaval /> : <Root />);
