// Menú de estratagemas: todas las de tu destacamento, cuándo se usan, si puedes ahora y el botón para usarlas.
import { RENEGADE_STRATAGEMS } from '../data/anarchistWindArmy';
import { actionsFor } from './flow';
import { canUse, Game, squadOf, unitName } from './game';

/** id del PDF → clave del motor (la que se apunta en g.used). */
const KEY: Record<string, string> = {
  warpcharged_engines: 'warpcharged',
  rapid_ingress: 'ingress',
  grenades: 'grenades',
  reavers_haste: 'reavers',
  scour_and_seize: 'scour',
  epic_challenge: 'epic',
  opportunistic_raiders: 'raiders',
  unfailingly_obdurate: 'obdurate',
  counter_offensive: 'counter',
  command_reroll: 'reroll',
};

/** Cuándo te lo ofrece la partida (las que no se lanzan desde aquí). */
const WHEN: Record<string, string> = {
  warpcharged: 'Te lo pregunto al AVANZAR con el Lord Discordant.',
  ingress: 'Te lo ofrezco al final del movimiento rival (ronda 2+), si tienes unidades en Reserva.',
  scour: 'Te lo ofrezco al elegir a quién golpeas en combate con Legionaries.',
  epic: 'Te lo ofrezco al combatir con un personaje.',
  raiders: 'Te lo ofrezco al final del combate, con unidades que hayan peleado.',
  obdurate: 'Te lo ofrezco cuando el rival te apunta, antes de su tirada.',
  counter: 'Te lo ofrezco en el combate rival, tras pegar una de sus unidades.',
};

interface Props {
  g: Game;
  selected: string | null;
  busy: boolean;
  onArm: (on: boolean) => void;
  onUse: (unit: string, action: string) => void;
  onClose: () => void;
}

export default function StratagemMenu({ g, selected, busy, onArm, onUse, onClose }: Props) {
  const sel = selected ? squadOf(g, selected) : null;
  const acts = sel && g.units[sel]?.side === 'P' && g.turn === 'P' && !busy ? actionsFor(g, sel) : [];
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <div className="max-h-[88vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-amber-500/40 bg-[#0f1216] p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-1 flex items-baseline justify-between">
          <div className="font-display text-2xl font-bold uppercase tracking-wider text-amber-300">📜 Estratagemas</div>
          <div className="flex items-center gap-3">
            <span className="rounded-lg bg-amber-500/15 px-2.5 py-1 font-bold text-amber-200">⚡ {g.cp.P} PM</span>
            <button onClick={onClose} className="text-xl text-slate-400 hover:text-white">
              ✕
            </button>
          </div>
        </div>
        <div className="mb-4 text-xs text-slate-400">
          Cada estratagema solo una vez por fase. {sel ? `Unidad seleccionada: ${unitName(sel)}.` : 'Selecciona una unidad para ver las que puede usar ella.'}
        </div>
        <div className="grid gap-2">
          {RENEGADE_STRATAGEMS.map((st) => {
            const key = KEY[st.id];
            const used = !!key && g.used.includes(`P:${key}`);
            const can = !!key && canUse(g, 'P', key, st.cpCost);
            let action: React.ReactNode = null;
            let status = '';
            if (!key) status = 'No aplica a tu lista de 1000 pts (necesita un TRANSPORT).';
            else if (used) status = 'Ya usada en esta fase.';
            else if (g.cp.P < st.cpCost) status = `Te faltan PM (cuesta ${st.cpCost}).`;
            else if (key === 'reroll') {
              status = g.cmdArmed
                ? 'PREPARADO: se gastará en tu próxima tirada fallida (un dado de impactar o herir en tus ataques, una salvación contra el rival, el test de Pacto Oscuro o la carga).'
                : 'Prepáralo y se gastará solo en tu próxima tirada fallida. Si no fallas nada, no gastas el PM.';
              action = g.cmdArmed ? (
                <button onClick={() => onArm(false)} className="rounded-lg bg-white/10 px-3 py-1.5 text-sm font-bold hover:bg-white/15">
                  Retirar
                </button>
              ) : (
                <button onClick={() => onArm(true)} className="rounded-lg bg-amber-500 px-3 py-1.5 text-sm font-bold text-black hover:bg-amber-400">
                  Preparar (1 PM al usarse)
                </button>
              );
            } else if (key === 'grenades' || key === 'reavers') {
              const a = acts.find((x) => (key === 'grenades' ? x.id === 'grenades' : x.id === 'charge' && x.label.includes("Reavers'")));
              if (a && sel) {
                status = `Disponible ahora con ${unitName(sel)}.`;
                action = (
                  <button onClick={() => onUse(sel, a.id)} className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-bold hover:bg-red-500">
                    Usar con {unitName(sel)}
                  </button>
                );
              } else status = key === 'grenades' ? 'En tu fase de Disparo, con una unidad GRENADES a 8" de un enemigo visible.' : 'En tu fase de Carga, con una unidad que haya Avanzado.';
            } else status = WHEN[key] ?? '';
            return (
              <div key={st.id} className={`rounded-xl border p-3 ${can && !used ? 'border-amber-500/40 bg-amber-500/5' : 'border-white/10 bg-white/[0.02] opacity-80'}`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="font-bold">
                      {st.name} <span className="ml-1 rounded bg-white/10 px-1.5 py-0.5 text-[11px] text-amber-200">{st.cpCost} PM</span>
                      <span className="ml-1 text-[11px] text-slate-500">{st.category}</span>
                    </div>
                    <div className="mt-0.5 text-[12px] text-slate-400">Cuándo: {st.whenText}</div>
                    <div className="mt-0.5 text-[13px] text-slate-200">{st.summary}</div>
                    <div className={`mt-1 text-[12px] ${used || !key ? 'text-slate-500' : g.cmdArmed && key === 'reroll' ? 'font-bold text-emerald-300' : 'text-amber-200/90'}`}>{status}</div>
                  </div>
                  {action}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
