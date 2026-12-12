// 🔥 Canal de la aliada en el Comunicador: la Señora de la Pira Vhorska (Legión de la Llama Negra). Contacto desde el turno 1.
// Chat con DeepSeek en su papel y voz Polly propia; regalos de oro (favor) y petición de suministros de guerra.
import ConDama from './ConDama';
import { useEffect, useRef, useState } from 'react';
import { getLang, L, useLang } from '../i18n';
import Foto from './Foto';
import { speakMsg } from './voice';
import { gstate, mineSys, type GState } from './galaxia/estado';
import { AlmaBar, SecretoNota, TonoTag } from './alma/AlmaUI';
import { VHORSKA } from './alma/fichas';
import { AID_COOLDOWN, aidBlock, askAid, GIFT_GOLD, giftBlock, giftLlama, invitacionBlock, invitarBanquete, llamaLeader, llamaName, llamaSystems, st, talkLlama } from './galaxia/llama';

export default function AliadoCanal({ g, onNotes }: { g: GState; onNotes: (n: string[]) => void }) {
  useLang();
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
      text: L(
        `«Rey Anarquista. La Llama Negra arde a tu lado desde el primer día. ${llamaSystems(g).length} mundos míos guardan tu flanco. Habla, y te escucharé… mientras seas fuerte.»`,
        `"Anarchist King. The Black Flame burns beside you from day one. ${llamaSystems(g).length} of my worlds guard your flank. Speak, and I will listen… so long as you remain strong."`,
      ),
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
    const out = await talkLlama(t, { turno: gg.turn, mundos_del_rey: mineSys(gg).length, amenaza: gg.threat });
    setBusy(false);
    const said = gstate() && st(gstate()!).chat?.at(-1);
    if (out) speakMsg(said && said.who === 'ella' ? said : { text: out }, 'vhorska');
    bump((x) => x + 1);
  };
  const gb = giftBlock(g);
  const ab = aidBlock(g);
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <div className="flex items-center gap-3 border-b border-white/10 px-3 py-2">
        <Foto dir="retratos" k="llama" sign={<span className="text-2xl">🔥</span>} name={llamaLeader()} className="h-14 w-14" round />
        <div className="min-w-0 flex-1">
          <div className="font-bold text-orange-300">{llamaLeader()}</div>
          <div className="text-[11px] text-slate-400">
            {llamaName()} · <span className="text-orange-300">{L('alianza eterna', 'eternal alliance')}</span> · {llamaSystems(g).length} {L('mundos', 'worlds')} · {s.gifts} {L('tributos enviados', 'tributes sent')}
          </div>
          <div className="mt-1 flex items-center gap-2 text-[11px]">
            <span className="text-slate-400">{L('Favor', 'Favor')}</span>
            <div className="h-1.5 w-40 rounded bg-white/10">
              <div className="h-1.5 rounded bg-orange-500" style={{ width: `${s.favor ?? 50}%` }} />
            </div>
            <span className="font-mono text-orange-200">{s.favor}</span>
            <span className="text-slate-500">· {L('a más favor, tributos más generosos (cada 5 turnos)', 'higher favor yields more generous tributes (every 5 turns)')}</span>
          </div>
          {/* Turbopepino: cómo se siente ahora hacia el Rey */}
          <AlmaBar alma={s.alma!} ficha={VHORSKA} />
        </div>
      </div>
      <div ref={box} className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3 text-[13px]">
        {chat.map((m, i) => (
          <div key={i} className={`flex ${m.who === 'tu' ? 'justify-end' : ''}`}>
            <div className={`max-w-[80%] whitespace-pre-line rounded-lg px-3 py-1.5 ${m.who === 'tu' ? 'bg-red-950/60 text-red-100' : 'border border-orange-600/40 bg-black/40'}`}>
              {m.who === 'ella' && (
                <div className="flex items-center gap-1 text-[10px] font-bold text-orange-300">
                  <Foto dir="retratos" k="llama" sign="🔥" name={llamaLeader()} className="h-5 w-5" round icon /> Vhorska
                  <TonoTag tono={m.tono} nuevo={m.nuevo} />
                  <button onClick={() => speakMsg(m, 'vhorska')} className="ml-1 text-slate-500 hover:text-orange-200" title={L('Escuchar', 'Listen')}>
                    🔊
                  </button>
                </div>
              )}
              <ConDama text={m.text} />
              <SecretoNota id={m.secreto} ficha={VHORSKA} />
            </div>
          </div>
        ))}
        {busy && <div className="text-[12px] italic text-orange-300/70">{L('Vhorska responde entre chispas…', 'Vhorska replies amidst sparks…')}</div>}
      </div>
      <div className="space-y-1.5 border-t border-white/10 p-2">
        <div className="flex flex-wrap gap-1.5 text-[12px]">
          <button
            disabled={!!gb}
            title={gb ?? ''}
            onClick={() => (setMsg(giftLlama() ?? L('Regalo enviado: +10 de favor.', 'Gift sent: +10 favor.')), bump((x) => x + 1))}
            className="rounded border border-amber-500/50 px-2 py-0.5 text-amber-100 hover:bg-amber-900/40 disabled:opacity-35"
          >
            🪙 {L(`Regalarle ${GIFT_GOLD.toLocaleString('es-ES')} de oro (+10 favor)`, `Gift ${GIFT_GOLD.toLocaleString(getLang() === 'en' ? 'en-US' : 'es-ES')} gold (+10 favor)`)}
          </button>
          <button
            disabled={!!ab}
            title={ab ?? L(`Cada ${AID_COOLDOWN} turnos como mucho; cuesta 15 de favor`, `At most once every ${AID_COOLDOWN} turns; costs 15 favor`)}
            onClick={() => {
              const r = askAid();
              setMsg(r.err ?? L(`🔥 Ayuda recibida: ${r.got}.`, `🔥 Aid received: ${r.got}.`));
              if (r.got) onNotes([L(`🔥 La Llama Negra te envía ${r.got}.`, `🔥 The Black Flame sends you ${r.got}.`)]);
              bump((x) => x + 1);
            }}
            className="rounded border border-orange-500/50 px-2 py-0.5 text-orange-100 hover:bg-orange-900/40 disabled:opacity-35"
          >
            ⚔ {L('Pedir suministros de guerra (−15 favor)', 'Request war supplies (−15 favor)')}
          </button>
          <button
            disabled={!!invitacionBlock(g) || busy}
            title={invitacionBlock(g) ?? L('Invitación formal: lo que escribas en la caja va como motivo. Ella decide si acepta.', 'Formal invitation: whatever you type in the box goes as the reason. She decides whether to accept.')}
            onClick={async () => {
              setBusy(true);
              const motivo = text;
              setText('');
              const r = await invitarBanquete(motivo);
              setBusy(false);
              if ('err' in r) setMsg(r.err);
              else {
                setMsg(r.acepta ? L('🍷 ¡Acepta! El banquete te espera en el Comedor del palacio (con ella ya sentada).', '🍷 She accepts! The banquet awaits in the palace Banquet Hall (with her already seated).') : L('🍷 Rechaza la invitación… por ahora.', '🍷 She declines the invitation… for now.'));
                speakMsg({ text: r.texto }, 'vhorska');
                if (r.acepta) onNotes([L('🍷 Vhorska acepta tu invitación a un banquete: ve al Comedor del palacio.', '🍷 Vhorska accepts your banquet invitation: go to the palace Banquet Hall.')]);
              }
              bump((x) => x + 1);
            }}
            className="rounded border border-rose-500/50 px-2 py-0.5 text-rose-100 hover:bg-rose-900/40 disabled:opacity-35"
          >
            🍷 {L('Invitarla formalmente a un banquete', 'Formally invite her to a banquet')}
          </button>
        </div>
        {msg && <div className="text-[11px] text-orange-200">{msg}</div>}
        <div className="flex gap-2">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void send()}
            placeholder={
              st(g).closed === g.turn
                ? L('📴 Vhorska ha cerrado el canal: hablad el próximo turno', '📴 Vhorska has closed the channel: speak next turn')
                : L('Habla con Vhorska: pide consejo, planea un ataque, presume de tus victorias…', 'Speak with Vhorska: ask counsel, plan an attack, boast of your victories…')
            }
            disabled={st(g).closed === g.turn}
            maxLength={400}
            className="flex-1 rounded border border-white/15 bg-black/60 px-2 py-1 text-[13px]"
          />
          <button disabled={busy || !text.trim()} onClick={() => void send()} className="rounded bg-orange-800 px-3 py-1 text-[12px] font-bold hover:bg-orange-700 disabled:opacity-40">
            {busy ? '…' : L('Transmitir', 'Transmit')}
          </button>
        </div>
      </div>
    </div>
  );
}
