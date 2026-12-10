// 🔒 Candado de la Turbotecnología: si el elemento está bloqueado, un 🔒 que al pulsarlo abre el Empíreo en la
// tecnología que lo desbloquea.
import { L } from '../i18n';
import { gstate } from './galaxia/estado';
import { openTech } from './galaxia/empireo';
import { lockReason, unlocked, unlockTech } from './galaxia/tecnologia';

export function Candado({ k, className = '' }: { k: string; className?: string }) {
  const g = gstate();
  if (unlocked(g, k)) return null;
  const t = unlockTech(k);
  return (
    <button
      type="button"
      onClick={(ev) => {
        ev.stopPropagation();
        if (t) openTech(t.id);
      }}
      title={`${lockReason(g, k) ?? ''}\n${L('Pulsa para verla.', 'Click to see it.')}`}
      className={`rounded px-0.5 hover:bg-amber-900/50 ${className}`}
    >
      🔒
    </button>
  );
}
