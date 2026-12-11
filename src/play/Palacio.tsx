// 🏰 EL PALACIO DE ROCA NEGRA: la partida se juega como un cuento. Se empieza aquí, no en el mapa. El Rey recorre
// las estancias y parlamenta con los personajes; cuando ha decidido, baja a la mesa de mando (el mapa galáctico).
// Cada estancia busca su ilustración en public/estancias/<clave>.jpg; si aún no hay, se ve su emoji y «📷».
import { L, useLang } from '../i18n';
import Foto, { useFoto } from './Foto';
import type { GState } from './galaxia/estado';
import { pol } from './galaxia/politica';
import { dip } from './galaxia/diplomacia';
import { audience } from './galaxia/hitos';
import { circeMood } from './consejo';

export type Estancia = 'asamblea' | 'trono' | 'cuartel' | 'gabinete' | 'biblioteca' | 'comedor' | 'jardin' | 'aposentos' | 'duelos' | 'embajadas' | 'templo' | 'inteligencia';

interface Info {
  k: Estancia;
  sign: string;
  name: () => string;
  who: () => string;
  /** retratos de quien está (claves de public/retratos) */
  caras: string[];
  /** otra imagen si aún no hay la de la estancia */
  alt?: string;
}
export const ESTANCIAS: Info[] = [
  { k: 'asamblea', sign: '🏛', name: () => L('Sala de Asambleas', 'Assembly Hall'), who: () => L('Delegados de las comunas, sindicatos y gobernadores', 'Commune delegates, unions and governors'), caras: [] },
  { k: 'trono', sign: '♛', name: () => L('Salón del Trono', 'Throne Hall'), who: () => L('La sala de gobierno: tus órdenes y la vista rápida', 'The government hall: your orders and the quick view'), caras: ['circe', 'cogitadora'], alt: `${import.meta.env.BASE_URL}art/trono_anarquista.jpg` },
  { k: 'cuartel', sign: '🜏', name: () => L('Cuartel de la Legión', 'Legion Quarters'), who: () => L('Circe, tu hija y lugarteniente', 'Circe, your daughter and lieutenant'), caras: ['circe'] },
  { k: 'gabinete', sign: '⚙', name: () => L('Gabinete de la Cogitadora', 'Cogitator’s Cabinet'), who: () => L('La Cogitadora: consejo, lecciones e informe', 'The Cogitator: advice, lessons and report'), caras: ['cogitadora'] },
  { k: 'biblioteca', sign: '🪶', name: () => L('Biblioteca', 'Library'), who: () => L('La Dama del Recuerdo: rimas, leyendas y su cofre', 'The Lady of Remembrance: rhymes, legends and her chest'), caras: ['dama-recuerdo'] },
  { k: 'embajadas', sign: '📡', name: () => L('Sala de Embajadas', 'Embassy Hall'), who: () => L('Caudillos, la Llama Negra y el enclave pirata', 'Warlords, the Black Flame and the pirate enclave'), caras: ['imperio', 'tau', 'orkos'] },
  { k: 'inteligencia', sign: '🕵', name: () => L('Sala de Inteligencia', 'Intelligence Room'), who: () => L('Espías y Mando Central', 'Spies and Central Command'), caras: [] },
  { k: 'templo', sign: '🕯', name: () => L('Templo', 'Temple'), who: () => L('Los Dioses del Caos, cuando se manifiestan', 'The Chaos Gods, when they manifest'), caras: [] },
  { k: 'comedor', sign: '🍷', name: () => L('Comedor', 'Banquet Hall'), who: () => L('Un banquete con quien invites', 'A banquet with whoever you invite'), caras: [] },
  { k: 'jardin', sign: '🌿', name: () => L('Jardín del Reino', 'Garden of the Realm'), who: () => L('Un paseo con quien quieras', 'A walk with whoever you like'), caras: [], alt: `${import.meta.env.BASE_URL}estancias/jardin-vacio.jpg` },
  { k: 'aposentos', sign: '🕯', name: () => L('Aposentos', 'Chambers'), who: () => L('De noche, con quien quieras', 'At night, with whoever you like'), caras: [] },
  { k: 'duelos', sign: '⚔', name: () => L('Sala de duelos', 'Dueling Hall'), who: () => L('Bátete con quien quieras', 'Fight whoever you like'), caras: [] },
];

/** Avisos de cada estancia: quién te espera. */
function avisos(g: GState): Partial<Record<Estancia, string>> {
  const p = pol(g);
  const calls = dip(g).calls.filter((c) => c.state === 'pendiente' && !c.mine).length;
  const aud = audience(g);
  const a: Partial<Record<Estancia, string>> = {};
  if (p.synd.length || p.assembly.last?.pending) a.asamblea = L(`${p.synd.length} exigencia${p.synd.length === 1 ? '' : 's'}`, `${p.synd.length} demand${p.synd.length === 1 ? '' : 's'}`);
  if (circeMood(g).unread) a.cuartel = L('Circe pide audiencia', 'Circe requests an audience');
  if (calls) a.embajadas = L(`${calls} propuesta${calls === 1 ? '' : 's'}`, `${calls} offer${calls === 1 ? '' : 's'}`);
  if (aud) a.templo = L('Los dioses te llaman', 'The gods summon you');
  return a;
}

function Tarjeta({ e, aviso, cerrada, onGo }: { e: Info; aviso?: string; cerrada?: string; onGo: () => void }) {
  const url = useFoto('estancias', e.k, e.alt ? [e.alt] : []);
  return (
    <button
      onClick={onGo}
      disabled={!!cerrada}
      title={cerrada ?? e.who()}
      className={`group relative aspect-video overflow-hidden rounded-lg border text-left transition ${cerrada ? 'cursor-not-allowed border-white/10 opacity-50' : 'border-red-900/60 hover:-translate-y-0.5 hover:border-red-500 hover:shadow-[0_0_24px_rgba(220,38,38,0.35)]'} ${aviso ? 'ring-2 ring-red-500/70' : ''}`}
    >
      {url ? (
        <img src={url} alt="" className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-105" />
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-br from-red-950/80 to-black">
          <span className="text-4xl opacity-70">{e.sign}</span>
          <span className="mt-1 text-[10px] text-slate-500">📷 public/estancias/{e.k}.jpg</span>
        </div>
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent" />
      {aviso && <span className="absolute right-2 top-2 animate-pulse rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-bold text-white">{aviso}</span>}
      <div className="absolute inset-x-0 bottom-0 p-2.5">
        <div className="font-display text-[15px] font-bold uppercase tracking-wider text-red-200">
          {e.sign} {e.name()}
        </div>
        <div className="flex items-end gap-2">
          <span className="min-w-0 flex-1 text-[11px] leading-tight text-slate-300">{cerrada ?? e.who()}</span>
          <span className="flex -space-x-2">
            {e.caras.map((c) => (
              <Foto key={c} dir="retratos" k={c} sign="·" name={c} className="h-7 w-7 border border-black" round label={false} />
            ))}
          </span>
        </div>
      </div>
    </button>
  );
}

export default function Palacio({ g, onGo, onMesa, onPrologo }: { g: GState; onGo: (k: Estancia) => void; onMesa: () => void; onPrologo: () => void }) {
  useLang();
  const fondo = useFoto('estancias', 'palacio', [`${import.meta.env.BASE_URL}art/trono_anarquista.jpg`]);
  const av = avisos(g);
  const templo = audience(g) ? undefined : L('Cerrado: los dioses solo se manifiestan tras una gran gesta', 'Closed: the gods only manifest after a great deed');
  return (
    <div className="fixed inset-0 z-[124] flex flex-col bg-black text-slate-100">
      {fondo && <div className="absolute inset-0 bg-cover bg-center opacity-25" style={{ backgroundImage: `url(${fondo})` }} />}
      <div className="absolute inset-0 bg-gradient-to-b from-black/80 via-black/60 to-black" />
      <header className="relative flex items-center gap-4 border-b border-red-900/60 px-6 py-3">
        <Foto dir="retratos" k="rey" sign="♛" name={L('El Rey Anarquista', 'The Anarchist King')} className="h-14 w-14 border-2 border-red-700" round label={false} />
        <div className="min-w-0 flex-1">
          <div className="font-display text-2xl font-bold uppercase tracking-[0.25em] text-red-300">{L('Palacio de Roca Negra', 'Black Rock Palace')}</div>
          <div className="text-[13px] text-slate-400">
            {L(`Jornada ${g.turn} · el Rey Anarquista recorre su palacio. Antes de mandar, se parlamenta.`, `Day ${g.turn} · the Anarchist King walks his palace. Before commanding, one parleys.`)}
          </div>
        </div>
        <button
          onClick={onPrologo}
          className="rounded-lg border border-red-900/70 px-3 py-2 text-[13px] text-red-200 hover:bg-red-950/60"
          title={L('Recordar cómo empezó todo: el desayuno y la aclamación en la Asamblea', 'Recall how it all began: the breakfast and the acclamation in the Assembly')}
        >
          📖 {L('Cómo empezó todo', 'How it all began')}
        </button>
        <button
          onClick={onMesa}
          className="rounded-lg border-2 border-red-600 bg-red-950/70 px-5 py-3 font-display text-[15px] font-bold uppercase tracking-widest text-red-100 shadow-[0_0_20px_rgba(220,38,38,0.35)] hover:bg-red-800"
          title={L('Bajar a la mesa de mando: el mapa galáctico, donde se dan las órdenes', 'Go down to the command table: the galactic map, where orders are given')}
        >
          🗺 {L('Mesa de mando', 'Command table')}
        </button>
      </header>
      <div className="relative min-h-0 flex-1 overflow-y-auto p-6">
        <div className="mx-auto grid max-w-[1500px] grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
          {ESTANCIAS.map((e) => (
            <Tarjeta key={e.k} e={e} aviso={av[e.k]} cerrada={e.k === 'templo' ? templo : undefined} onGo={() => onGo(e.k)} />
          ))}
        </div>
      </div>
    </div>
  );
}
