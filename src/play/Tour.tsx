// 🔦 Tutorial con foco: oscurece toda la pantalla salvo el elemento que se explica (data-tour="…"), lo narra en voz
// alta (Polly) y, si quieres, avanza solo cuando termina la frase. Cada paso puede preparar la pantalla antes
// (abrir un desplegable, seleccionar un planeta…).
import { isTyping } from '../utils/typing';
import { useEffect, useLayoutEffect, useState } from 'react';
import { L } from '../i18n';
import { hush, setVoiceEnabled, speak, speaking, voiceAvailable, type VoiceRole } from './voice';

export interface TourStep {
  target: string | string[]; // valores de data-tour; si son varios, el foco abarca todos
  title: string;
  text: string;
  before?: () => void;
}

type Box = { x: number; y: number; w: number; h: number };

function measure(target: string | string[]): Box | null {
  const ids = Array.isArray(target) ? target : [target];
  let box: Box | null = null;
  for (const id of ids) {
    for (const el of document.querySelectorAll(`[data-tour="${id}"]`)) {
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      if (!box) box = { x: r.left, y: r.top, w: r.width, h: r.height };
      else {
        const x = Math.min(box.x, r.left);
        const y = Math.min(box.y, r.top);
        box = { x, y, w: Math.max(box.x + box.w, r.right) - x, h: Math.max(box.y + box.h, r.bottom) - y };
      }
    }
  }
  return box;
}

export default function Tour({ steps, voice, onClose }: { steps: TourStep[]; voice: VoiceRole; onClose: () => void }) {
  const [i, setI] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [auto, setAuto] = useState(true);
  const [vw, setVw] = useState({ w: window.innerWidth, h: window.innerHeight });
  const step = steps[i];

  // la voz se enciende al empezar el tutorial (el clic del jugador permite el sonido)
  useEffect(() => {
    void voiceAvailable().then((ok) => ok && setVoiceEnabled(true));
    return () => hush();
  }, []);

  useLayoutEffect(() => {
    step.before?.();
    let n = 0;
    let id = 0;
    // espera a que el desplegable o el panel se pinte y lo sigue si se mueve
    const tick = () => {
      setBox(measure(step.target));
      setVw({ w: window.innerWidth, h: window.innerHeight });
      if (++n < 12) id = window.setTimeout(tick, 80);
    };
    tick();
    hush();
    const t = window.setTimeout(() => speak(`${step.title}. ${step.text}`, voice), 250);
    return () => {
      clearTimeout(id);
      clearTimeout(t);
    };
  }, [i]);

  // avance automático: cuando acaba la frase, al siguiente paso
  useEffect(() => {
    if (!auto) return;
    let heard = false;
    const started = Date.now();
    const id = window.setInterval(() => {
      if (speaking()) heard = true;
      else if ((heard && Date.now() - started > 1500) || Date.now() - started > 4000 + step.text.length * 70) {
        clearInterval(id);
        if (i < steps.length - 1) setI(i + 1);
      }
    }, 400);
    return () => clearInterval(id);
  }, [i, auto]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (isTyping(e)) return;
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setI((n) => Math.min(steps.length - 1, n + 1));
      if (e.key === 'ArrowLeft') setI((n) => Math.max(0, n - 1));
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  const pad = 6;
  const b = box ? { x: box.x - pad, y: box.y - pad, w: box.w + pad * 2, h: box.h + pad * 2 } : null;
  const cardW = Math.min(420, vw.w - 24);
  // la tarjeta va donde haya sitio: debajo, encima, a un lado o centrada
  let cx = (vw.w - cardW) / 2;
  let cy = vw.h / 2 - 100;
  if (b) {
    const below = vw.h - (b.y + b.h);
    if (b.h > vw.h * 0.6) {
      const right = vw.w - (b.x + b.w);
      cx = right > cardW + 24 ? b.x + b.w + 12 : b.x > cardW + 24 ? b.x - cardW - 12 : (vw.w - cardW) / 2;
      cy = right > cardW + 24 || b.x > cardW + 24 ? Math.max(12, b.y + 20) : vw.h - 230;
    } else if (below > 230) {
      cy = b.y + b.h + 12;
      cx = b.x + b.w / 2 - cardW / 2;
    } else {
      cy = Math.max(12, b.y - 222);
      cx = b.x + b.w / 2 - cardW / 2;
    }
    cx = Math.max(12, Math.min(vw.w - cardW - 12, cx));
  }
  return (
    <div className="fixed inset-0 z-[300]">
      {/* bloquea los clics fuera de la tarjeta */}
      <div className="absolute inset-0" onClick={(e) => e.stopPropagation()} />
      {b ? (
        <div
          className="pointer-events-none absolute rounded-xl ring-2 ring-amber-400 transition-all duration-300"
          style={{ left: b.x, top: b.y, width: b.w, height: b.h, boxShadow: '0 0 0 200vmax rgba(0,0,0,0.84), 0 0 30px rgba(251,191,36,0.5)' }}
        />
      ) : (
        <div className="pointer-events-none absolute inset-0 bg-black/80" />
      )}
      <div className="absolute rounded-2xl border border-amber-400/60 bg-[#120c16] p-4 text-slate-100 shadow-2xl" style={{ left: cx, top: cy, width: cardW }}>
        <div className="mb-1 flex items-center gap-2">
          <span className="font-mono text-[11px] text-slate-500">
            {i + 1}/{steps.length}
          </span>
          <span className="font-display text-base font-bold uppercase tracking-wider text-amber-300">{step.title}</span>
        </div>
        <div className="text-[13px] leading-snug text-slate-200">{step.text}</div>
        <div className="mt-3 flex items-center gap-2">
          <button onClick={() => setI(Math.max(0, i - 1))} disabled={i === 0} className="rounded border border-white/15 px-2 py-1 text-[12px] disabled:opacity-30">
            ◀
          </button>
          <button onClick={() => speak(`${step.title}. ${step.text}`, voice)} className="rounded border border-white/15 px-2 py-1 text-[12px]" title={L('Repetir', 'Repeat')}>
            🔊
          </button>
          <label className="flex items-center gap-1 text-[11px] text-slate-400">
            <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> {L('avanza solo', 'auto-advance')}
          </label>
          <button onClick={onClose} className="ml-auto text-[12px] text-slate-400 hover:text-white">
            {L('Salir', 'Exit')}
          </button>
          {i < steps.length - 1 ? (
            <button onClick={() => setI(i + 1)} className="rounded bg-amber-600 px-3 py-1 text-[12px] font-bold text-black hover:bg-amber-500">
              {L('Siguiente ▶', 'Next ▶')}
            </button>
          ) : (
            <button onClick={onClose} className="rounded bg-amber-600 px-3 py-1 text-[12px] font-bold text-black hover:bg-amber-500">
              {L('¡A la Cruzada!', 'To the Crusade!')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
