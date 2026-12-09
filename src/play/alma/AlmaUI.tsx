// 🜏 Turbopepino: piezas de interfaz comunes a todos los canales con alma.
// AlmaBar: actitud junto al retrato, los cinco medidores y el dosier de secretos y rumores.
// TonoTag: el tono de un mensaje. SecretoNota: el secreto que te confió en ese mensaje (con su efecto).
import { useState } from 'react';
import { L } from '../../i18n';
import { actitud, MEDIDORES, NOMBRE_MEDIDOR, TONO_INFO, type Alma, type Ficha, type Tono } from './alma';
import { efectoTexto } from './efectos';

export function AlmaBar({ alma, ficha, color = '#fb923c' }: { alma: Alma; ficha: Ficha; color?: string }) {
  const [open, setOpen] = useState(false);
  const act = actitud(alma, ficha.fem);
  const sabidos = ficha.secretos.filter((x) => alma.revelados?.includes(x.id));
  return (
    <div className="text-[11px]">
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="rounded-full border px-2 py-0.5 font-bold" style={{ borderColor: `${act.color}88`, color: act.color }} title={L('Su actitud hacia ti ahora mismo', 'Their attitude toward you right now')}>
          {act.e} {act.n}
        </span>
        {MEDIDORES.map((k) => (
          <span key={k} className="flex items-center gap-1 text-slate-400" title={`${NOMBRE_MEDIDOR[k]()}: ${alma.m[k]}`}>
            {NOMBRE_MEDIDOR[k]()}
            <span className="inline-block h-1 w-10 rounded bg-white/10">
              <span className="block h-1 rounded" style={{ width: `${alma.m[k]}%`, background: k === 'irritacion' ? '#ef4444' : color }} />
            </span>
          </span>
        ))}
        <button onClick={() => setOpen((x) => !x)} className="rounded border border-purple-500/40 px-1.5 text-purple-200 hover:bg-purple-900/40">
          🗝 {L('Secretos', 'Secrets')} {sabidos.length}/{ficha.secretos.length}
          {alma.pistas?.length ? ` · ${alma.pistas.length} ${L('rumores', 'rumours')}` : ''}
        </button>
      </div>
      {open && (
        <div className="mt-1 max-h-36 space-y-1 overflow-y-auto rounded border border-purple-500/30 bg-purple-950/30 p-2 text-purple-100">
          {sabidos.map((x) => (
            <div key={x.id}>
              🗝 {x.texto}
              {x.efecto && <span className="text-amber-300"> ({efectoTexto(x.efecto)})</span>}
            </div>
          ))}
          {(alma.pistas ?? []).map((p, i) => (
            <div key={i} className="text-purple-300/80">
              💭 {p}
            </div>
          ))}
          {!sabidos.length && !alma.pistas?.length && <div className="italic text-purple-300/70">{L('Aún no te ha contado nada. Gánate su confianza.', 'Nothing confided yet. Earn their trust.')}</div>}
        </div>
      )}
    </div>
  );
}

export function TonoTag({ tono, nuevo }: { tono?: Tono; nuevo?: boolean }) {
  const t = tono && tono !== 'neutral' ? tono : null;
  if (!t && !nuevo) return null;
  return (
    <span className="font-normal text-slate-400">
      {nuevo && <span title={L('Te escribió por su cuenta', 'Wrote to you unprompted')}>📡 {L('por su cuenta', 'unprompted')} </span>}
      {t && (
        <span title={TONO_INFO[t].n()}>
          {TONO_INFO[t].e} {TONO_INFO[t].n()}
        </span>
      )}
    </span>
  );
}

export function SecretoNota({ id, ficha }: { id?: string; ficha: Ficha }) {
  const s = id ? ficha.secretos.find((x) => x.id === id) : undefined;
  if (!s) return null;
  return (
    <div className="mt-1 rounded border border-purple-500/40 bg-purple-950/40 px-2 py-1 text-[11px] text-purple-100">
      🗝 {L('Te ha confiado un secreto', 'A secret confided')}: {s.texto}
      {s.efecto && <span className="text-amber-300"> ({efectoTexto(s.efecto)})</span>}
    </div>
  );
}
