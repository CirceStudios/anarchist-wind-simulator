// 📷 FOTOS PROVISIONALES: cada cosa del juego busca su imagen en public/<carpeta>/<clave>.(jpg|png|webp).
// Si aún no existe, se ve un hueco provisional con su emoji y «📷» (o solo el emoji, en los iconos pequeños).
// Cada clave se busca una sola vez por sesión: las que faltan no vuelven a pedirse.
import { useEffect, useState, type ReactNode } from 'react';
import { L } from '../i18n';

export type FotoDir = 'unidades' | 'naves' | 'edificios' | 'defensas' | 'modulos' | 'planetas' | 'retratos' | 'recursos' | 'estancias';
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
      title={L(`Foto provisional · pon la imagen en ${fotoPath(dir, k)}`, `Placeholder photo · place image at ${fotoPath(dir, k)}`)}
    >
      <span className="leading-none">{sign ?? <span className="font-display font-bold text-red-300">{ini}</span>}</span>
      {label && <span className="absolute bottom-0 right-0.5 text-[8px] leading-none opacity-50">📷</span>}
    </div>
  );
}

/** Todas las claves que el juego busca, por carpeta (para la Galería). */
export const FOTO_KEYS: Record<FotoDir, { readonly title: string; keys: string[] }> = {
  unidades: {
    get title() {
      return L('Unidades', 'Units');
    },
    keys: [
      'master_of_executions',
      'master_of_possession',
      'possessed',
      'legionaries',
      'lord_discordant',
      'chaos_terminators',
      'havocs',
      'obliterators',
      'warpsmith',
      'cultists',
      'forgefiend',
      'defiler',
      'predator',
      'chaos_lord',
      'dark_apostle',
      'daemon_prince',
      'cultist_mob',
      'legionaries_band',
      'accursed_cultists',
      'chosen',
      'raptors',
      'warp_talons',
      'chaos_spawn',
      'helbrute',
      'venomcrawler',
      'rhino',
      'land_raider',
    ],
  },
  naves: {
    get title() {
      return L('Naves', 'Ships');
    },
    keys: [
      'carguero',
      'granCarguero',
      'cientifica',
      'constructora',
      'colonia',
      'lanzadera',
      'barcaza',
      'crucero',
      'corbeta',
      'destructor',
      'fragata',
      'fortaleza',
      'acorazado',
      'nave_imperio',
      'nave_tau',
      'nave_orkos',
      'nave_piratas',
      'nave_defensa',
      'nave_llama',
    ],
  },
  edificios: {
    get title() {
      return L('Edificios', 'Buildings');
    },
    keys: [
      'colonia',
      'silo',
      'prospeccion',
      'granja',
      'agua',
      'mina',
      'oro',
      'diamantes',
      'gas',
      'fundicion',
      'procesado',
      'fabrica',
      'polvorin',
      'armeria',
      'pesada',
      'estacion',
      'laboratorio',
      'centro',
      'biblioteca',
      'carreteras',
      'escuela',
      'arcologia',
      'admin',
      'ocio',
      'altar',
      'coliseo',
      'cuartel',
      'bateria',
      'khorne',
      'tzeentch',
      'nurgle',
      'slaanesh',
    ],
  },
  defensas: {
    get title() {
      return L('Guarnición y logística', 'Garrison & Logistics');
    },
    keys: ['bunker', 'antiaerea', 'escudo', 'minas', 'puesto', 'atalaya', 'ruinas', 'punto', 'chatarra'],
  },
  modulos: {
    get title() {
      return L('Módulos navales', 'Naval Modules');
    },
    keys: ['laser', 'cinetico', 'misiles', 'abordaje', 'escudo', 'blindaje'],
  },
  planetas: {
    get title() {
      return L('Planetas', 'Planets');
    },
    keys: ['colmena', 'forja', 'agricola', 'minero', 'oceanico', 'helado', 'desertico', 'volcanico', 'toxico', 'jardin', 'muerto', 'tumba', 'gaseoso', 'asteroides', 'estacion_cuerpo', 'anomalia'],
  },
  retratos: {
    get title() {
      return L('Retratos', 'Portraits');
    },
    keys: ['imperio', 'tau', 'orkos', 'llama', 'morvax', 'rey', 'cogitadora', 'circe', 'brandt', 'austral', 'ysolda', 'khorne_dios', 'tzeentch_dios', 'nurgle_dios', 'slaanesh_dios'],
  },
  recursos: {
    get title() {
      return L('Recursos', 'Resources');
    },
    keys: ['ceramita', 'alimentos', 'agua', 'bienes', 'armas', 'explosivos', 'oro', 'diamantes', 'adamantium', 'materia'],
  },
  estancias: {
    get title() {
      return L('Estancias del palacio', 'Palace halls');
    },
    keys: ['palacio', 'asamblea', 'asamblea-viva', 'desayuno', 'trono', 'cuartel', 'gabinete', 'biblioteca', 'embajadas', 'inteligencia', 'templo', 'comedor', 'jardin', 'jardin-vacio', 'aposentos', 'duelos'],
  },
};

/** Insignia SVG con la foto de una nave (círculo con aro de color). Si aún no hay foto, dibuja `fallback`. */
export function ShipBadge({ cls, r, color, sel, id, fallback, stroke = 1 }: { cls: string; r: number; color: string; sel?: boolean; id: string; fallback: ReactNode; stroke?: number }) {
  const url = useFoto('naves', cls);
  if (!url) return <>{fallback}</>;
  const cid = `nb-${id}`;
  return (
    <g>
      <defs>
        <clipPath id={cid}>
          <circle r={r} />
        </clipPath>
      </defs>
      <circle r={r + stroke * 1.6} fill="#070304" />
      <image href={url} x={-r * 1.5} y={-r} width={r * 3} height={r * 2} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${cid})`} />
      <circle r={r} fill="none" stroke={sel ? '#fff' : color} strokeWidth={stroke * (sel ? 2 : 1.4)} />
    </g>
  );
}
