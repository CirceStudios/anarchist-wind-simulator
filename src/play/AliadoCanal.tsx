// 🔥 Canal de la aliada en el Comunicador: la Señora de la Pira Vhorska (Legión de la Llama Negra). Contacto desde el turno 1.
// Chat con DeepSeek en su papel y voz Polly propia; regalos de oro (favor) y petición de suministros de guerra.
import { useEffect, useRef, useState } from 'react';
import Foto from './Foto';
import { speak } from './voice';
import { gstate, mineSys, type GState } from './galaxia/estado';
import { AID_COOLDOWN, aidBlock, askAid, GIFT_GOLD, giftBlock, giftLlama, LLAMA_LEADER, LLAMA_NAME, llamaSystems, st, talkLlama } from './galaxia/llama';

export default function AliadoCanal({ g, onNotes }: { g: GState; onNotes: (n: string[]) => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [, bump] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const s = st(g);
  const chat = s.chat ?? [];
  useEffect(() => void box.current?.scrollTo({ top: 1e6 }));
  // primer saludo: si nunca habéis hablado, ella abre el canal
  useEffect(() => {
    if (chat.length) return;
    s.chat!.push({
      who: 'ella',
      text: `«Rey Anarquista. La Llama Negra arde a tu lado desde el primer día. ${llamaSystems(g).length} mundos míos guardan tu flanco. Habla, y te escucharé… mientras seas fuerte.»`,
      turn: g.turn,
    });
    bump((x) => x + 1);
  }, []);
  const send = async () => {
    const t = text.trim();
    if (!t || busy) return;
    setBusy(true);
    setText('');
    const gg = gstate() ?? g;
    const out = await talkLlama(t, { turno: gg.turn, mundos_del_rey: mineSys(gg).length, recursos_del_rey: gg.res, amenaza: gg.threat });
    setBusy(false);
    if (out) speak(out.replace(/[«»]/g, ''), 'vhorska');
    bump((x) => x + 1);
  };
  const gb = giftBlock(g);
  const ab = aidBlock(g);
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <div className="flex items-center gap-3 border-b border-white/10 px-3 py-2">
        <Foto dir="retratos" k="llama" sign={<span className="text-2xl">🔥</span>} name={LLAMA_LEADER} className="h-14 w-14" round />
        <div className="min-w-0 flex-1">
          <div className="font-bold text-orange-300">{LLAMA_LEADER}</div>
          <div className="text-[11px] text-slate-400">
            {LLAMA_NAME} · <span className="text-orange-300">alianza eterna</span> · {llamaSystems(g).length} mundos · {s.gifts} tributos enviados
          </div>
          <div className="mt-1 flex items-center gap-2 text-[11px]">
            <span className="text-slate-400">Favor</span>
            <div className="h-1.5 w-40 rounded bg-white/10">
              <div className="h-1.5 rounded bg-orange-500" style={{ width: `${s.favor ?? 50}%` }} />
            </div>
            <span className="font-mono text-orange-200">{s.favor}</span>
            <span className="text-slate-500">· a más favor, tributos más generosos (cada 5 turnos)</span>
          </div>
        </div>
      </div>
      <div ref={box} className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3 text-[13px]">
        {chat.map((m, i) => (
          <div key={i} className={`flex ${m.who === 'tu' ? 'justify-end' : ''}`}>
            <div className={`max-w-[80%] whitespace-pre-line rounded-lg px-3 py-1.5 ${m.who === 'tu' ? 'bg-red-950/60 text-red-100' : 'border border-orange-600/40 bg-black/40'}`}>
              {m.who === 'ella' && (
                <div className="flex items-center gap-1 text-[10px] font-bold text-orange-300">
                  <Foto dir="retratos" k="llama" sign="🔥" name={LLAMA_LEADER} className="h-5 w-5" round icon /> Vhorska
                  <button onClick={() => speak(m.text.replace(/[«»]/g, ''), 'vhorska')} className="ml-1 text-slate-500 hover:text-orange-200" title="Escuchar">
                    🔊
                  </button>
                </div>
              )}
              {m.text}
            </div>
          </div>
        ))}
        {busy && <div className="text-[12px] italic text-orange-300/70">Vhorska responde entre chispas…</div>}
      </div>
      <div className="space-y-1.5 border-t border-white/10 p-2">
        <div className="flex flex-wrap gap-1.5 text-[12px]">
          <button
            disabled={!!gb}
            title={gb ?? ''}
            onClick={() => (setMsg(giftLlama() ?? `Regalo enviado: +10 de favor.`), bump((x) => x + 1))}
            className="rounded border border-amber-500/50 px-2 py-0.5 text-amber-100 hover:bg-amber-900/40 disabled:opacity-35"
          >
            🪙 Regalarle {GIFT_GOLD.toLocaleString('es-ES')} de oro (+10 favor)
          </button>
          <button
            disabled={!!ab}
            title={ab ?? `Cada ${AID_COOLDOWN} turnos como mucho; cuesta 15 de favor`}
            onClick={() => {
              const r = askAid();
              setMsg(r.err ?? `🔥 Ayuda recibida: ${r.got}.`);
              if (r.got) onNotes([`🔥 La Llama Negra te envía ${r.got}.`]);
              bump((x) => x + 1);
            }}
            className="rounded border border-orange-500/50 px-2 py-0.5 text-orange-100 hover:bg-orange-900/40 disabled:opacity-35"
          >
            ⚔ Pedir suministros de guerra (−15 favor)
          </button>
        </div>
        {msg && <div className="text-[11px] text-orange-200">{msg}</div>}
        <div className="flex gap-2">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void send()}
            placeholder={st(g).closed === g.turn ? '📴 Vhorska ha cerrado el canal: hablad el próximo turno' : 'Habla con Vhorska: pide consejo, planea un ataque, presume de tus victorias…'}
            disabled={st(g).closed === g.turn}
            maxLength={400}
            className="flex-1 rounded border border-white/15 bg-black/60 px-2 py-1 text-[13px]"
          />
          <button disabled={busy || !text.trim()} onClick={() => void send()} className="rounded bg-orange-800 px-3 py-1 text-[12px] font-bold hover:bg-orange-700 disabled:opacity-40">
            {busy ? '…' : 'Transmitir'}
          </button>
        </div>
      </div>
    </div>
  );
}
