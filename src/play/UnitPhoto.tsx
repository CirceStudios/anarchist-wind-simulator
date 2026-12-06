// 📷 Foto de una unidad: public/unidades/<clave>.(jpg|png|webp), si no la de public/minis/, y si no un hueco preparado.
import { useEffect, useState } from 'react';

const base = import.meta.env.BASE_URL;
const chain = (key: string) => [`${base}unidades/${key}.jpg`, `${base}unidades/${key}.png`, `${base}unidades/${key}.webp`, `${base}minis/${key}.jpg`];

export default function UnitPhoto({
  unit,
  name,
  className = 'h-16 w-16',
  round = true,
  hideMissing = false,
}: {
  unit: string;
  name?: string;
  className?: string;
  round?: boolean;
  hideMissing?: boolean;
}) {
  const [i, setI] = useState(0);
  useEffect(() => setI(0), [unit]);
  const srcs = chain(unit);
  const shape = round ? 'rounded-full' : 'rounded-lg';
  if (i >= srcs.length) {
    if (hideMissing) return null;
    const ini = (name ?? unit)
      .split(/[\s_]+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('');
    return (
      <div
        className={`${className} ${shape} flex shrink-0 flex-col items-center justify-center border-2 border-dashed border-red-500/40 bg-black/50 text-center`}
        title={`Foto pendiente: public/unidades/${unit}.jpg`}
      >
        <span className="font-display text-[15px] font-bold text-red-300">{ini}</span>
        <span className="text-[8px] leading-tight text-slate-500">📷 foto pendiente</span>
      </div>
    );
  }
  return <img src={srcs[i]} alt={name ?? unit} onError={() => setI(i + 1)} className={`${className} ${shape} shrink-0 border-2 border-red-500 object-cover`} />;
}
