// 🤝 Diezmos voluntarios: pedir un crédito al pueblo en la Asamblea y ver lo que se debe.
import { useState } from 'react';
import { getLang, L } from '../i18n';
import { GRES_INFO, type GRes, type GState } from './galaxia/estado';
import { aDevolver, creditBlock, creditos, CREDIT_RES, ipc, jornadasDe, pedirCredito, PLAZO_MAX, saldarCredito, superavit, topeCredito } from './galaxia/creditos';

const fmt = (n: number) => Math.round(n).toLocaleString(getLang() === 'en' ? 'en-US' : 'es-ES');

export default function CreditosPueblo({ g, onChange }: { g: GState; onChange: () => void }) {
  const [k, setK] = useState<GRes>('ceramita');
  const sup = superavit(g, k);
  const [amount, setAmount] = useState(1000);
  const [cuota, setCuota] = useState<number | null>(null);
  const q = cuota ?? Math.max(1, Math.floor(sup / 2));
  const [msg, setMsg] = useState<string | null>(null);
  const why = creditBlock(g, k, amount, q);
  const debe = aDevolver(g, amount);
  const abiertos = creditos(g);
  return (
    <div className="rounded-xl border border-red-900/60 bg-black/75 p-3 text-[13px]">
      <div className="mb-1 font-display text-[13px] font-bold uppercase tracking-widest text-red-300">🤝 {L('Diezmos voluntarios', 'Voluntary tithes')}</div>
      <div className="text-[11px] text-slate-400">
        {L(
          `Los sindicatos te prestan un recurso al momento. Lo devuelves con una cuota fija por jornada que sale de tu superávit de ese recurso, con un interés igual al IPC del pueblo (ahora ${ipc(g)} %), para que la vida anarquista no empeore.`,
          `The unions lend you a resource right away. You repay it with a fixed daily installment taken from that resource's surplus, at interest equal to the people's CPI (now ${ipc(g)}%), so anarchist life does not get worse.`,
        )}
      </div>
      {abiertos.map((c) => (
        <div key={c.id} className="mt-1 flex flex-wrap items-center gap-2 rounded border border-amber-900/50 bg-amber-950/20 px-2 py-1 text-[12px]">
          <span className="flex-1">
            <b className="text-amber-200">{c.synd}</b> · {L(`debes ${fmt(c.debe)} de ${GRES_INFO[c.k].name.toLowerCase()} · ${fmt(c.cuota)}/jornada · quedan ~${jornadasDe(c.debe, c.cuota)} jornadas`, `you owe ${fmt(c.debe)} ${GRES_INFO[c.k].name.toLowerCase()} · ${fmt(c.cuota)}/day · ~${jornadasDe(c.debe, c.cuota)} days left`)}
            {c.impagos > 0 && <span className="text-red-400"> · {L(`${c.impagos} impago(s)`, `${c.impagos} missed`)}</span>}
          </span>
          <button onClick={() => { setMsg(saldarCredito(c.id)); onChange(); }} className="rounded border border-emerald-700/60 px-1.5 text-emerald-200 hover:bg-emerald-900/40">
            {L('Saldar ya', 'Settle now')}
          </button>
        </div>
      ))}
      <div className="mt-2 flex flex-wrap items-end gap-2 text-[12px]">
        <label className="flex flex-col">
          <span className="text-slate-400">{L('Recurso', 'Resource')}</span>
          <select value={k} onChange={(e) => { setK(e.target.value as GRes); setCuota(null); }} className="rounded border border-red-900/60 bg-black px-1 py-0.5">
            {CREDIT_RES.map((r) => (
              <option key={r} value={r}>
                {GRES_INFO[r].name} ({L('superávit', 'surplus')} {fmt(superavit(g, r))})
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col">
          <span className="text-slate-400">{L(`Cantidad (máx. ${fmt(topeCredito(g))})`, `Amount (max ${fmt(topeCredito(g))})`)}</span>
          <input type="number" min={100} step={100} value={amount} onChange={(e) => setAmount(Number(e.target.value))} className="w-24 rounded border border-red-900/60 bg-black px-1 py-0.5" />
        </label>
        <label className="flex flex-col">
          <span className="text-slate-400">{L(`Cuota por jornada (máx. ${fmt(Math.max(0, sup))})`, `Per day (max ${fmt(Math.max(0, sup))})`)}</span>
          <input type="number" min={1} value={q} onChange={(e) => setCuota(Number(e.target.value))} className="w-24 rounded border border-red-900/60 bg-black px-1 py-0.5" />
        </label>
        <button
          disabled={!!why}
          title={why ?? ''}
          onClick={() => { const e = pedirCredito(k, amount, q); setMsg(e ?? L('🤝 Te prestan el recurso: ya está en tu reserva.', '🤝 They lend you the resource: it is in your reserve.')); onChange(); }}
          className="rounded border border-red-700/60 px-2 py-1 font-bold text-red-100 hover:bg-red-900/40 disabled:opacity-40"
        >
          {L('Pedir el crédito', 'Request credit')}
        </button>
      </div>
      <div className="mt-1 text-[11px] text-slate-400">
        {why ??
          L(
            `Devolverás ${fmt(debe)} en ${jornadasDe(debe, q)} jornadas (máx. ${PLAZO_MAX}); tu superávit de ${GRES_INFO[k].name.toLowerCase()} bajará a ${fmt(sup - q)} por jornada hasta saldarlo.`,
            `You will repay ${fmt(debe)} over ${jornadasDe(debe, q)} days (max ${PLAZO_MAX}); your ${GRES_INFO[k].name.toLowerCase()} surplus drops to ${fmt(sup - q)} per day until settled.`,
          )}
      </div>
      {msg && <div className="mt-1 text-[12px] text-amber-200">{msg}</div>}
    </div>
  );
}
