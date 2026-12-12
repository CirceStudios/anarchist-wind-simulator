// 🧠 EXPEDIENTE: lo que el Archivo Táctico sabe de cada jugador (el cadete, Circe y el Cogitador).
// Perfil psicológico, mezcla de Dioses del Caos, estadísticas, fortalezas/debilidades/patrones, contramedidas
// y lo que han pensado las IAs durante las partidas. Se pueden borrar las entradas injustas.
import { useEffect, useState } from 'react';
import { L } from '../i18n';
import { archive, archiveSync, Axes, discardLocalArchive, dominantGod, Entry, entryHidden, GOD_TITLE, hideEntry, Kind, loadArchive, onArchive, Player, PLAYER_NAME, retryArchive, setVisibility, Stats, wipeArchive } from './archivo';
import { visibilityKey } from './archivePrefs';

const GODS: { k: 'khorne' | 'tzeentch' | 'nurgle' | 'slaanesh'; name: string; color: string; sign: string }[] = [
  { k: 'khorne', name: 'Khorne', color: '#dc2626', sign: '🩸' },
  { k: 'tzeentch', name: 'Tzeentch', color: '#3b82f6', sign: '🜁' },
  { k: 'nurgle', name: 'Nurgle', color: '#65a30d', sign: '☣' },
  { k: 'slaanesh', name: 'Slaanesh', color: '#d946ef', sign: '✧' },
];
const axesList = (): { k: keyof Axes; name: string; hint: string }[] => [
  { k: 'agresion', name: L('Agresión', 'Aggression'), hint: L('cargas por turno, cuánto adelanta el ejército, avances', 'charges per turn, army forward push, advances') },
  { k: 'riesgo', name: L('Riesgo', 'Risk'), hint: L('cargas con menos del 40 %, Pactos Oscuros, avances', 'charges under 40%, Dark Pacts, advances') },
  { k: 'paciencia', name: L('Paciencia', 'Patience'), hint: L('contención en la ronda 1, Reserva, PM guardados', 'round 1 restraint, Reserves, saved CP') },
  { k: 'objetivos', name: L('Disciplina de objetivos', 'Objective discipline'), hint: L('objetivos controlados al acabar su turno', 'objectives held at end of turn') },
  { k: 'adaptabilidad', name: L('Adaptabilidad', 'Adaptability'), hint: L('cambia de conducta según el marcador; estratagemas', 'adapts play to scoreboard; stratagems') },
  { k: 'tilt', name: 'Tilt', hint: L('50 = sereno; más alto = se lanza tras perder una unidad', '50 = composed; higher = overcommits after losing a unit') },
];
const kindInfo = (k: Kind): { label: string; plural: string; color: string } =>
  ({
    fortaleza: { label: L('Fortaleza', 'Strength'), plural: L('Fortalezas', 'Strengths'), color: 'text-emerald-300 border-emerald-500/40' },
    debilidad: { label: L('Debilidad', 'Weakness'), plural: L('Debilidades', 'Weaknesses'), color: 'text-red-300 border-red-500/40' },
    patron: { label: L('Patrón', 'Pattern'), plural: L('Patrones', 'Patterns'), color: 'text-amber-300 border-amber-500/40' },
    leccion: { label: L('Lección', 'Lesson'), plural: L('Lecciones', 'Lessons'), color: 'text-sky-300 border-sky-500/40' },
    contramedida: { label: L('Contramedida', 'Countermeasure'), plural: L('Contramedidas', 'Countermeasures'), color: 'text-fuchsia-300 border-fuchsia-500/40' },
  })[k];
const PLAYERS: Player[] = ['cadete', 'circe', 'cogitador'];
const playerTitle = (p: Player) => ({ cadete: L('El Rey Anarquista', 'The Anarchist King'), circe: 'Circe', cogitador: L('El Cogitador', 'The Cogitator') })[p];

function Bar({ v, color = '#f59e0b' }: { v: number; color?: string }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
      <div className="h-full rounded-full transition-all duration-700" style={{ width: `${Math.max(2, v)}%`, background: color }} />
    </div>
  );
}

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-white/10 bg-black/30 px-3 py-2" title={hint}>
      <div className="text-[10px] uppercase tracking-wider text-slate-400">{label}</div>
      <div className="font-mono text-lg font-bold text-slate-100">{value}</div>
    </div>
  );
}

const pct = (x: number) => `${Math.round(x * 100)} %`;

function StatTiles({ st }: { st: Stats }) {
  const r = (a: number, b: number) => (b ? `${a}/${b}` : '—');
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      <Tile label={L('Partidas', 'Matches')} value={`${st.games}`} hint={L(`${st.wins} victorias, ${st.losses} derrotas`, `${st.wins} wins, ${st.losses} losses`)} />
      <Tile label={L('Victorias', 'Win rate')} value={st.games ? pct(st.wins / st.games) : '—'} />
      <Tile label={L('Cargas logradas', 'Charges made')} value={r(st.chargeOk, st.charges)} />
      <Tile label={L('Cargas < 40 %', 'Charges < 40%')} value={r(st.risky, st.charges)} hint={L('cargas con menos del 40 % de probabilidad', 'charges under 40% odds')} />
      <Tile label={L('Avance medio', 'Avg push')} value={pct(st.fwd)} hint={L('cuánto cruza la mesa al acabar su turno', 'how far across the board at end of turn')} />
      <Tile label={L('A cubierto', 'In cover')} value={pct(st.cover)} hint={L('unidades en ruinas al acabar su turno', 'units in ruins at end of turn')} />
      <Tile label={L('Objetivos', 'Objectives')} value={`${st.held.toFixed(1)}/5`} hint={L('objetivos controlados al acabar su turno', 'objectives held at end of turn')} />
      <Tile label={L('PM sin gastar', 'Unspent CP')} value={st.cpLeft.toFixed(1)} hint={L('PM que le quedan al acabar su turno', 'CP remaining at end of turn')} />
      <Tile label={L('Fuego concentrado', 'Focus fire')} value={`${st.focus}`} hint={L('ataques por objetivo distinto en cada fase', 'attacks per distinct target each phase')} />
      <Tile label={L('Estratagemas', 'Stratagems')} value={`${st.strats}`} />
      <Tile label={L('Pactos Oscuros', 'Dark Pacts')} value={`${st.pacts}`} />
      <Tile label={L('Reserva inicial', 'Starting Reserves')} value={pct(st.reserveR1)} />
      <Tile label={L('Despliegue N/C/S', 'Deploy N/C/S')} value={st.deploy.join('/')} hint={L('unidades desplegadas al norte, centro y sur', 'units deployed north, center, and south')} />
      <Tile label={L('Bajas propias', 'Models lost')} value={`${st.lost}`} />
      {st.think > 0 && <Tile label={L('Segundos por decisión', 'Sec per decision')} value={st.think.toFixed(1)} />}
      {st.undos > 0 && <Tile label={L('Deshacer por partida', 'Undos per match')} value={st.undos.toFixed(1)} />}
    </div>
  );
}

function EntryRow({ e, onHide }: { e: Entry; onHide: () => void }) {
  const k = kindInfo(e.kind);
  return (
    <div className={`group flex items-start gap-2 rounded-lg border bg-black/30 px-3 py-2 ${k.color.split(' ')[1]}`}>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5 text-[10px] uppercase tracking-wider">
          <span className={`font-bold ${k.color.split(' ')[0]}`}>{k.label}</span>
          <span className="text-slate-500">{e.src === 'datos' ? `📊 ${L('datos', 'data')}` : `🧠 ${e.by ? PLAYER_NAME[e.by] : 'AI'}`}</span>
          <span className="text-slate-500">n={e.n} · {L('fiabilidad', 'confidence')} {Math.round(e.conf * 100)} %</span>
          {e.kind === 'contramedida' && <span className="text-fuchsia-300/80">{e.uses ? L(`usada ${e.uses} · funcionó ${e.wins ?? 0}`, `used ${e.uses} · worked ${e.wins ?? 0}`) : L('sin probar', 'untested')}</span>}
        </div>
        <div className="mt-0.5 text-sm text-slate-100">{e.text}</div>
        <div className="mt-1 flex flex-wrap gap-1">
          {e.tags.map((t) => (
            <span key={t} className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
              {t}
            </span>
          ))}
        </div>
      </div>
      <button onClick={onHide} className="shrink-0 rounded px-1.5 py-0.5 text-xs text-slate-500 opacity-60 hover:bg-white/10 hover:text-red-300 group-hover:opacity-100" title={L('Me parece injusto: bórralo', 'Feels unfair: remove it')}>
        🗑
      </button>
    </div>
  );
}

export default function Expediente({ onClose }: { onClose: () => void }) {
  const [, bump] = useState(0);
  const [who, setWho] = useState<Player>('cadete');
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    void loadArchive().then(() => bump((n) => n + 1));
    return onArchive(() => bump((n) => n + 1));
  }, []);
  const db = archive();
  const pr = db.profiles[who];
  const st = db.stats[who];
  const entries = db.entries.filter((e) => e.about === who && !entryHidden(e)).sort((a, b) => b.conf - a.conf);
  const hidden = db.hiddenKeys.filter((key) => key.startsWith(`${who}:`) || db.entries.some((e) => e.about === who && visibilityKey(e) === key));
  const sync = archiveSync();
  const groups: Kind[] = ['debilidad', 'fortaleza', 'patron', 'leccion', 'contramedida'];
  const thoughts = db.thoughts.filter((t) => t.about === who).slice(-10).reverse();
  const god = pr ? dominantGod(pr) : null;
  return (
    <div className="fixed inset-0 z-[120] overflow-y-auto bg-black/85 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="mx-auto max-w-5xl rounded-2xl border border-white/15 bg-[#140A0B] p-5 text-slate-100 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="flex-1">
            <div className="font-display text-xs font-bold uppercase tracking-[0.35em] text-slate-400">{L('Archivo Táctico', 'Tactical Archive')}</div>
            <div className="font-display text-2xl font-bold uppercase tracking-wider text-red-400">🧠 {L('Expediente', 'Dossier')}</div>
            <div className="text-xs text-slate-400">{L('Lo que las IAs saben de cada jugador. Lo consultan en cada decisión y en cada frase, y lo amplían al acabar cada batalla.', 'What the AIs know about each player. Consulted on every decision and phrase, updated after each battle.')}</div>
          </div>
          <button onClick={onClose} className="rounded-lg border border-white/15 px-3 py-1.5 text-sm hover:bg-white/10">
            {L('Cerrar', 'Close')} ✕
          </button>
        </div>

        <div className="mb-4 flex gap-1.5">
          {PLAYERS.map((p) => (
            <button key={p} onClick={() => setWho(p)} className={`rounded-lg border px-3 py-1.5 text-sm font-bold ${who === p ? 'border-red-500 bg-red-950/50 text-white' : 'border-white/10 text-slate-300 hover:bg-white/5'}`}>
              {playerTitle(p)}
              <span className="ml-1.5 text-[11px] font-normal text-slate-400">{db.profiles[p]?.games ?? 0} {L('partidas', 'matches')}</span>
            </button>
          ))}
        </div>

        {!pr || !st ? (
          <div className="rounded-xl border border-dashed border-white/15 p-6 text-center text-slate-400">
            {L(
              `Aún no hay partidas de ${PLAYER_NAME[who]} en el archivo. ${who === 'cadete' ? 'Juega una partida libre' : 'Rueda una película'} y aquí aparecerá su perfil.`,
              `No matches recorded yet for ${PLAYER_NAME[who]}. ${who === 'cadete' ? 'Play a skirmish' : 'Run a film'} and their profile will appear here.`,
            )}
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-[1fr_1.1fr]">
            <div className="flex flex-col gap-4">
              <div className="rounded-xl border border-white/10 bg-black/30 p-4">
                <div className="mb-1 font-display text-sm font-bold uppercase tracking-wider text-slate-300">{L('Dioses del Caos', 'Chaos Gods')}</div>
                {god && <div className="mb-3 text-sm text-amber-200">{GOD_TITLE[god]}</div>}
                <div className="flex flex-col gap-2">
                  {GODS.map((x) => (
                    <div key={x.k} className="grid grid-cols-[92px_1fr_44px] items-center gap-2 text-sm">
                      <span>
                        {x.sign} {x.name}
                      </span>
                      <Bar v={pr.gods[x.k]} color={x.color} />
                      <span className="text-right font-mono text-slate-200">{pr.gods[x.k]} %</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/30 p-4">
                <div className="mb-1 flex items-baseline justify-between">
                  <span className="font-display text-sm font-bold uppercase tracking-wider text-slate-300">{L('Perfil psicológico', 'Psychological profile')}</span>
                  <span className="text-[11px] text-slate-400">{L('fiabilidad', 'confidence')} {Math.round(pr.conf * 100)} % · {pr.decisions} {L('jugadas', 'plays')}</span>
                </div>
                <div className="flex flex-col gap-2">
                  {axesList().map((a) => (
                    <div key={a.k} className="grid grid-cols-[150px_1fr_34px] items-center gap-2 text-sm" title={a.hint}>
                      <span>{a.name}</span>
                      <Bar v={pr.axes[a.k]} />
                      <span className="text-right font-mono text-slate-200">{pr.axes[a.k]}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/30 p-4">
                <div className="mb-2 font-display text-sm font-bold uppercase tracking-wider text-slate-300">{L('Estadísticas', 'Statistics')}</div>
                <StatTiles st={st} />
                {Object.keys(st.unitDmg).length > 0 && (
                  <div className="mt-3 text-xs text-slate-400">
                    {L('Daño medio por partida', 'Avg damage per match')}:{' '}
                    {Object.entries(st.unitDmg)
                      .sort((a, b) => b[1] - a[1])
                      .slice(0, 5)
                      .map(([u, v]) => `${u} ${v}`)
                      .join(' · ')}
                  </div>
                )}
              </div>
            </div>
            <div className="flex flex-col gap-4">
              {groups.map((k) => {
                const xs = entries.filter((e) => e.kind === k);
                if (!xs.length) return null;
                const kd = kindInfo(k);
                return (
                  <div key={k}>
                    <div className={`mb-1.5 font-display text-sm font-bold uppercase tracking-wider ${kd.color.split(' ')[0]}`}>
                      {kd.plural} ({xs.length})
                    </div>
                    <div className="flex flex-col gap-1.5">
                      {xs.map((e) => (
                        <EntryRow key={e.id} e={e} onHide={() => hideEntry(e.id)} />
                      ))}
                    </div>
                  </div>
                );
              })}
              {thoughts.length > 0 && (
                <div>
                  <div className="mb-1.5 font-display text-sm font-bold uppercase tracking-wider text-slate-300">{L('Lo que pensaron las IAs (autovaloraciones)', 'What the AIs thought (self-assessments)')}</div>
                  <div className="flex flex-col gap-1.5">
                    {thoughts.map((t, i) => (
                      <div key={i} className="rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm">
                        <div className="text-[10px] uppercase tracking-wider text-slate-500">
                          {PLAYER_NAME[t.by]} · {t.ctx} · {new Date(t.at).toLocaleString(L('es-ES', 'en-US'), { dateStyle: 'short', timeStyle: 'short' })}
                        </div>
                        {t.text && <div className="italic text-slate-200">«{t.text}»</div>}
                        {t.tags.length > 0 && <div className="mt-0.5 font-mono text-[10px] text-slate-500">{L('quiere consultar', 'wants to inspect')}: {t.tags.join(' · ')}</div>}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {hidden.length > 0 && (
          <details className="mt-4 text-sm">
            <summary>{L('Entradas ocultas', 'Hidden entries')} ({hidden.length})</summary>
            {hidden.map((key) => (
              <div key={key} className="flex items-center justify-between gap-3 py-1">
                <span>{db.entries.find((e) => visibilityKey(e) === key)?.text ?? key.split(':').slice(1).join(':')}</span>
                <button className="text-amber-300 underline" onClick={() => setVisibility(key, false)}>{L('Restaurar', 'Restore')}</button>
              </div>
            ))}
          </details>
        )}
        {sync && (
          <div role="status" className="mt-4 text-sm text-amber-200">
            {sync === 'conflict' ? L('Otra pestaña reinició el archivo. No se sobrescribió; esta copia sigue aquí.', 'Another tab reset the archive. It was not overwritten; this copy is still here.')
              : sync === 'pending' ? L('Cambios pendientes de confirmar.', 'Changes awaiting confirmation.')
                : sync === 'storage' ? L('No se pudo actualizar la copia del navegador.', 'Could not update the browser copy.')
                  : L('El servidor no ha confirmado la sincronización.', 'The server has not confirmed synchronization.')}
            {' '}
            {sync === 'conflict' ? (
              <button className="underline" onClick={() => window.confirm(L('¿Descartar los cambios locales no sincronizados?', 'Discard unsynced local changes?')) && discardLocalArchive()}>{L('Usar el archivo del servidor', 'Use server archive')}</button>
            ) : (
              <button className="underline" onClick={() => void retryArchive()}>{L('Reintentar', 'Retry')}</button>
            )}
          </div>
        )}
        <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-3 text-xs text-slate-500">
          <span>
            {db.games.length} {L('partidas', 'matches')} · {db.decs.length} {L('jugadas', 'plays')} · {db.entries.length} {L('entradas', 'entries')}
          </span>
          {confirm ? (
            <span className="flex items-center gap-2">
              {L('¿Borrar todo el archivo?', 'Erase the entire archive?')}
              <button
                onClick={() => {
                  void wipeArchive();
                  setConfirm(false);
                }}
                className="rounded bg-red-700 px-2 py-1 font-bold text-white hover:bg-red-600"
              >
                {L('Sí, borrar', 'Yes, erase')}
              </button>
              <button onClick={() => setConfirm(false)} className="rounded border border-white/15 px-2 py-1 hover:bg-white/10">
                {L('No', 'No')}
              </button>
            </span>
          ) : (
            <button onClick={() => setConfirm(true)} className="rounded border border-white/10 px-2 py-1 hover:bg-white/10 hover:text-red-300">
              {L('Borrar archivo', 'Erase archive')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
