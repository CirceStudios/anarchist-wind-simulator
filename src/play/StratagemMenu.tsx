// Menú de estratagemas: todas las de tu destacamento, cuándo se usan, si puedes ahora y el botón para usarlas.
import { RENEGADE_STRATAGEMS } from '../data/anarchistWindArmy';
import { actionsFor, Step } from './flow';
import { Game, squads, unitName } from './game';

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

/** Las que se pueden PREPARAR: se gastan solas (sin preguntarte) cuando llega su momento. */
const ARM: Record<string, string> = {
  reroll: 'tu próxima tirada fallida: un dado de impactar o herir, una salvación, el test de Pacto Oscuro o la carga',
  obdurate: 'el próximo ataque rival (disparo o combate) contra ti: su FP empeora en 1',
  warpcharged: 'el próximo Avance del Lord Discordant: +6" fijos',
  epic: 'tu próximo combate de un PERSONAJE contra una unidad con líder',
  scour: 'tu próximo combate contra una unidad con líder que pise un objetivo',
  raiders: 'el final de tu próximo combate: la primera unidad que haya peleado se retira',
};

/** Las que no se preparan: te las ofrezco en su momento (y desde aquí puedes contestar). */
const WHEN: Record<string, string> = {
  ingress: 'Te la ofrezco al final del movimiento rival (ronda 2+), si tienes unidades en Reserva: eliges cuál baja.',
  counter: 'Te la ofrezco en el combate rival, justo después de que pegue una de sus unidades: eliges quién contraataca.',
};

interface Props {
  g: Game;
  step: Step | null;
  busy: boolean;
  onArm: (on: boolean, key: string) => void;
  onAnswer: (id: string) => void;
  onUse: (unit: string, action: string) => void;
  onClose: () => void;
}

const btn = 'rounded-lg px-3 py-1.5 text-sm font-bold';

export default function StratagemMenu({ g, step, busy, onArm, onAnswer, onUse, onClose }: Props) {
  const free = !!step?.free && g.turn === 'P' && !busy;
  const mine = free ? squads(g, 'P') : [];
  const armed = (key: string) => (key === 'reroll' ? !!g.cmdArmed : !!g.armed?.includes(key));
  /** Opciones de la pregunta que tienes delante que corresponden a esta estratagema. */
  const offerNow = (name: string) => {
    if (!step?.choice) return [];
    const N = name.toUpperCase();
    const asked = (step.say ?? '').toUpperCase().includes(N);
    return step.choice.filter((c) => c.tone !== 'gray' && (asked || c.label.toUpperCase().includes(N)));
  };
  const nArmed = (g.armed?.length ?? 0) + (g.cmdArmed ? 1 : 0);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-amber-500/40 bg-[#140A0B] p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-1 flex items-baseline justify-between">
          <div className="font-display text-2xl font-bold uppercase tracking-wider text-amber-300">📜 Estratagemas</div>
          <div className="flex items-center gap-3">
            <span className="rounded-lg bg-amber-500/15 px-2.5 py-1 font-bold text-amber-200">⚡ {g.cp.P} PM</span>
            <button onClick={onClose} className="text-xl text-slate-400 hover:text-white">
              ✕
            </button>
          </div>
        </div>
        <div className="mb-3 text-xs text-slate-400">
          <b className="text-emerald-300">Usar ahora</b> si toca en este momento · <b className="text-amber-200">Preparar</b> para que se gaste sola cuando llegue su momento (el PM se paga al usarse) · cada una, una vez por fase.
          {nArmed > 0 && <span className="ml-1 font-bold text-emerald-300">Preparadas: {nArmed}.</span>}
        </div>
        <div className="grid gap-2">
          {[...RENEGADE_STRATAGEMS]
            .map((st, i) => {
              const k = KEY[st.id];
              const now = !!k && (offerNow(st.name).length > 0 || ((k === 'grenades' || k === 'reavers') && mine.some((u) => actionsFor(g, u).some((x) => (k === 'grenades' ? x.id === 'grenades' : x.id === 'charge' && x.label.includes("Reavers'"))))));
              return { st, rank: (now ? 0 : armed(k ?? '') ? 1 : !k ? 3 : 2) * 100 + i };
            })
            .sort((a, b) => a.rank - b.rank)
            .map(({ st }) => {
            const key = KEY[st.id];
            const used = !!key && g.used.includes(`P:${key}`);
            const afford = g.cp.P >= st.cpCost;
            const actions: React.ReactNode[] = [];
            let status = '';
            if (!key) status = 'No aplica a tu lista de 1000 pts (necesita un TRANSPORT).';
            else {
              // 1 · te la están ofreciendo ahora mismo
              for (const c of offerNow(st.name))
                actions.push(
                  <button key={c.id} onClick={() => onAnswer(c.id)} className={`${btn} bg-emerald-600 text-black hover:bg-emerald-500`}>
                    ✔ Usar ahora: {c.label}
                  </button>
                );
              // 2 · Granadas / Reavers' Haste con cualquier unidad que pueda ahora
              if (key === 'grenades' || key === 'reavers')
                for (const u of mine) {
                  const a = actionsFor(g, u).find((x) => (key === 'grenades' ? x.id === 'grenades' : x.id === 'charge' && x.label.includes("Reavers'")));
                  if (a)
                    actions.push(
                      <button key={u} onClick={() => onUse(u, a.id)} className={`${btn} bg-emerald-600 text-black hover:bg-emerald-500`}>
                        ✔ Usar ahora con {unitName(u)}
                      </button>
                    );
                }
              // 3 · preparar
              if (ARM[key])
                actions.push(
                  armed(key) ? (
                    <button key="arm" onClick={() => onArm(false, key)} className={`${btn} bg-white/10 hover:bg-white/15`}>
                      Retirar
                    </button>
                  ) : (
                    <button key="arm" disabled={!afford} onClick={() => onArm(true, key)} className={`${btn} bg-amber-500 text-black hover:bg-amber-400 disabled:opacity-40`}>
                      Preparar
                    </button>
                  )
                );
              if (used) status = 'Ya usada en esta fase.' + (ARM[key] && armed(key) ? ' Sigue preparada para la siguiente.' : '');
              else if (!afford) status = `Te faltan PM (cuesta ${st.cpCost}).`;
              else if (armed(key)) status = `✔ PREPARADA: se gastará sola en ${ARM[key]}.`;
              else if (actions.length > (ARM[key] ? 1 : 0)) status = 'Disponible ahora mismo.';
              else if (ARM[key]) status = `Prepárala y se gastará sola en ${ARM[key]}.`;
              else if (key === 'grenades') status = 'En tu fase de Disparo, con una unidad GRENADES a 8" o menos de un enemigo visible (que no haya disparado).';
              else if (key === 'reavers') status = 'En tu fase de Carga, con una unidad que haya Avanzado y tenga un enemigo a alcance de carga.';
              else status = WHEN[key] ?? '';
            }
            const hot = !!key && !used && afford && (actions.length > 0 || armed(key));
            return (
              <div key={st.id} className={`rounded-xl border p-3 ${armed(key ?? '') ? 'border-emerald-500/60 bg-emerald-500/5' : hot ? 'border-amber-500/40 bg-amber-500/5' : 'border-white/10 bg-white/[0.02] opacity-75'}`}>
                <div className="font-bold">
                  {st.name} <span className="ml-1 rounded bg-white/10 px-1.5 py-0.5 text-[11px] text-amber-200">{st.cpCost} PM</span>
                  <span className="ml-1 text-[11px] text-slate-500">{st.category}</span>
                </div>
                <div className="mt-0.5 text-[12px] text-slate-400">Cuándo: {st.whenText}</div>
                <div className="mt-0.5 text-[13px] text-slate-200">{st.summary}</div>
                <div className={`mt-1 text-[12px] ${armed(key ?? '') ? 'font-bold text-emerald-300' : used || !key ? 'text-slate-500' : 'text-amber-200/90'}`}>{status}</div>
                {actions.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{actions}</div>}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
