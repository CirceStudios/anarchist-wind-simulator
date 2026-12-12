import { useEffect, useState } from 'react';
import { L } from '../i18n';
import { discardLocalTemple, flushTemple, loadTemple, onTemple, temple, templeSaveStatus } from './templo';

export default function TempleSaveNotice() {
  const [, tick] = useState(0);
  useEffect(() => onTemple(() => tick((n) => n + 1)), []);
  const status = templeSaveStatus();
  if (!status || status === 'unsaved') return null;
  const messages = {
    offline: L('Sin confirmación del servidor. Los cambios pendientes se conservan en este navegador.', 'No server confirmation. Pending changes are kept in this browser.'),
    storage: L('No se pudo actualizar la copia del navegador. No cierres la pestaña sin comprobar el servidor.', 'The browser copy could not be updated. Check the server before closing this tab.'),
    conflict: L('La partida del servidor cambió. No se sobrescribió: puedes descargar esta copia o volver al guardado del servidor.', 'The server save changed. It was not overwritten: download this copy or return to the server save.'),
    recovered: L('Se abrió la última copia válida. Puede faltar el último guardado.', 'The last valid backup was opened. The latest save may be missing.'),
    unavailable: L('No se pudo abrir la Cruzada activa. Comprueba el servidor o elige otra ranura sana.', 'The active Crusade could not be opened. Check the server or choose another healthy slot.'),
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(temple())], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `cruzada-${temple().slot ?? 'principal'}-local.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <aside role="status" className="fixed bottom-2 left-2 right-2 z-[240] max-w-[34rem] rounded border border-amber-700 bg-[#140A0B] p-2 text-xs text-amber-100 shadow-lg">
      {messages[status]}
      <div className="flex flex-wrap gap-3">
        {status !== 'recovered' && <button className="underline" onClick={download}>{L('Descargar copia', 'Download copy')}</button>}
        {status === 'conflict' ? (
          <button className="underline" onClick={() => confirm(L('¿Descartar los cambios locales no sincronizados?', 'Discard unsynced local changes?')) && discardLocalTemple()}>
            {L('Usar la del servidor', 'Use server save')}
          </button>
        ) : status !== 'recovered' && (
          <button className="underline" onClick={() => void flushTemple().then((ok) => { if (ok) void loadTemple(true); })}>{L('Reintentar', 'Retry')}</button>
        )}
      </div>
    </aside>
  );
}
