// Creador de ejércitos, fase D: la pantalla para montar, guardar y cargar listas (Caos para ti o para Circe; Space
// Marines para el Cogitador). Lee el catálogo de 11ª y valida en vivo con las reglas de la fase B.
import { fotoFicha } from './fotoAlias';
import { useFoto } from './Foto';
import { useEffect, useMemo, useState } from 'react';
import { CATALOGO, costeUnidad, cuantas, equipar, etiquetaES, FACCION_NOMBRE, fichasDe } from '../data/catalogo/catalogo';
import { DESTACAMENTOS, destacamento, dpLista, FORMATOS, mejoras, puedeLlevar, puntosLista, validarLista, type Formato, type Lista, type UnidadLista } from '../data/catalogo/listas';
import type { Eleccion, Faccion, Ficha, Rol } from '../data/catalogo/tipos';
import { getLang, L } from '../i18n';
import { MINI_PHOTOS } from '../tutorial/TutorialBoard';
import { borrarLista, cargarListas, desdeBase, duplicarLista, guardarLista, listaVacia } from './listasGuardadas';
import { listaATexto, textoALista } from './listaTexto';
import type { ResultadoSim } from './sim/simular';

const ROL: Record<Rol, string> = {
  get character() { return L('Personajes', 'Characters'); },
  get epic() { return L('Personajes épicos', 'Epic Heroes'); },
  get battleline() { return L('Línea de batalla', 'Battleline'); },
  get infantry() { return L('Infantería', 'Infantry'); },
  get mounted() { return L('Montados', 'Mounted'); },
  get vehicle() { return L('Vehículos', 'Vehicles'); },
  get monster() { return L('Monstruos', 'Monsters'); },
  get transport() { return L('Transportes', 'Transports'); },
};
const ORDEN: Rol[] = ['character', 'epic', 'battleline', 'infantry', 'mounted', 'monster', 'vehicle', 'transport'];
const LADO: Record<Faccion, string> = {
  get csm() { return L('Caos · tu banda o la de Circe', 'Chaos · your warband or Circe’s'); },
  get sm() { return L('Space Marines · el ejército del Cogitador', 'Space Marines · the Cogitator’s army'); },
};

const btn = 'rounded-lg border border-white/15 px-2.5 py-1 text-sm text-slate-200 hover:bg-white/10 disabled:opacity-40';
const on = (b: boolean) => (b ? 'border-red-500 bg-red-950/60 font-bold text-red-100' : 'border-white/10 text-slate-300 hover:bg-white/5');
const dice = (d: unknown) => String(d);

/** Retrato: la foto de la miniatura si el simulador la tiene; si no, una ficha con las iniciales. */
function Retrato({ f, size = 40 }: { f: Ficha; size?: number }) {
  const pintada = useFoto('unidades', fotoFicha(f.id)); // 🎨 la foto de su ficha (public/unidades/<ficha>.jpg)
  const photo = (f.simId && MINI_PHOTOS[f.simId]) || pintada;
  if (photo) return <img src={photo} alt="" style={{ width: size, height: size }} className="shrink-0 rounded-full border border-red-500/60 object-cover" />;
  const ini = f.name
    .replace(/\b(Squad|With|Jump|Packs|of|the|in|on)\b/gi, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('');
  return (
    <div style={{ width: size, height: size, fontSize: size * 0.36 }} className="flex shrink-0 items-center justify-center rounded-full border border-red-500/50 bg-gradient-to-br from-red-950 to-black font-display font-bold text-red-300">
      {ini}
    </div>
  );
}

function Perfil({ f, u }: { f: Ficha; u?: UnidadLista }) {
  const s = f.stats;
  const ws = equipar(f, u?.models ?? f.sizes[0].models, u?.picks ?? []);
  const cell = 'px-1.5 py-0.5 text-center';
  return (
    <div className="text-xs">
      <div className="mb-2 flex items-center gap-3">
        <Retrato f={f} size={56} />
        <div>
          <div className="font-display text-lg font-bold uppercase text-red-300">{f.name}</div>
          <div className="text-slate-400">
            {ROL[f.role]} · {f.sizes.map((x) => `${x.models} ${L(`mini${x.models > 1 ? 's' : ''}`, `model${x.models > 1 ? 's' : ''}`)}: ${x.points} pts`).join(' · ')} · {L('peana', 'base')} {f.ovalMm ? f.ovalMm.join('×') : f.baseMm} mm
          </div>
        </div>
      </div>
      <table className="mb-2 w-full border border-white/10">
        <thead className="bg-red-950/40 text-red-200">
          <tr>{['M', L('R', 'T'), 'Sv', 'Inv', 'FNP', L('H', 'W'), L('L', 'Ld'), L('CO', 'OC')].map((h) => <th key={h} className={cell}>{h}</th>)}</tr>
        </thead>
        <tbody>
          <tr className="text-slate-100">
            <td className={cell}>{s.movement}"</td>
            <td className={cell}>{s.toughness}</td>
            <td className={cell}>{s.save}+</td>
            <td className={cell}>{s.invuln ? `${s.invuln}+` : '—'}</td>
            <td className={cell}>{s.fnp ? `${s.fnp}+` : '—'}</td>
            <td className={cell}>{s.woundsPerModel}</td>
            <td className={cell}>{s.leadership}+</td>
            <td className={cell}>{s.oc}</td>
          </tr>
        </tbody>
      </table>
      <table className="mb-2 w-full border border-white/10">
        <thead className="bg-red-950/40 text-red-200">
          <tr>
            <th className="px-1.5 text-left">{L('Arma', 'Weapon')}{u ? L(' (con este equipo)', ' (with this wargear)') : ''}</th>
            {['×', L('Alc', 'Rng'), 'A', L('HA', 'Skill'), L('F', 'S'), L('FP', 'AP'), 'D'].map((h) => <th key={h} className={cell}>{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {ws.map((w) => (
            <tr key={w.id} className="border-t border-white/5 text-slate-200">
              <td className="px-1.5">
                {w.name}
                {(w.abilities.length > 0 || w.notes) && <div className="text-[10px] text-amber-300/80">{[...w.abilities, w.notes].filter(Boolean).join(' · ').replace(/_/g, ' ')}</div>}
              </td>
              <td className={cell}>{w.countInUnit}</td>
              <td className={cell}>{w.type === 'MELEE' ? L('CaC', 'Melee') : `${w.rangeInches}"`}</td>
              <td className={cell}>{dice(w.attacks)}</td>
              <td className={cell}>{w.skill ? `${w.skill}+` : 'N/A'}</td>
              <td className={cell}>{w.strength}</td>
              <td className={cell}>{w.ap}</td>
              <td className={cell}>{dice(w.damage)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {(f.abilities.length > 0 || f.keywords.length > 0) && (
        <div className="mb-1 text-[11px] text-slate-400">
          {f.abilities.join(' · ').replace(/_/g, ' ')}
          {f.abilities.length > 0 && ' — '}
          {f.keywords.join(', ')}
        </div>
      )}
      {f.leads && <div className="mb-1 text-[11px] text-emerald-300/80">{L('Puede unirse a:', 'Can lead:')} {f.leads.map((x) => CATALOGO[x]?.name ?? x).join(', ')}</div>}
      <ul className="space-y-1">
        {f.rules.map(([n, t]) => (
          <li key={n}>
            <span className="font-bold text-red-200">{n}.</span> <span className="text-slate-300">{t}</span>
          </li>
        ))}
      </ul>
      <a href={f.source} target="_blank" rel="noreferrer" className="mt-1 inline-block text-[10px] text-slate-500 underline">
        {L('Ficha en Wahapedia', 'Wahapedia Datasheet')}
      </a>
    </div>
  );
}

/** El equipo de una unidad: cada opción de su ficha, con cuántas miniaturas la toman y qué arma. */
function Equipo({ f, u, set }: { f: Ficha; u: UnidadLista; set: (picks: Eleccion[]) => void }) {
  const choices = f.options?.choices ?? [];
  if (!choices.length) return null;
  const wname = (id: string) => f.options?.weapons.find((w) => w.id === id)?.name ?? f.weapons.find((w) => w.id === id)?.name ?? id;
  return (
    <div className="mt-2 space-y-1.5 border-t border-white/5 pt-2">
      {choices.map((c) => {
        const max = cuantas(c.max, u.models);
        if (max < 1) return null;
        const mine = u.picks.map((p, i) => ({ p, i })).filter((x) => x.p.option === c.id);
        const total = mine.reduce((s, x) => s + x.p.models, 0);
        const one = (c.pick ?? 'one') === 'one';
        return (
          <div key={c.id} className="text-xs">
            <div className="flex items-center gap-2">
              <span className="flex-1 text-slate-300">
                {L(etiquetaES(c.label), c.label)}
                <span className="text-slate-500">
                  {' '}
                  · {L('hasta', 'up to')} {max}
                  {c.points ? ` · +${c.points} pts ${L('c/u', 'each')}` : ''}
                </span>
              </span>
              {(!one || c.gives.length === 1) && mine.length === 0 ? (
                <button className={btn} onClick={() => set([...u.picks, { option: c.id, ...(one ? { weapon: c.gives[0] } : {}), models: 1 }])}>
                  {L('+ tomar', '+ take')}
                </button>
              ) : (
                one &&
                total < max && (
                  <button className={btn} onClick={() => set([...u.picks, { option: c.id, weapon: c.gives[0], models: 1 }])}>
                    {L('+ arma', '+ weapon')}
                  </button>
                )
              )}
            </div>
            {mine.map(({ p, i }) => (
              <div key={i} className="ml-3 mt-1 flex flex-wrap items-center gap-1.5">
                {one && c.gives.length > 1 ? (
                  <select value={p.weapon} onChange={(e) => set(u.picks.map((x, j) => (j === i ? { ...x, weapon: e.target.value } : x)))} className="rounded border border-white/15 bg-black px-1.5 py-0.5 text-xs">
                    {c.gives.map((g) => (
                      <option key={g} value={g}>
                        {wname(g)}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="text-amber-200">{c.gives.map(wname).join(' + ')}</span>
                )}
                <button className={btn} disabled={p.models <= 1} onClick={() => set(u.picks.map((x, j) => (j === i ? { ...x, models: x.models - 1 } : x)))}>
                  −
                </button>
                <span className="w-16 text-center">
                  {p.models} {L(`mini${p.models > 1 ? 's' : ''}`, `model${p.models > 1 ? 's' : ''}`)}
                </span>
                <button className={btn} disabled={total >= max} onClick={() => set(u.picks.map((x, j) => (j === i ? { ...x, models: x.models + 1 } : x)))}>
                  +
                </button>
                <button className={btn} onClick={() => set(u.picks.filter((_, j) => j !== i))} title={L('Quitar esta opción', 'Remove this option')}>
                  ✕
                </button>
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}

/** 📋 Exportar la lista como texto (con su código) o importar una compartida. */
function TextoLista({ l, modo, onImport, onClose }: { l: Lista; modo: 'export' | 'import'; onImport: (n: Lista, avisos: string[]) => void; onClose: () => void }) {
  const [txt, setTxt] = useState(modo === 'export' ? listaATexto(l) : '');
  const [msg, setMsg] = useState('');
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col gap-2 rounded-xl border border-red-900/60 bg-[#120809] p-4" onClick={(e) => e.stopPropagation()}>
        <div className="font-display text-lg font-bold uppercase tracking-wider text-red-300">{modo === 'export' ? L('📋 Exportar lista', '📋 Export list') : L('📥 Importar lista', '📥 Import list')}</div>
        <div className="text-xs text-slate-400">
          {modo === 'export'
            ? L('Cópialo y compártelo. La última línea (AW1:…) es el código exacto: con ella se importa la lista tal cual, con su equipo.', 'Copy and share it. The last line (AW1:…) is the exact code: it imports the list as is, wargear included.')
            : L('Pega una lista exportada (con su línea AW1:…) o escribe una a mano, una unidad por línea: «Legionaries (10)».', 'Paste an exported list (with its AW1:… line) or write one by hand, one unit per line: "Legionaries (10)".')}
        </div>
        <textarea value={txt} onChange={(e) => setTxt(e.target.value)} readOnly={modo === 'export'} className="min-h-[18rem] flex-1 rounded border border-white/15 bg-black p-2 font-mono text-xs text-slate-200" />
        {msg && <div className="text-sm text-amber-300">{msg}</div>}
        <div className="flex justify-end gap-2">
          {modo === 'export' ? (
            <button className={btn} onClick={() => void navigator.clipboard?.writeText(txt).then(() => setMsg(L('✔ Copiada al portapapeles.', '✔ Copied to clipboard.')), () => setMsg(L('No pude copiarla: selecciónala y cópiala a mano.', 'Could not copy: select and copy it by hand.')))}>
              {L('Copiar', 'Copy')}
            </button>
          ) : (
            <button
              className="rounded-lg bg-red-600 px-4 py-1 font-bold text-white hover:bg-red-500"
              onClick={() => {
                const r = textoALista(txt);
                if (r.error || !r.lista) return setMsg(r.error ?? '');
                onImport(r.lista, r.avisos ?? []);
              }}
            >
              {L('Importar', 'Import')}
            </button>
          )}
          <button className={btn} onClick={onClose}>
            {L('Cerrar', 'Close')}
          </button>
        </div>
      </div>
    </div>
  );
}

/** ⚔ Prueba rápida: la lista contra la base del rival (Cogitador o Circe), motor contra motor, en un Web Worker. */
function PruebaLista({ l, onClose }: { l: Lista; onClose: () => void }) {
  const N = l.format === 3000 ? 2 : l.format === 2000 ? 3 : 5;
  const [res, setRes] = useState<ResultadoSim[]>([]);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    const w = new Worker(new URL('./sim/simLista.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (ev: MessageEvent<{ r?: ResultadoSim; done?: boolean }>) => {
      if (ev.data.r) setRes((x) => [...x, ev.data.r!]);
      if (ev.data.done) setDone(true);
    };
    w.onerror = (e) => setErr(String(e.message ?? e));
    w.postMessage({ lista: l, n: N, lang: getLang() });
    return () => w.terminate();
  }, [l, N]);
  const mio = l.faction === 'csm' ? 'P' : 'E';
  const gan = res.filter((r) => r.ganador === mio).length;
  const perd = res.filter((r) => r.ganador && r.ganador !== mio).length;
  const rival = l.faction === 'csm' ? L('la lista base del Cogitador', "the Cogitator's base list") : L('tu Anarchist Wind (la de Circe)', "your Anarchist Wind (Circe's)");
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <div className="w-full max-w-xl space-y-2 rounded-xl border border-red-900/60 bg-[#120809] p-4" onClick={(e) => e.stopPropagation()}>
        <div className="font-display text-lg font-bold uppercase tracking-wider text-red-300">{L('⚔ Comprobar la lista', '⚔ Test the list')}</div>
        <div className="text-sm text-slate-300">
          {L(`${N} partidas de ${l.format} puntos contra ${rival}, motor contra motor (sin DeepSeek). Orientativo: el motor juega peor que una persona.`, `${N} games at ${l.format} points against ${rival}, engine vs engine (no DeepSeek). A rough guide: the engine plays worse than a person.`)}
        </div>
        <div className="space-y-1 font-mono text-xs">
          {res.map((r, i) => (
            <div key={i} className={r.err ? 'text-amber-300' : r.ganador === mio ? 'text-emerald-300' : r.ganador ? 'text-red-300' : 'text-slate-300'}>
              {i + 1}. {r.err ? `⚠ ${r.err}` : `${r.ganador === mio ? L('Victoria', 'Win') : r.ganador ? L('Derrota', 'Loss') : L('Empate', 'Draw')} ${mio === 'P' ? `${r.vp.P}–${r.vp.E}` : `${r.vp.E}–${r.vp.P}`} · ${L('ronda', 'round')} ${r.ronda} · ${r.motivo}`}
            </div>
          ))}
          {!done && !err && <div className="animate-pulse text-slate-400">{L(`Jugando la partida ${res.length + 1} de ${N}…`, `Playing game ${res.length + 1} of ${N}…`)}</div>}
          {err && <div className="text-amber-300">⚠ {err}</div>}
        </div>
        {done && (
          <div className="font-display text-base font-bold text-red-200">
            {L(`Resultado: ${gan} victoria(s), ${perd} derrota(s), ${res.length - gan - perd} empate(s).`, `Result: ${gan} win(s), ${perd} loss(es), ${res.length - gan - perd} draw(s).`)}
          </div>
        )}
        <div className="flex justify-end">
          <button className={btn} onClick={onClose}>
            {L('Cerrar', 'Close')}
          </button>
        </div>
      </div>
    </div>
  );
}

export function ArmyBuilder({ initial, onClose }: { initial?: Lista; onClose: (saved?: Lista) => void }) {
  const [lists, setLists] = useState<Lista[]>(cargarListas);
  const [l, setL] = useState<Lista>(() => initial ?? lists[0] ?? listaVacia('csm'));
  const [dirty, setDirty] = useState(false);
  const [view, setView] = useState<string | null>(null);
  const [viewUid, setViewUid] = useState<string | null>(null);
  const [filtro, setFiltro] = useState('');
  const [texto, setTexto] = useState<'export' | 'import' | null>(null);
  const [prueba, setPrueba] = useState(false);
  const [aviso, setAviso] = useState('');

  const upd = (n: Lista) => {
    setL(n);
    setDirty(true);
  };
  const updUnit = (uid: string, ch: Partial<UnidadLista>) => upd({ ...l, units: l.units.map((u) => (u.uid === uid ? { ...u, ...ch } : u)) });

  const pts = puntosLista(l);
  const errores = useMemo(() => validarLista(l), [l]);
  const ms = mejoras(l.faction, l.detachments);
  const fichas = fichasDe(l.faction).filter((f) => !filtro || f.name.toLowerCase().includes(filtro.toLowerCase()));
  const fmt = FORMATOS[l.format];

  const add = (f: Ficha) => {
    let n = 1;
    const base = f.id.replace(/^(sm|csm)_/, '');
    while (l.units.some((u) => u.uid === `${base}${n > 1 ? n : ''}`)) n++;
    const uid = `${base}${n > 1 ? n : ''}`;
    const isChar = f.keywords.includes('CHARACTER');
    upd({ ...l, units: [...l.units, { uid, ficha: f.id, models: f.sizes[0].models, picks: [], ...(isChar && !l.units.some((u) => u.warlord) ? { warlord: true } : {}) }] });
    setView(f.id);
    setViewUid(uid);
  };
  const remove = (uid: string) => upd({ ...l, units: l.units.filter((u) => u.uid !== uid).map((u) => (u.joins === uid ? { ...u, joins: undefined } : u)) });
  const save = () => {
    setLists(guardarLista(l));
    setDirty(false);
  };
  const open = (n: Lista) => {
    if (dirty && !confirm(L('Hay cambios sin guardar en esta lista. ¿Descartarlos?', 'You have unsaved changes in this list. Discard them?'))) return;
    setL(n);
    setDirty(false);
    setView(null);
    setViewUid(null);
  };
  const toggleDet = (id: string) => upd({ ...l, detachments: l.detachments.includes(id) ? l.detachments.filter((d) => d !== id) : [...l.detachments, id], units: l.units.map((u) => ({ ...u })) });

  const vf = view ? CATALOGO[view] : null;
  const vu = viewUid ? l.units.find((u) => u.uid === viewUid) : undefined;
  const pct = Math.min(100, (pts / l.format) * 100);

  return (
    <div className="fixed inset-0 z-[80] flex flex-col bg-[#0d0607] text-slate-100">
      {texto && (
        <TextoLista
          l={l}
          modo={texto}
          onClose={() => setTexto(null)}
          onImport={(n, avisos) => {
            setTexto(null);
            open(n);
            setDirty(true);
            setAviso(avisos.join(' '));
          }}
        />
      )}
      {prueba && <PruebaLista l={l} onClose={() => setPrueba(false)} />}
      {/* cabecera */}
      <div className="flex flex-wrap items-center gap-3 border-b border-red-900/50 bg-black/60 px-4 py-2">
        <div className="font-display text-xl font-bold uppercase tracking-wider text-red-400">{L('🛠 Creador de ejércitos', '🛠 Army Builder')}</div>
        <input value={l.name} onChange={(e) => upd({ ...l, name: e.target.value })} className="min-w-[14rem] flex-1 rounded border border-white/15 bg-black px-2 py-1 font-display text-lg" />
        <div className="flex gap-1">
          {(Object.keys(FORMATOS) as unknown as Formato[]).map((k) => (
            <button key={k} onClick={() => upd({ ...l, format: Number(k) as Formato })} className={`rounded-lg border px-2.5 py-1 text-sm ${on(l.format === Number(k))}`}>
              {FORMATOS[k].label}
            </button>
          ))}
        </div>
        <button className={btn} onClick={() => setPrueba(true)} disabled={!l.units.length || errores.length > 0} title={errores.length ? L('Arregla antes los problemas de la lista', 'Fix the list issues first') : L('Unas partidas rápidas motor contra motor con esta lista', 'A few quick engine-vs-engine games with this list')}>
          {l.faction === 'csm' ? L('⚔ Comprobar contra el Cogitador', '⚔ Test vs the Cogitator') : L('⚔ Comprobar contra Circe', '⚔ Test vs Circe')}
        </button>
        <button onClick={save} disabled={!dirty} className="rounded-lg bg-red-600 px-4 py-1.5 font-bold text-white hover:bg-red-500 disabled:opacity-40">
          {L('💾 Guardar', '💾 Save')}
        </button>
        <button
          onClick={() => {
            if (dirty && !confirm(L('Hay cambios sin guardar. ¿Salir sin guardarlos?', 'Unsaved changes. Exit without saving?'))) return;
            onClose(dirty ? undefined : lists.find((x) => x.id === l.id));
          }}
          className={btn}
        >
          {L('✕ Cerrar', '✕ Close')}
        </button>
      </div>
      {/* barra de puntos */}
      <div className="flex items-center gap-3 border-b border-white/5 px-4 py-1.5 text-sm">
        <span className="text-slate-400">{FACCION_NOMBRE[l.faction]}</span>
        <div className="h-3 flex-1 overflow-hidden rounded-full bg-white/10">
          <div className={`h-full ${pts > l.format ? 'bg-red-500' : 'bg-gradient-to-r from-red-800 to-red-500'}`} style={{ width: `${pct}%` }} />
        </div>
        <span className={`font-mono font-bold ${pts > l.format ? 'text-red-400' : 'text-slate-100'}`}>
          {pts} / {l.format} pts
        </span>
        <span className="font-mono text-slate-400" title={L('Con un solo destacamento no cuentan los DP; con varios, no pueden pasar del límite del formato', 'With a single detachment DP do not count; with multiple, cannot exceed format limit')}>
          {l.detachments.length > 1 ? `${dpLista(l)} / ${fmt.dp} DP` : L(`1 destacamento · ${dpLista(l)} DP`, `1 detachment · ${dpLista(l)} DP`)}
        </span>
        <span className={errores.length ? 'text-amber-300' : 'text-emerald-300'}>{errores.length ? `⚠ ${errores.length} ${L(`problema${errores.length > 1 ? 's' : ''}`, `issue${errores.length > 1 ? 's' : ''}`)}` : L('✔ Lista válida', '✔ Valid list')}</span>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-[15rem_1fr_24rem] gap-0">
        {/* izquierda: mis listas y catálogo */}
        <div className="flex min-h-0 flex-col border-r border-white/5">
          <div className="border-b border-white/5 p-2">
            <div className="mb-1 text-xs font-bold uppercase tracking-wider text-slate-400">{L('Mis listas', 'My Lists')}</div>
            <div className="max-h-40 space-y-1 overflow-y-auto">
              {lists.map((x) => (
                <div key={x.id} className={`flex items-center gap-1 rounded border px-1.5 py-1 text-xs ${on(x.id === l.id)}`}>
                  <button onClick={() => open(x)} className="flex-1 truncate text-left" title={x.name}>
                    {x.faction === 'csm' ? '☠' : '⚜'} {x.name}
                    <span className="text-slate-500"> · {puntosLista(x)}</span>
                  </button>
                  <button onClick={() => open(duplicarLista(x))} title={L('Duplicar', 'Duplicate')} className="px-1 hover:text-white">
                    ⧉
                  </button>
                  <button
                    onClick={() => {
                      if (!confirm(L(`¿Borrar «${x.name}»?`, `Delete "${x.name}"?`))) return;
                      setLists(borrarLista(x.id));
                      if (x.id === l.id) setDirty(true);
                    }}
                    title={L('Borrar', 'Delete')}
                    className="px-1 hover:text-red-400"
                  >
                    🗑
                  </button>
                </div>
              ))}
              {!lists.length && <div className="text-xs text-slate-500">{L('Aún no has guardado ninguna.', 'No saved lists yet.')}</div>}
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1">
              <button className={btn} onClick={() => open(listaVacia('csm'))}>
                {L('+ Caos', '+ Chaos')}
              </button>
              <button className={btn} onClick={() => open(listaVacia('sm'))}>
                + Marines
              </button>
              <button className={btn} onClick={() => open(desdeBase('circe'))} title={L('Copia de tu Anarchist Wind para retocarla', 'Copy of your Anarchist Wind to customize')}>
                {L('Copiar mi Anarchist Wind', 'Copy Anarchist Wind')}
              </button>
              <button className={btn} onClick={() => open(desdeBase('cogitador'))} title={L('Copia de la lista base del Cogitador', "Copy of the Cogitator's base list")}>
                {L('Copiar la del Cogitador', "Copy Cogitator's")}
              </button>
              <button className={btn} onClick={() => setTexto('export')} disabled={!l.units.length} title={L('La lista como texto para compartirla', 'The list as text to share')}>
                {L('📋 Exportar', '📋 Export')}
              </button>
              <button className={btn} onClick={() => setTexto('import')} title={L('Pegar una lista compartida', 'Paste a shared list')}>
                {L('📥 Importar', '📥 Import')}
              </button>
            </div>
            {aviso && <div className="mt-1 text-[11px] text-amber-300">{aviso}</div>}
            <div className="hidden">
            </div>
          </div>
          <div className="p-2 pb-1">
            <div className="mb-1 text-xs font-bold uppercase tracking-wider text-slate-400">{L('Catálogo', 'Catalog')} · {LADO[l.faction]}</div>
            <input value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder={L('Buscar ficha…', 'Search datasheet…')} className="w-full rounded border border-white/15 bg-black px-2 py-1 text-sm" />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
            {ORDEN.map((r) => {
              const fs = fichas.filter((f) => f.role === r);
              if (!fs.length) return null;
              return (
                <div key={r} className="mb-2">
                  <div className="mb-0.5 text-[11px] uppercase tracking-wider text-red-400/80">{ROL[r]}</div>
                  {fs.map((f) => {
                    const n = l.units.filter((u) => u.ficha === f.id).length;
                    return (
                      <div key={f.id} className={`flex items-center gap-1.5 rounded px-1 py-0.5 text-xs ${view === f.id ? 'bg-white/10' : 'hover:bg-white/5'}`}>
                        <Retrato f={f} size={22} />
                        <button
                          className="flex-1 truncate text-left"
                          onClick={() => {
                            setView(f.id);
                            setViewUid(null);
                          }}
                          title={f.name}
                        >
                          {f.name}
                          {n > 0 && <span className="text-red-300"> ×{n}</span>}
                        </button>
                        <span className="text-slate-500">{f.sizes[0].points}</span>
                        <button onClick={() => add(f)} className="rounded border border-red-500/50 px-1.5 font-bold text-red-300 hover:bg-red-900/50" title={L('Añadir a la lista', 'Add to list')}>
                          +
                        </button>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>

        {/* centro: la lista */}
        <div className="min-h-0 overflow-y-auto p-3">
          <div className="mb-3 rounded-lg border border-white/10 bg-black/30 p-2">
            <div className="mb-1 text-xs font-bold uppercase tracking-wider text-slate-400">{L('Destacamentos (los que el motor sabe jugar)', 'Detachments (engine-supported)')}</div>
            <div className="flex flex-wrap gap-1.5">
              {DESTACAMENTOS[l.faction].map((id) => {
                const d = destacamento(l.faction, id)!;
                return (
                  <button key={id} onClick={() => toggleDet(id)} className={`rounded-lg border px-2 py-1 text-left text-xs ${on(l.detachments.includes(id))}`} title={`${d.rule[0]}: ${d.rule[1]}`}>
                    {d.name} <span className="text-slate-500">· {d.dp} DP</span>
                  </button>
                );
              })}
            </div>
          </div>
          {!l.units.length && <div className="rounded-lg border border-dashed border-white/15 p-6 text-center text-slate-400">{L('Añade fichas desde el catálogo con «+».', 'Add datasheets from the catalog using "+".')}</div>}
          <div className="space-y-2">
            {l.units.map((u) => {
              const f = CATALOGO[u.ficha];
              if (!f) return null;
              const isChar = f.keywords.includes('CHARACTER');
              const hosts = f.leads ? l.units.filter((x) => x.uid !== u.uid && f.leads!.includes(x.ficha)) : [];
              const enh = ms.filter((m) => puedeLlevar(f, m));
              const cost = costeUnidad(f, u.models, u.picks) + (ms.find((m) => m.id === u.enhancement)?.points ?? 0);
              const mine = errores.filter((e) => e.startsWith(f.name));
              const joinedBy = l.units.filter((x) => x.joins === u.uid).map((x) => CATALOGO[x.ficha]?.name);
              return (
                <div key={u.uid} className={`rounded-lg border p-2 ${viewUid === u.uid ? 'border-red-500/70 bg-red-950/20' : 'border-white/10 bg-black/30'}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <Retrato f={f} />
                    <button
                      className="font-display text-base font-bold uppercase text-slate-100 hover:text-red-300"
                      onClick={() => {
                        setView(f.id);
                        setViewUid(u.uid);
                      }}
                    >
                      {f.name}
                    </button>
                    {joinedBy.length > 0 && <span className="text-xs text-emerald-300">+ {joinedBy.join(' + ')}</span>}
                    <span className="ml-auto font-mono text-sm text-slate-200">{cost} pts</span>
                    <button onClick={() => remove(u.uid)} className={btn} title={L('Quitar de la lista', 'Remove from list')}>
                      🗑
                    </button>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                    {f.sizes.length > 1 &&
                      f.sizes.map((s) => (
                        <button key={s.models} onClick={() => updUnit(u.uid, { models: s.models, picks: [] })} className={`rounded border px-2 py-0.5 ${on(u.models === s.models)}`}>
                          {s.models} {L('minis', 'models')} · {s.points}
                        </button>
                      ))}
                    {isChar && (
                      <label className="flex items-center gap-1">
                        <input
                          type="radio"
                          checked={!!u.warlord}
                          onChange={() => upd({ ...l, units: l.units.map((x) => ({ ...x, warlord: x.uid === u.uid })) })}
                          className="accent-red-600"
                        />
                        {L('👑 Señor de la Guerra', '👑 Warlord')}
                      </label>
                    )}
                    {f.leads && (
                      <select value={u.joins ?? ''} onChange={(e) => updUnit(u.uid, { joins: e.target.value || undefined })} className="rounded border border-white/15 bg-black px-1.5 py-0.5">
                        <option value="">{L('Va por su cuenta', 'Solo (unattached)')}</option>
                        {hosts.map((h) => (
                          <option key={h.uid} value={h.uid}>
                            {L(`Se une a ${CATALOGO[h.ficha].name} (${h.uid})`, `Leads ${CATALOGO[h.ficha].name} (${h.uid})`)}
                          </option>
                        ))}
                      </select>
                    )}
                    {isChar && enh.length > 0 && (
                      <select value={u.enhancement ?? ''} onChange={(e) => updUnit(u.uid, { enhancement: e.target.value || undefined })} className="rounded border border-white/15 bg-black px-1.5 py-0.5">
                        <option value="">{L('Sin mejora', 'No Enhancement')}</option>
                        {enh.map((m) => (
                          <option key={m.id} value={m.id} title={m.text}>
                            {m.name} (+{m.points})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                  <Equipo f={f} u={u} set={(picks) => updUnit(u.uid, { picks })} />
                  {mine.length > 0 && <div className="mt-1 text-xs text-amber-300">⚠ {mine.join(' · ')}</div>}
                </div>
              );
            })}
          </div>
        </div>

        {/* derecha: problemas y ficha */}
        <div className="min-h-0 overflow-y-auto border-l border-white/5 p-3">
          {errores.length > 0 && (
            <div className="mb-3 rounded-lg border border-amber-500/40 bg-amber-950/20 p-2 text-xs text-amber-200">
              <div className="mb-1 font-bold uppercase tracking-wider">{L('Antes de jugarla', 'Before playing')}</div>
              <ul className="list-disc space-y-0.5 pl-4">
                {errores.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            </div>
          )}
          {vf ? (
            <Perfil f={vf} u={vu} />
          ) : (
            <div className="text-sm text-slate-400">
              {L('Pulsa el nombre de una ficha para ver su perfil, sus armas y sus reglas.', 'Click any datasheet name to inspect its profile, weapons, and rules.')}
              {ms.length > 0 && (
                <div className="mt-3">
                  <div className="mb-1 text-xs font-bold uppercase tracking-wider text-slate-400">{L('Mejoras disponibles', 'Available Enhancements')}</div>
                  <ul className="space-y-1 text-xs">
                    {ms.map((m) => (
                      <li key={m.id}>
                        <span className="font-bold text-red-200">{m.name}</span> <span className="text-slate-500">({m.points} pts{m.only ? `, ${L('solo', 'only')} ${m.only}` : ''})</span>: {m.text}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
