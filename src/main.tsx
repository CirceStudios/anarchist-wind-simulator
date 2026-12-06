import { createRoot } from 'react-dom/client';
import Root from './Root.tsx';
import './index.css';

import { installClickSounds } from './play/sfx';
installClickSounds();
import { watchReset } from './play/reset';
watchReset();
createRoot(document.getElementById('root')!).render(<Root />);
