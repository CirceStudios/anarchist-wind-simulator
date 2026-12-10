// 🤝 Negociación de un convoy con un aliado: qué le llevas, qué te trae y su respuesta.
import { useEffect, useState } from 'react';
import { L } from '../i18n';
import { bagText, galaxy, gstate } from './galaxia/estado';
import { fleetById } from './galaxia/flotas';
import { allyFavor, allyLeader, allyName, allyVoice, fairRatio, negotiate, preview } from './galaxia/comercio';
import { speak } from './voice';
import { LEADER } from './galaxia/diplomacia';

export default function ComercioAliado({ fleetId, onClose }: { fleetId: string; onClose: () => void }) {
  const g = gstate();
  const f = g ? fleetById(g, fleetId) : undefined;
  const c = f?.convoy;
  const [, bump] = useState(0);
  const [voice, setVoice] = useState('');
  const [res, setRes] = useState<{ ok: boolean; text: string } | null>(null);
  const pv = g && f ? preview(g, f) : null;
  useEffect(() => {
    if (!g || !f || !c?.ally || !pv) return;
    let live = true;
    const al = c.ally;
    void allyVoice(al, pv.give, pv.take, c.deal?.ratio ?? 1, fairRatio(g, al)).then((t) => {
      if (!live) return;
      setVoice(t);
      speak(t, al === 'llama' ? 'vhorska' : LEADER[al].voice);
    });
    return () => {
      live = false;
    };
    // la voz solo al abrir la negociación
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!g || !f || !c?.ally || !pv) return null;
  const a = c.ally;
  const gal = galaxy(g);
  const act = (how: 'proponer' | 'pedir' | 'ofrecer') => {
    const r = negotiate(fleetId, how);
    setRes(r);
    bump((x) => x + 1);
  };
  const done = !!c.deal?.ok;
  return (
    <div className="fixed inset-0 z-[175] flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <div className="w-full max-w-lg space-y-3 rounded-xl border border-red-700/60 bg-[#0b0506] p-4 text-[13px] text-slate-200 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2">
          <span className="font-display text-lg font-bold uppercase text-red-300">🤝 {L('Trato de convoy', 'Convoy deal')}</span>
          <button onClick={onClose} className="ml-auto text-slate-400 hover:text-white">
            ✕
          </button>
        </div>
        <div className="text-[12px] text-slate-400">
          {f.name}: {gal.byId[c.a].name} ⇄ {gal.byId[c.b].name} · {allyName(a)} · {L('simpatía', 'favour')} {Math.round(allyFavor(g, a))}/100
        </div>
        {voice && (
          <div className="rounded border border-red-900/50 bg-red-950/20 px-3 py-2 italic text-red-100">
            <span className="not-italic font-bold text-red-300">{allyLeader(a)}:</span> {voice}
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded border border-white/10 bg-white/[0.03] p-2">
            <div className="text-[11px] uppercase tracking-wider text-slate-400">{L('A la ida le llevas', 'Outbound you deliver')}</div>
            <div className="mt-1 text-amber-200">{bagText(pv.give) || L('nada: a tu sector no le sobra lo que pide', 'nothing: your sector has no surplus of what they need')}</div>
          </div>
          <div className="rounded border border-white/10 bg-white/[0.03] p-2">
            <div className="text-[11px] uppercase tracking-wider text-slate-400">{L('A la vuelta te trae', 'Return trip brings')}</div>
            <div className="mt-1 text-emerald-200">{bagText(pv.take) || '—'}</div>
          </div>
        </div>
        <div className="text-[11px] text-slate-500">
          {L(
            'Cada viaje se recalcula solo: lleva lo que a tu sector le sobra de lo que ella necesita y trae lo que a ella le sobra y a ti te falta, con la proporción pactada. Esto es el primer viaje.',
            'Each trip recalculates itself: it carries what your sector has spare of what they need and brings back what they have spare and you lack, at the agreed rate. This is the first trip.',
          )}{' '}
          {L('Proporción', 'Rate')}: ×{(c.deal?.ratio ?? 1).toFixed(2)}
          {c.deal?.perm ? (
            <div className="mt-1 text-emerald-300">
              🤝 {L(`Tratado permanente: firmado sin negociar; mejora un 2 % por viaje (hasta ×${(c.deal.perm + 0.15).toFixed(2)}).`, `Permanent treaty: signed without haggling; improves 2% per trip (up to ×${(c.deal.perm + 0.15).toFixed(2)}).`)}
            </div>
          ) : null}
        </div>
        {res && <div className={`rounded px-2 py-1 text-[12px] ${res.ok ? 'bg-emerald-950/40 text-emerald-200' : 'bg-red-950/40 text-red-200'}`}>{res.text}</div>}
        {!done ? (
          <div className="flex flex-wrap gap-2">
            <button onClick={() => act('proponer')} className="rounded border border-red-500/60 bg-red-900/40 px-3 py-1.5 font-bold text-red-100 hover:bg-red-800/60">
              {L('Proponer el trato', 'Propose the deal')}
            </button>
            <button
              onClick={() => act('pedir')}
              disabled={!!c.deal?.asked}
              title={L('Pide un 20 % más. Solo lo acepta si te aprecia de verdad (simpatía 65+); si no, se molesta un poco.', 'Ask for 20% more. Accepted only with real favour (65+); otherwise they get slightly annoyed.')}
              className="rounded border border-amber-600/50 px-3 py-1.5 text-amber-200 hover:bg-amber-900/30 disabled:opacity-40"
            >
              {L('Pedir más', 'Ask for more')}
            </button>
            <button onClick={() => act('ofrecer')} title={L('Le das un 15 % más: lo aprueba y sube su simpatía (+4).', 'You give 15% more: approved and their favour rises (+4).')} className="rounded border border-emerald-600/50 px-3 py-1.5 text-emerald-200 hover:bg-emerald-900/30">
              {L('Ser generoso', 'Be generous')}
            </button>
          </div>
        ) : (
          <button onClick={onClose} className="rounded border border-emerald-600/50 bg-emerald-950/40 px-3 py-1.5 font-bold text-emerald-100">
            {L('¡Trato hecho! El convoy zarpa', 'Deal! The convoy sets sail')}
          </button>
        )}
      </div>
    </div>
  );
}
