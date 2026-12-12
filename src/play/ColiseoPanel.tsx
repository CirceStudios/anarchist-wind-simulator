// 🏟 El Coliseo de las Comunas: monta exhibiciones (gladiadores, 🍍 el Día de la Piña), elige cautivo e invitados de la corte,
// y míralas como una película: la arena se pinta golpe a golpe mientras la cronista narra y la grada ruge.
import { useEffect, useMemo, useRef, useState } from 'react';
import { L, useLang } from '../i18n';
import Foto from './Foto';
import Ilustracion from './Ilustracion';
import * as sfx from './sfx';
import { hush, speakScene, speaking } from './voice';
import { bagText, type GState } from './galaxia/estado';
import { caraDe, sentables } from './galaxia/cuento';
import { nombreDe } from './galaxia/becquer';
import type { Quien } from './alma/red';
import { CAUTIVO_PRECIO, cautivoBlock, col, coliseos, COL_ESPERA, comprarCautivo, montarExhibicion, mundoColiseo, SHOW_COST, SHOW_INFO, showBlock, type Exhibicion, type Golpe, type ShowKind } from './galaxia/coliseo';

export default function ColiseoPanel({ g, onClose, onNotes }: { g: GState; onClose: () => void; onNotes: (n: string[]) => void }) {
  useLang();
  const [, bump] = useState(0);
  const [kind, setKind] = useState<ShowKind>('gladiadores');
  const [cautivo, setCautivo] = useState<string>('');
  const [invs, setInvs] = useState<Quien[]>([]);
  const [deseo, setDeseo] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [ver, setVer] = useState<Exhibicion | null>(null);
  const c = col(g);
  const corte = sentables(g);
  useEffect(() => {
    if (!cautivo && c.cautivos.length) setCautivo(c.cautivos[0].id);
  }, [c.cautivos.length]);
  const why = showBlock(g, kind, kind === 'pina' ? cautivo : undefined);
  const montar = async () => {
    setBusy(true);
    setMsg('');
    const r = await montarExhibicion(kind, { cautivo: kind === 'pina' ? cautivo : undefined, invitados: invs, deseo });
    setBusy(false);
    if ('err' in r) return setMsg(r.err);
    onNotes([L(`🏟 ${SHOW_INFO[kind].sign} ${r.titulo}: ${r.efectos.split('\n')[0]}.`, `🏟 ${SHOW_INFO[kind].sign} ${r.titulo}: ${r.efectos.split('\n')[0]}.`)]);
    setDeseo('');
    setVer(r);
  };
  if (ver) return <Pelicula g={g} ex={ver} onEnd={() => (setVer(null), bump((x) => x + 1))} />;
  return (
    <div className="fixed inset-0 z-[130] overflow-y-auto bg-black/90 p-4" onClick={onClose}>
      <div className="mx-auto max-w-4xl rounded-2xl border border-red-900/60 bg-[#120708] p-5 text-slate-100 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-start gap-3">
          <div className="flex-1">
            <div className="font-display text-2xl font-bold uppercase tracking-wider text-red-400">🏟 {L('Coliseo de las Comunas', 'Coliseum of the Communes')}</div>
            <div className="text-[12px] text-slate-400">
              {coliseos(g)
                ? L(`${coliseos(g)} coliseo${coliseos(g) > 1 ? 's' : ''} (${mundoColiseo(g)}). Una exhibición cada ${COL_ESPERA} jornadas: el pueblo la recuerda y los dioses miran.`, `${coliseos(g)} coliseum${coliseos(g) > 1 ? 's' : ''} (${mundoColiseo(g)}). One exhibition every ${COL_ESPERA} days: the people remember and the gods watch.`)
                : L('Aún no tienes ningún Coliseo: levántalo en un mundo tuyo (lo desbloquea Ley Marcial).', 'You have no Coliseum yet: build one on one of your worlds (unlocked by Martial Law).')}
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg border border-white/20 px-3 py-1 text-sm hover:bg-white/10">
            ✕
          </button>
        </div>

        <div className="grid gap-4 md:grid-cols-[1fr_280px]">
          <section className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-2">
              {(Object.keys(SHOW_INFO) as ShowKind[]).map((k) => (
                <button key={k} onClick={() => setKind(k)} className={`rounded-xl border p-3 text-left ${kind === k ? 'border-red-500 bg-red-950/50' : 'border-white/10 bg-black/40 hover:bg-white/5'}`}>
                  <div className="font-display text-sm font-bold uppercase tracking-wider text-red-200">
                    {SHOW_INFO[k].sign} {SHOW_INFO[k].name()}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400">{SHOW_INFO[k].text()}</div>
                  <div className="mt-1 text-[11px] text-amber-200">{bagText(SHOW_COST[k])}</div>
                </button>
              ))}
            </div>
            {kind === 'pina' && (
              <div className="rounded-lg border border-white/10 bg-black/40 p-2 text-[12px]">
                <div className="mb-1 font-bold text-red-200">⛓ {L('El cautivo', 'The captive')}</div>
                {c.cautivos.length ? (
                  <select value={cautivo} onChange={(e) => setCautivo(e.target.value)} className="w-full rounded border border-white/20 bg-black px-2 py-1">
                    {c.cautivos.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.rango} {x.nombre} · {x.origen}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="text-slate-400">{L('Las mazmorras están vacías: captura oficiales venciendo al Imperio o cómpralos a los piratas.', 'The dungeons are empty: capture officers by defeating the Imperium or buy them from the pirates.')}</div>
                )}
              </div>
            )}
            <div className="rounded-lg border border-white/10 bg-black/40 p-2 text-[12px]">
              <div className="mb-1 font-bold text-red-200">👑 {L('Al palco, con el Rey', 'To the box, with the King')}</div>
              <div className="flex flex-wrap gap-1.5">
                {corte.map((q) => {
                  const on = invs.includes(q);
                  return (
                    <button
                      key={q}
                      onClick={() => setInvs((x) => (on ? x.filter((y) => y !== q) : x.length < 4 ? [...x, q] : x))}
                      className={`flex items-center gap-1 rounded-full border px-2 py-0.5 ${on ? 'border-red-400 bg-red-900/50 text-red-100' : 'border-white/15 text-slate-300 hover:bg-white/5'}`}
                    >
                      <Foto dir="retratos" k={caraDe(q)} sign="👤" name={nombreDe(g, q)} className="h-5 w-5" round icon />
                      {nombreDe(g, q)}
                    </button>
                  );
                })}
                {!corte.length && <span className="text-slate-500">{L('No hay nadie en la corte.', 'There is no one at court.')}</span>}
              </div>
            </div>
            <input
              value={deseo}
              onChange={(e) => setDeseo(e.target.value)}
              placeholder={L('Lo que quiere ver el Rey (opcional): «que el orko pelee con una mano atada», «que lo juzgue el pueblo»…', 'What the King wants to see (optional): “the ork fights one-handed”, “let the people judge him”…')}
              className="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-sm outline-none focus:border-red-500/60"
            />
            <button disabled={!!why || busy} title={why ?? ''} onClick={() => void montar()} className="w-full rounded-lg bg-red-800 px-4 py-2 font-display font-bold uppercase tracking-wider hover:bg-red-700 disabled:opacity-40">
              {busy ? L('Los gladiadores se arman y la grada se llena…', 'Gladiators arm up and the stands fill…') : `${SHOW_INFO[kind].sign} ${L('¡Que empiece el espectáculo!', 'Let the show begin!')}`}
            </button>
            {(msg || why) && <div className="text-[12px] text-red-300">{msg || why}</div>}
          </section>

          <aside className="space-y-3 text-[12px]">
            <div className="rounded-lg border border-white/10 bg-black/40 p-2">
              <div className="mb-1 font-bold text-red-200">⛓ {L('Mazmorras', 'Dungeons')}</div>
              {c.cautivos.map((x) => (
                <div key={x.id} className="border-b border-white/5 py-0.5">
                  <b>{x.rango}</b> {x.nombre}
                  <div className="text-[10px] text-slate-500">{x.origen}</div>
                </div>
              ))}
              {!c.cautivos.length && <div className="text-slate-500">{L('Vacías.', 'Empty.')}</div>}
              <button
                disabled={!!cautivoBlock(g)}
                title={cautivoBlock(g) ?? ''}
                onClick={() => (setMsg(comprarCautivo() ?? L('⛓ Morvax te vende un alto cargo imperial: ya está en las mazmorras.', '⛓ Morvax sells you an Imperial dignitary: already in the dungeons.')), bump((x) => x + 1))}
                className="mt-1 w-full rounded border border-purple-500/50 px-2 py-0.5 text-purple-100 hover:bg-purple-900/40 disabled:opacity-40"
              >
                ☠ {L(`Comprar uno a los piratas (${bagText({ oro: CAUTIVO_PRECIO })})`, `Buy one from the pirates (${bagText({ oro: CAUTIVO_PRECIO })})`)}
              </button>
            </div>
            <div className="rounded-lg border border-white/10 bg-black/40 p-2">
              <div className="mb-1 font-bold text-red-200">🎞 {L('Exhibiciones', 'Exhibitions')}</div>
              {[...c.shows].reverse().map((x) => (
                <button key={x.id} onClick={() => setVer(x)} className="block w-full border-b border-white/5 py-0.5 text-left hover:text-red-200">
                  ▶ {SHOW_INFO[x.kind].sign} {x.titulo} <span className="text-[10px] text-slate-500">· {L('jornada', 'day')} {x.turn}</span>
                </button>
              ))}
              {!c.shows.length && <div className="text-slate-500">{L('Ninguna todavía.', 'None yet.')}</div>}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

// ───────── la película: la arena pintada golpe a golpe ─────────
const W = 720;
const H = 420;
const CX = W / 2;
const CY = H / 2 + 20;
const COLORS = ['#ef4444', '#f59e0b', '#22d3ee', '#a3e635', '#e879f9', '#f97316'];
const rnd = (n: number) => {
  const x = Math.sin(n * 9301 + 49297) * 233280;
  return x - Math.floor(x);
};
type Mancha = { x: number; y: number; r: number; o: number };

export function Pelicula({ g, ex, onEnd }: { g: GState; ex: Exhibicion; onEnd: () => void }) {
  useLang();
  const [i, setI] = useState(-1);
  const [fin, setFin] = useState(false);
  const [rapido, setRapido] = useState(false);
  const invNames = ex.invitados.map((q) => nombreDe(g, q));
  const fighters = ex.luchadores.length ? ex.luchadores : ['?'];
  const home = useMemo(() => fighters.map((_, k) => ({ x: CX + Math.cos((k / fighters.length) * Math.PI * 2 + Math.PI) * 150, y: CY + Math.sin((k / fighters.length) * Math.PI * 2 + Math.PI) * 70 })), [ex.id]);
  const [pos, setPos] = useState(home);
  const [vivos, setVivos] = useState<Set<number>>(new Set());
  const [muertos, setMuertos] = useState<Set<number>>(new Set());
  const [manchas, setManchas] = useState<Mancha[]>([]);
  const [flash, setFlash] = useState<number | null>(null);
  const [salto, setSalto] = useState(0);
  const [pina, setPina] = useState<{ from: number; to: number; k: number } | null>(null);
  const [habla, setHabla] = useState<number | null>(null);
  const t0 = useRef(0);
  const box = useRef<HTMLDivElement>(null);
  const idx = (name?: string) => {
    if (!name) return -1;
    const n = name.toLowerCase();
    return fighters.findIndex((f) => f.toLowerCase() === n || f.toLowerCase().includes(n) || n.includes(f.toLowerCase().split(/[ ,]/)[0]));
  };
  const invIdx = (name?: string) => (name ? invNames.findIndex((f) => f.toLowerCase().includes(name.toLowerCase()) || name.toLowerCase().includes(f.toLowerCase())) : -1);
  // la grada murmura todo el rato
  useEffect(() => {
    sfx.preload('asamblea_ovacion', 'asamblea_abucheo', 'espada_sierra', 'grito_carga', 'grito_muerte', 'puno', 'choque', 'grito_orko');
    const stop = sfx.loop('asamblea_murmullo', 0.2);
    hush();
    speakScene(ex.titulo, 'becquer');
    const k = setTimeout(() => setI(0), 1800);
    return () => (stop(), hush(), clearTimeout(k));
  }, [ex.id]);
  // cada golpe: se pinta, suena y se narra
  useEffect(() => {
    if (i < 0) return;
    if (i >= ex.golpes.length) {
      setFin(true);
      speakScene(ex.final, 'becquer');
      void sfx.sample('asamblea_ovacion', { vol: 0.7 });
      return;
    }
    const b: Golpe = ex.golpes[i];
    const q = idx(b.quien);
    const c = idx(b.contra);
    t0.current = Date.now();
    if (!rapido) speakScene(b.t, 'becquer');
    box.current?.scrollTo({ top: 1e6, behavior: 'smooth' });
    const splat = (k: number, n: number, big = 1) =>
      setManchas((m) => [
        ...m,
        ...Array.from({ length: n }, (_, j) => ({ x: (pos[k]?.x ?? CX) + (rnd(i * 31 + j) - 0.5) * 70 * big, y: (pos[k]?.y ?? CY) + (rnd(i * 17 + j + 5) - 0.5) * 40 * big, r: 2 + rnd(i * 7 + j) * 7 * big, o: 0.55 + rnd(j + i) * 0.4 })),
      ].slice(-160));
    if (q >= 0) setVivos((v) => new Set(v).add(q));
    if (c >= 0) setVivos((v) => new Set(v).add(c));
    switch (b.a) {
      case 'entrada':
        void sfx.sample(b.quien && /ork/i.test(b.quien) ? 'grito_orko' : 'grito_carga', { vol: 0.4 });
        setSalto((x) => x + 1);
        break;
      case 'carga':
        if (q >= 0 && c >= 0) setPos((p) => p.map((v, k) => (k === q ? { x: p[c].x + (p[q].x < p[c].x ? -34 : 34), y: p[c].y + (rnd(i) - 0.5) * 20 } : v)));
        void sfx.sample('grito_carga', { vol: 0.5 });
        break;
      case 'golpe':
        if (c >= 0) setFlash(c);
        if (c >= 0) splat(c, 4);
        void sfx.sample(rnd(i) < 0.6 ? 'espada_sierra' : 'puno', { vol: 0.55 });
        break;
      case 'sangre':
        splat(c >= 0 ? c : q >= 0 ? q : 0, 14, 1.4);
        void sfx.sample('choque', { vol: 0.45 });
        break;
      case 'muerte': {
        const k = c >= 0 ? c : q; // muere «contra» (o «quien», si muere solo)
        if (k >= 0) (setMuertos((m) => new Set(m).add(k)), splat(k, 22, 1.8));
        void sfx.sample('grito_muerte', { vol: 0.6 });
        setTimeout(() => void sfx.sample('asamblea_ovacion', { vol: 0.6 }), 700);
        setSalto((x) => x + 1);
        break;
      }
      case 'pina':
        if (c >= 0) setPina({ from: q >= 0 ? q : -1, to: c, k: i });
        setTimeout(() => (c >= 0 && splat(c, 10), void sfx.sample('grito_muerte', { vol: 0.55 })), 900);
        setTimeout(() => void sfx.sample('asamblea_ovacion', { vol: 0.8 }), 1300);
        setSalto((x) => x + 1);
        break;
      case 'ovacion':
        void sfx.sample('asamblea_ovacion', { vol: 0.7 });
        setSalto((x) => x + 1);
        break;
      case 'abucheo':
        void sfx.sample('asamblea_abucheo', { vol: 0.6 });
        break;
      case 'invitado':
        setHabla(invIdx(b.quien));
        break;
      case 'perdon':
        void sfx.sample('asamblea_aplauso', { vol: 0.6 });
        break;
    }
    const dur = rapido ? 1300 : Math.max(2600, b.t.length * 58);
    const iv = setInterval(() => {
      if (Date.now() - t0.current < dur || (!rapido && speaking() && Date.now() - t0.current < dur * 3)) return;
      clearInterval(iv);
      setFlash(null);
      setHabla(null);
      setI((x) => x + 1);
    }, 250);
    return () => clearInterval(iv);
  }, [i]);
  const cur = i >= 0 && i < ex.golpes.length ? ex.golpes[i] : null;
  const crowd = useMemo(() => Array.from({ length: 150 }, (_, k) => ({ a: (k / 150) * Math.PI * 2, r: 1 + (k % 3) * 0.06, c: ['#7f1d1d', '#450a0a', '#991b1b', '#1c1917'][k % 4] })), []);
  return (
    <div className="fixed inset-0 z-[140] flex flex-col bg-black p-3 text-slate-100">
      <style>{`@keyframes salta{0%,100%{transform:translateY(0)}40%{transform:translateY(-7px)}}@keyframes cae{to{transform:rotate(90deg) translateY(6px);opacity:.55}}@keyframes vuela{from{offset-distance:0%}to{offset-distance:100%}}@keyframes tiembla{0%,100%{transform:translateX(0)}25%{transform:translateX(-4px)}75%{transform:translateX(4px)}}`}</style>
      <div className="mb-2 flex items-center gap-3">
        <div className="flex-1 font-display text-xl font-bold uppercase tracking-wider text-red-400">
          🏟 {SHOW_INFO[ex.kind].sign} {ex.titulo}
        </div>
        <button onClick={() => setRapido((x) => !x)} className="rounded border border-white/20 px-2 py-1 text-[12px] hover:bg-white/10">
          {rapido ? L('▶ Narrada', '▶ Narrated') : L('⏩ Rápida', '⏩ Fast')}
        </button>
        <button onClick={() => (hush(), onEnd())} className="rounded border border-white/20 px-3 py-1 text-[12px] hover:bg-white/10">
          {fin ? L('Salir ✕', 'Leave ✕') : L('⏭ Saltar', '⏭ Skip')}
        </button>
      </div>
      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[1fr_360px]">
        <div className="relative min-h-0 overflow-hidden rounded-xl border border-red-900/50 bg-[#0b0505]">
          <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full">
            <defs>
              <radialGradient id="arena" cx="50%" cy="55%" r="60%">
                <stop offset="0%" stopColor="#a8875a" />
                <stop offset="100%" stopColor="#5b4327" />
              </radialGradient>
            </defs>
            {/* la grada */}
            <ellipse cx={CX} cy={CY} rx={340} ry={190} fill="#1a0b0b" stroke="#3f1010" strokeWidth={3} />
            {crowd.map((p, k) => (
              <circle
                key={`${k}-${salto}`}
                cx={CX + Math.cos(p.a) * 312 * p.r}
                cy={CY + Math.sin(p.a) * 170 * p.r}
                r={5}
                fill={p.c}
                style={{ animation: salto ? `salta ${0.4 + (k % 5) * 0.08}s ease-in-out ${(k % 7) * 0.05}s 3` : undefined, transformBox: 'fill-box' }}
              />
            ))}
            {/* el palco del Rey */}
            <rect x={CX - 70} y={CY - 205} width={140} height={26} rx={5} fill="#3b0d0d" stroke="#ef4444" strokeWidth={1.5} />
            <text x={CX} y={CY - 188} textAnchor="middle" fontSize={11} fill="#fecaca">
              ♛ {L('Palco del Rey', 'King’s box')}
              {invNames.length ? ` · ${invNames.join(', ')}` : ''}
            </text>
            {/* la arena */}
            <ellipse cx={CX} cy={CY} rx={265} ry={128} fill="url(#arena)" stroke="#2a1a0c" strokeWidth={6} />
            {manchas.map((m, k) => (
              <circle key={k} cx={m.x} cy={m.y} r={m.r} fill="#7f0000" opacity={m.o} />
            ))}
            {/* los luchadores */}
            {fighters.map((f, k) => {
              const p = pos[k] ?? home[k];
              const dead = muertos.has(k);
              const show = vivos.has(k) || dead || fin;
              return (
                <g key={k} style={{ transform: `translate(${p.x}px, ${p.y}px)`, transition: 'transform 0.9s cubic-bezier(.3,1.4,.5,1)', opacity: show ? 1 : 0.15 }}>
                  <g style={{ animation: dead ? 'cae 0.9s forwards' : flash === k ? 'tiembla 0.15s 4' : undefined, transformBox: 'fill-box', transformOrigin: 'center' }}>
                    <circle r={17} fill={dead ? '#3f3f46' : COLORS[k % COLORS.length]} stroke={flash === k ? '#fff' : '#0b0505'} strokeWidth={flash === k ? 4 : 2} />
                    <text y={6} textAnchor="middle" fontSize={16}>
                      {dead ? '💀' : /ork/i.test(f) ? '👹' : /bestia|beast|disform|warp/i.test(f) ? '🐺' : ex.kind === 'pina' && k === 0 ? '🎖' : '⚔'}
                    </text>
                  </g>
                  <text y={32} textAnchor="middle" fontSize={10} fill={dead ? '#a1a1aa' : '#fde68a'} style={{ paintOrder: 'stroke', stroke: '#000', strokeWidth: 3 }}>
                    {f.length > 28 ? `${f.slice(0, 27)}…` : f}
                  </text>
                </g>
              );
            })}
            {/* 🍍 */}
            {pina && (
              <text key={pina.k} fontSize={30} style={{ offsetPath: `path('M ${pina.from >= 0 ? pos[pina.from].x : CX} ${pina.from >= 0 ? pos[pina.from].y - 30 : CY - 200} Q ${CX} ${CY - 170} ${pos[pina.to].x} ${pos[pina.to].y}')`, animation: 'vuela 0.9s ease-in forwards' }}>
                🍍
              </text>
            )}
          </svg>
          {cur && (
            <div className="pointer-events-none absolute inset-x-4 bottom-3 rounded-lg bg-black/75 px-4 py-2 text-center font-serif text-[17px] italic text-slate-100 shadow-lg">
              {habla !== null && habla >= 0 && (
                <Foto dir="retratos" k={caraDe(ex.invitados[habla])} sign="👤" name={invNames[habla]} className="mx-auto mb-1 h-12 w-12" round />
              )}
              {cur.t}
            </div>
          )}
        </div>
        <div ref={box} className="min-h-0 space-y-2 overflow-y-auto rounded-xl border border-white/10 bg-black/60 p-3 text-[13px]">
          {ex.cautivo && <div className="text-[11px] text-red-300">⛓ {ex.cautivo}</div>}
          {ex.golpes.slice(0, Math.max(0, i + 1)).map((b, k) => (
            <p key={k} className={k === i ? 'text-slate-100' : 'text-slate-400'}>
              {b.t}
            </p>
          ))}
          {fin && (
            <div className="border-t border-red-900/50 pt-2">
              <p className="font-serif text-[15px] italic text-slate-100">{ex.final}</p>
              <Ilustracion id={`coliseo_${ex.id}`} texto={`${ex.titulo}. ${ex.final}`} estancia="coliseo" className="mt-2" />
              <div className="mt-2 whitespace-pre-line text-[11px] text-amber-200">{ex.efectos}</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
