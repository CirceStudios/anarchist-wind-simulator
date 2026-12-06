// 📷 FOTOS PROVISIONALES: cada cosa del juego busca su imagen en public/<carpeta>/<clave>.(jpg|png|webp).
// Si aún no existe, se ve un hueco provisional con su emoji y «📷» (o solo el emoji, en los iconos pequeños).
// Cada clave se busca una sola vez por sesión: las que faltan no vuelven a pedirse.
import { useEffect, useState, type ReactNode } from 'react';

export type FotoDir = 'unidades' | 'naves' | 'edificios' | 'defensas' | 'modulos' | 'planetas' | 'retratos' | 'recursos';
const base = import.meta.env.BASE_URL;
const found = new Map<string, string | null>(); // clave → url (o null si no hay)
const pending = new Map<string, Promise<string | null>>();
const probe = (url: string) =>
  new Promise<boolean>((ok) => {
    const im = new Image();
    im.onload = () => ok(true);
    im.onerror = () => ok(false);
    im.src = url;
  });
function resolve(id: string, urls: string[]): Promise<string | null> {
  if (found.has(id)) return Promise.resolve(found.get(id)!);
  let p = pending.get(id);
  if (!p) {
    p = (async () => {
      for (const u of urls) if (await probe(u)) return u;
      return null;
    })().then((u) => (found.set(id, u), pending.delete(id), u));
    pending.set(id, p);
  }
  return p;
}
/** La url de la foto (undefined mientras se busca, null si aún no existe). */
export function useFoto(dir: FotoDir, key: string, extra: string[] = []): string | null | undefined {
  const id = `${dir}/${key}`;
  const [url, setUrl] = useState<string | null | undefined>(found.has(id) ? found.get(id) : undefined);
  useEffect(() => {
    let live = true;
    if (found.has(id)) setUrl(found.get(id));
    else {
      setUrl(undefined);
      resolve(id, [...['jpg', 'png', 'webp'].map((x) => `${base}${dir}/${key}.${x}`), ...extra]).then((u) => live && setUrl(u));
    }
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  return url;
}
export const fotoPath = (dir: FotoDir, key: string) => `public/${dir}/${key}.jpg`;

/**
 * Foto de cualquier cosa. `icon`: si falta, solo se ve el emoji (para iconos en línea, como los recursos).
 * Si no, un hueco provisional con el emoji (o las iniciales) y «📷».
 */
export default function Foto({
  dir,
  k,
  sign,
  name,
  className = 'h-10 w-10',
  round = false,
  icon = false,
  extra,
  label = true,
}: {
  dir: FotoDir;
  k: string;
  sign?: ReactNode;
  name?: string;
  className?: string;
  round?: boolean;
  icon?: boolean;
  extra?: string[];
  label?: boolean;
}) {
  const url = useFoto(dir, k, extra);
  const shape = round ? 'rounded-full' : 'rounded-md';
  if (url) return <img src={url} alt={name ?? k} title={name} className={`${className} ${shape} shrink-0 object-cover ${icon ? '' : 'border border-red-500/70'}`} />;
  if (icon) return <>{sign}</>;
  const ini = (name ?? k)
    .split(/[\s_]+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');
  return (
    <div
      className={`${className} ${shape} relative flex shrink-0 flex-col items-center justify-center overflow-hidden border border-dashed border-red-500/40 bg-black/50 text-center`}
      title={`Foto provisional · pon la imagen en ${fotoPath(dir, k)}`}
    >
      <span className="leading-none">{sign ?? <span className="font-display font-bold text-red-300">{ini}</span>}</span>
      {label && <span className="absolute bottom-0 right-0.5 text-[8px] leading-none opacity-50">📷</span>}
    </div>
  );
}
