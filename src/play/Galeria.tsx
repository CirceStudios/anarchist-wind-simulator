// 📷 GALERÍA: todas las fotos del juego, las que ya existen y las que faltan, con contador por carpeta.
import { useState } from 'react';
import { L } from '../i18n';
import { FOTO_KEYS, fotoPath, useFoto, type FotoDir } from './Foto';

const base = import.meta.env.BASE_URL;
function Cell({ dir, k, onOpen, onState }: { dir: FotoDir; k: string; onOpen: (u: string, k: string) => void; onState: (k: string, ok: boolean) => void }) {
  const url = useFoto(dir, k, dir === 'unidades' ? [`${base}minis/${k}.jpg`] : []);
  if (url !== undefined) queueMicrotask(() => onState(`${dir}/${k}`, !!url));
  return url ? (
    <button onClick={() => onOpen(url, k)} className="group overflow-hidden rounded border border-red-600/60 text-left" title={k}>
      <img src={url} alt={k} className="h-24 w-full object-cover transition group-hover:scale-105" />
      <div className="truncate bg-black/70 px-1 text-[10px] text-emerald-300">✓ {k}</div>
    </button>
  ) : (
    <div className="flex h-[118px] flex-col items-center justify-center rounded border border-dashed border-white/20 bg-black/40 px-1 text-center" title={L(`Pon la imagen en ${fotoPath(dir, k)}`, `Place image at ${fotoPath(dir, k)}`)}>
      <span className="text-[20px] opacity-40">📷</span>
      <span className="break-all text-[10px] text-slate-400">{k}</span>
      <span className="text-[9px] text-slate-600">{url === undefined ? L('buscando…', 'checking…') : L('pendiente', 'missing')}</span>
    </div>
  );
}
export default function Galeria() {
  const [dir, setDir] = useState<FotoDir>('unidades');
  const [big, setBig] = useState<{ u: string; k: string } | null>(null);
  const [st, setSt] = useState<Record<string, boolean>>({});
  const onState = (id: string, ok: boolean) => setSt((s) => (s[id] === ok ? s : { ...s, [id]: ok }));
  const count = (d: FotoDir) => FOTO_KEYS[d].keys.filter((k) => st[`${d}/${k}`]).length;
  const total = (Object.keys(FOTO_KEYS) as FotoDir[]).reduce((a, d) => a + FOTO_KEYS[d].keys.length, 0);
  const have = Object.values(st).filter(Boolean).length;
  return (
    <div className="space-y-2">
      <div className="text-[12px] text-slate-400">
        {L(
          <>Llevas <b className="text-red-200">{have}</b> de {total} fotos. Las pendientes se ponen en <code>public/&lt;carpeta&gt;/&lt;clave&gt;.jpg</code> (o .png/.webp) y aparecen solas al recargar.</>,
          <>You have <b className="text-red-200">{have}</b> of {total} photos. Missing ones go in <code>public/&lt;folder&gt;/&lt;key&gt;.jpg</code> (or .png/.webp) and appear on reload.</>,
        )}
      </div>
      <div className="flex flex-wrap gap-1">
        {(Object.keys(FOTO_KEYS) as FotoDir[]).map((d) => (
          <button key={d} onClick={() => setDir(d)} className={`rounded px-2 py-0.5 text-[11px] ${dir === d ? 'bg-red-800 text-white' : 'border border-white/15 text-slate-300 hover:bg-white/5'}`}>
            {FOTO_KEYS[d].title}{' '}
            <span className="opacity-60">
              {count(d)}/{FOTO_KEYS[d].keys.length}
            </span>
          </button>
        ))}
      </div>
      <div className="text-[11px] text-slate-500">{L('Carpeta', 'Folder')}: public/{dir}/</div>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-7">
        {FOTO_KEYS[dir].keys.map((k) => (
          <Cell key={`${dir}/${k}`} dir={dir} k={k} onOpen={(u, kk) => setBig({ u, k: kk })} onState={onState} />
        ))}
      </div>
      {/* las demás carpetas también se cuentan */}
      <div className="hidden">
        {(Object.keys(FOTO_KEYS) as FotoDir[]).filter((d) => d !== dir).flatMap((d) => FOTO_KEYS[d].keys.map((k) => <Cell key={`${d}/${k}`} dir={d} k={k} onOpen={() => {}} onState={onState} />))}
      </div>
      {big && (
        <div className="fixed inset-0 z-[300] flex flex-col items-center justify-center bg-black/90 p-6" onClick={() => setBig(null)}>
          <img src={big.u} alt={big.k} className="max-h-[85vh] max-w-full rounded-lg border-2 border-red-600 object-contain shadow-2xl" />
          <div className="mt-2 font-display text-red-200">{big.k}</div>
        </div>
      )}
    </div>
  );
}
