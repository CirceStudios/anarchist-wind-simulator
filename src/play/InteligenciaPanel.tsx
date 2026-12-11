// 🕵 Centro de Inteligencia (fase 7): naves espía furtivas, rumbos y misiones con experiencia.
import { useState } from 'react';
import { getLang, L, useLang } from '../i18n';
import * as sfx from './sfx';
import { bagText, galaxy, ownerOf, FAC_NAME, type GState } from './galaxia/estado';
import { emp, has } from './galaxia/empireo';
import { CLUES_NEED, en, enclaveName, pirateGod } from './galaxia/enclave';
import { rivalIntel } from './galaxia/rivales';
import { LEADER, RIVALS, type Rival } from './galaxia/diplomacia';
import { RT_INFO } from './galaxia/rivdip';
import MandoRivalPanel from './MandoRivalPanel';

import {
  buildCenter,
  CENTER_MAX,
  centerBlock,
  centerCost,
  chance,
  esp,
  MIS_ORDER,
  MISSION,
  missionBlock,
  RANKS,
  rankOf,
  sendSpy,
  SPY_COST,
  SPY_HOPS,
  spyBlock,
  spySlots,
  startMission,
  targetFac,
  trainSpy,
} from './galaxia/espionaje';

export default function InteligenciaPanel({ g, onClose, onSys }: { g: GState; onClose: () => void; onSys: (id: string) => void }) {
  useLang();
  const loc = getLang() === 'en' ? 'en-US' : 'es-ES';
  const e = esp(g);
  const gal = galaxy(g);
  const [msg, setMsg] = useState('');
  const [dest, setDest] = useState<Record<string, string>>({});
  const [, bump] = useState(0);
  const [mando, setMando] = useState<Rival | null>(null);
  const act = (r: string | null, ok: string) => {
    sfx.click(r ? 'deny' : 'build');
    setMsg(r ?? ok);
    bump((x) => x + 1);
  };
  const unlocked = has('centro_inteligencia', g);
  // destinos: sistemas explorados que no son tuyos (rivales primero; los libres sirven para seguir el rastro pirata)
  const targets = g.explored
    .filter((id) => ownerOf(g, id) !== 'anarquia')
    .sort((a, b) => +!['imperio', 'tau', 'orkos'].includes(ownerOf(g, a)) - +!['imperio', 'tau', 'orkos'].includes(ownerOf(g, b)) || gal.byId[a].name.localeCompare(gal.byId[b].name));
  const pe = en(g);
  const cb = centerBlock(g);
  const sb = spyBlock(g);
  return (
    <div className="fixed inset-0 z-[160] flex items-center justify-center bg-black/70 p-3" onClick={onClose}>
      <div
        className="flex max-h-[92vh] w-[min(900px,100%)] flex-col rounded-xl border border-red-700/50 bg-[#0D0607] text-slate-100 shadow-2xl"
        onClick={(ev) => ev.stopPropagation()}
        data-tour="inteligencia"
      >
        <div className="flex items-center gap-3 border-b border-white/10 px-4 py-2">
          <div className="font-display text-lg font-bold uppercase tracking-widest text-red-300">{L('🕵 Inteligencia', '🕵 Intelligence')}</div>
          <div className="text-[12px] text-slate-400">
            {L('Centro nivel', 'Center level')} {e.center}/{CENTER_MAX} · {L('naves espía', 'spy ships')} {e.spies.length}/{spySlots(g)}
          </div>
          <button onClick={onClose} className="ml-auto rounded px-2 py-0.5 text-slate-400 hover:bg-white/10">
            ✕
          </button>
        </div>
        {msg && <div className="border-b border-white/10 bg-red-950/40 px-4 py-1.5 text-[12px] text-red-100">{msg}</div>}
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 text-[12px]">
          {!unlocked ? (
            <div data-tour="intel-centro" className="rounded-lg border border-white/10 bg-black/40 p-3 text-slate-300">
              {L(
                <>
                  Bajo los muelles de Roca Negra hay una sala vacía esperando mapas y mentiras. Investiga el <b>Centro de Inteligencia</b> (Gobierno, Tier II) para formar naves espía furtivas: roban tecnología y fondos, leen los planes de los caudillos y sublevan sus mundos.
                </>,
                <>
                  Beneath Black Rock’s docks lies an empty chamber waiting for maps and lies. Research the <b>Intelligence Center</b> (Government, Tier II) to train stealth spy ships: they steal tech and funds, read warlord plans, and incite rebellions.
                </>,
              )}
            </div>
          ) : (
            <div data-tour="intel-centro" className="flex flex-wrap items-center gap-2 rounded-lg border border-white/10 bg-black/40 p-2">
              <span>
                {L(
                  `🏛 Centro de Inteligencia: nivel ${e.center}. Cada nivel da 2 plazas de naves espía y +5 % de éxito en las misiones.`,
                  `🏛 Intelligence Center: level ${e.center}. Each level grants 2 spy ship slots and +5% mission success.`,
                )}
              </span>
              {e.center < CENTER_MAX && (
                <button
                  disabled={!!cb}
                  title={cb ?? ''}
                  onClick={() => act(buildCenter(), L('🏛 Centro ampliado.', '🏛 Center upgraded.'))}
                  className="rounded border border-red-500/50 px-2 py-0.5 text-red-100 hover:bg-red-900/40 disabled:opacity-35"
                >
                  {e.center ? L('Ampliar', 'Upgrade') : L('Levantar', 'Build')} ({bagText(centerCost(e.center + 1))})
                </button>
              )}
              {e.center > 0 && (
                <button
                  disabled={!!sb}
                  title={sb ?? ''}
                  onClick={() => act(trainSpy(), L('🕵 Nave espía lista en Roca Negra.', '🕵 Spy ship ready at Black Rock.'))}
                  className="rounded border border-red-500/50 px-2 py-0.5 text-red-100 hover:bg-red-900/40 disabled:opacity-35"
                >
                  + {L('Nave espía', 'Spy ship')} ({bagText(SPY_COST)})
                </button>
              )}
            </div>
          )}
          <div data-tour="intel-mando" className="rounded-lg border border-red-900/50 bg-black/40 p-2">
            <div className="mb-1 flex items-center gap-2">
              <div className="font-bold text-red-200">{L('🏛 Mando de los imperios rivales', '🏛 Rival Empires Command')}</div>
              <button onClick={() => setMando(RIVALS[0])} className="ml-auto rounded border border-red-500/50 px-2 py-0.5 text-red-100 hover:bg-red-900/40">
                {L('Abrir el panel de mando', 'Open command panel')}
              </button>
            </div>
            <div className="mb-1 text-[11px] text-slate-400">
              {L(
                'Cada caudillo gobierna su imperio con su Consejo de mando (DeepSeek): tesoro, guarniciones, flotas, astilleros, investigación y colonias. Con una nave espía en su territorio ves su tesoro exacto y todas sus decisiones; sin ella, solo lo que se ve desde tus sistemas.',
                'Each warlord rules their empire through a Command Council (DeepSeek): treasury, garrisons, fleets, shipyards, research, and colonies. With a spy ship inside their territory you see their exact treasury and every decision; without one, only what is visible from your systems.',
              )}
            </div>
            <div className="grid gap-2 md:grid-cols-3">
              {RIVALS.map((f) => {
                const ri = rivalIntel(g, f);
                const n = gal.systems.filter((x) => ownerOf(g, x.id) === f).length;
                if (!n) return null;
                const tot = Object.values(ri.res).reduce((a, v) => a + (v ?? 0), 0);
                return (
                  <div key={f} className="space-y-0.5 rounded border border-white/10 p-1.5">
                    <div className="flex items-center gap-1 font-bold" style={{ color: LEADER[f].color }}>
                      {LEADER[f].sign} {LEADER[f].name}
                      <button onClick={() => setMando(f)} title={L('Expediente completo', 'Full dossier')} className="ml-auto rounded px-1 text-[11px] font-normal text-slate-300 hover:bg-white/10">
                        {L('📂 expediente', '📂 dossier')}
                      </button>
                    </div>
                    <div className="text-slate-300">
                      {n} {L('sistemas', 'systems')} · {L('nivel tecnológico', 'tech level')} {ri.tech} · {Object.keys(ri.yards).length} {L('astilleros', 'shipyards')}
                    </div>
                    <div className="text-slate-300">
                      {L('Ingresos ≈', 'Income ≈')} {(Math.round(ri.inc / 500) * 500).toLocaleString(loc)} · {L('mantenimiento ≈', 'upkeep ≈')}{' '}
                      {(Math.round(ri.upkeep / 500) * 500).toLocaleString(loc)} {L('por turno', 'per turn')}
                    </div>
                    <div className={ri.spied ? 'text-emerald-200' : 'text-slate-500'}>
                      {L('Tesoro:', 'Treasury:')}{' '}
                      {ri.spied
                        ? `${bagText(Object.fromEntries(Object.entries(ri.res).map(([k, v]) => [k, Math.round(v ?? 0)])))} (${Math.round(tot).toLocaleString(loc)})`
                        : L('desconocido (manda una nave espía)', 'unknown (send a spy ship)')}
                    </div>
                    <div className="text-slate-300">
                      ⚓ {ri.fleets.filter((x) => !x.civil).length} {L('flotas de guerra', 'war fleets')} ({L('fuerza', 'strength')} {ri.fleets.filter((x) => !x.civil).reduce((a, x) => a + x.str, 0)}) · 🚩{' '}
                      {ri.fleets.filter((x) => x.civil === 'colonia').length} {L('naves colonia', 'colony ships')} · 📦 {ri.fleets.filter((x) => x.civil === 'convoy').length}{' '}
                      {L('convoyes', 'convoys')}
                      {!ri.spied && <span className="text-slate-500"> {L('(las que ves)', '(visible ones)')}</span>}
                    </div>
                    <div className="text-slate-300">
                      {ri.gov.lawSign} {L('Ley:', 'Law:')} «{ri.gov.law}» <span className="text-slate-500">({ri.gov.lawText})</span>
                    </div>
                    <div className="text-slate-300">
                      🏛 {L('Lealtad media', 'Avg loyalty')} {ri.gov.avg ?? '?'} · {ri.gov.shaky} {L('gobernadores díscolos', 'wayward governors')}
                      {ri.gov.rebels.length > 0 && <span className="text-red-300"> · 🔥 {ri.gov.rebels.map((r) => `${galaxy(g).byId[r.id].name} (${r.left} t)`).join(', ')}</span>}
                      {!ri.spied && <span className="text-slate-500"> {L('(lo que ves)', '(what you see)')}</span>}
                    </div>
                    <div className="text-slate-300">
                      🔬 {ri.tec.done.length ? ri.tec.done.map((t) => `${t.sign} ${t.name}`).join(' · ') : L('sin proyectos terminados', 'no completed projects')}
                      {ri.tec.prog && (
                        <span className="text-slate-400">
                          {' '}
                          · {L('investigando', 'researching')} «{ri.tec.prog.name}» ({ri.tec.prog.left} t)
                        </span>
                      )}
                    </div>
                    <div className="text-slate-300">
                      🗡 {ri.spy.spies ? `${ri.spy.spies.length} ${L('agentes', 'agents')} (${ri.spy.spies.filter((x) => x.busy).length} ${L('en misión', 'on mission')})` : L('agentes: desconocido', 'agents: unknown')} ·{' '}
                      {L('capturados por ti:', 'captured by you:')} {ri.spy.caught}
                    </div>
                    {ri.spy.ops.map((o, i) => (
                      <div key={`op${i}`} className="text-[11px] text-red-300/90">
                        <span className="text-slate-500">T{o.turn}</span> {o.text}
                      </div>
                    ))}
                    {ri.legions.length > 0 && (
                      <div className="text-slate-300">
                        🪖 {ri.legions.map((l) => `${l.name} (${L('poder', 'power')} ${l.pow})${l.target ? ` → ${gal.byId[l.target].name}` : ''}`).join(' · ')}
                        {!ri.spied && <span className="text-slate-500"> {L('(las que ves)', '(visible ones)')}</span>}
                      </div>
                    )}
                    <div className="text-slate-300">
                      {ri.dipAI.map((d) => (
                        <span key={d.o} className="mr-2">
                          {LEADER[d.o].sign}{' '}
                          {d.rt ? (
                            <span style={{ color: RT_INFO[d.rt].color }}>
                              {RT_INFO[d.rt].sign} {RT_INFO[d.rt].name}
                            </span>
                          ) : (
                            <span className="text-slate-500">¿?</span>
                          )}
                        </span>
                      ))}
                    </div>
                    {ri.dia && (
                      <div className="italic text-amber-100/80">
                        «{ri.dia}» <span className="not-italic text-slate-500">({ri.ia ? 'DeepSeek' : L('IA local', 'local AI')})</span>
                      </div>
                    )}
                    {ri.log.map((l, i) => (
                      <div key={i} className="text-[11px] text-slate-300">
                        <span className="text-slate-500">T{l.turn}</span> {l.text}
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
          {pe.rumor && (
            <div className="rounded-lg border border-purple-700/50 bg-purple-950/20 p-2">
              <div className="mb-1 font-bold text-purple-200">
                ☠ {pe.found === undefined ? L(`Rastro del enclave pirata secreto: ${pe.clues.length}/${CLUES_NEED} pistas`, `Trail of the secret pirate enclave: ${pe.clues.length}/${CLUES_NEED} clues`) : L(`${enclaveName()}: encontrada en ${gal.byId[pe.sys].name}`, `${enclaveName()}: located in ${gal.byId[pe.sys].name}`)}
              </div>
              {pe.found === undefined && (
                <div className="mb-1 text-[11px] text-slate-400">
                  {L(
                    `Dicen que ${pirateGod()} gobierna un enclave que no sale en ningún mapa. Cada sistema rastreado (espías: «Seguir el rastro pirata»; naves científicas: «Rastrear firmas de salto») da la distancia hasta él. Con ${CLUES_NEED} pistas, al menos una de cada tipo, se triangula; una nave científica a 1 salto lo encuentra antes.`,
                    `Rumors say ${pirateGod()} rules a hidden enclave shown on no chart. Each tracked system (spies: “Follow pirate trail”; science ships: “Trace jump signatures”) reveals distance to it. With ${CLUES_NEED} clues—at least one of each—it is triangulated; a science ship 1 jump away finds it sooner.`,
                  )}
                </div>
              )}
              {pe.clues.map((c, i) => (
                <div key={i} className="text-purple-100">
                  <span className="text-slate-500">T{c.turn}</span> {c.text}
                </div>
              ))}
            </div>
          )}
          {e.spies.map((s) => {
            const fac = targetFac(g, s.at);
            const d = dest[s.id] ?? '';
            return (
              <div key={s.id} className="space-y-1 rounded-lg border border-red-900/50 bg-black/40 p-2">
                <div className="flex flex-wrap items-center gap-2">
                  <b className="text-red-200">🕵 «{s.name}»</b>
                  <span className="text-amber-200">
                    {RANKS[rankOf(s.xp)]} · {s.xp} xp
                  </span>
                  <button onClick={() => onSys(s.at)} className="text-sky-300 hover:underline">
                    📍 {gal.byId[s.at].name}
                  </button>
                  <span className="text-slate-500">({FAC_NAME[ownerOf(g, s.at)]})</span>
                  {s.path.length > 0 && (
                    <span className="text-slate-300">
                      → {L('rumbo a', 'bound for')} {gal.byId[s.path[s.path.length - 1]].name}, {Math.ceil(s.path.length / SPY_HOPS)}{' '}
                      {L(`turno${Math.ceil(s.path.length / SPY_HOPS) > 1 ? 's' : ''}`, `turn${Math.ceil(s.path.length / SPY_HOPS) > 1 ? 's' : ''}`)}
                    </span>
                  )}
                  {s.mission && (
                    <span className="text-emerald-300">
                      {MISSION[s.mission.kind].sign} {MISSION[s.mission.kind].name}: {s.mission.left} {L(`turno${s.mission.left > 1 ? 's' : ''}`, `turn${s.mission.left > 1 ? 's' : ''}`)}
                    </span>
                  )}
                </div>
                {!s.mission && (
                  <div className="flex flex-wrap items-center gap-1">
                    <select value={d} onChange={(ev) => setDest({ ...dest, [s.id]: ev.target.value })} className="rounded bg-black/60 px-1 py-0.5">
                      <option value="">{L('Destino…', 'Destination…')}</option>
                      <option value={gal.home}>{L('Roca Negra (volver)', 'Black Rock (return)')}</option>
                      {targets.map((id) => (
                        <option key={id} value={id}>
                          {gal.byId[id].name} · {FAC_NAME[ownerOf(g, id)]}
                        </option>
                      ))}
                    </select>
                    <button
                      disabled={!d}
                      onClick={() => act(sendSpy(s.id, d), L('🕵 Rumbo fijado: viaja sin levantar alarmas.', '🕵 Course set: traveling undetected.'))}
                      className="rounded border border-white/20 px-2 py-0.5 hover:bg-white/10 disabled:opacity-35"
                    >
                      {L('Fijar rumbo', 'Set course')}
                    </button>
                    {!s.path.length &&
                      MIS_ORDER.filter((k) => (k === 'rastro' ? pe.rumor && pe.found === undefined && ownerOf(g, s.at) !== 'anarquia' : !!fac)).map((k) => {
                        const why = missionBlock(g, s, k);
                        return (
                          <button
                            key={k}
                            disabled={!!why}
                            title={`${MISSION[k].text} · ${MISSION[k].turns} ${L(`turno${MISSION[k].turns > 1 ? 's' : ''}`, `turn${MISSION[k].turns > 1 ? 's' : ''}`)}${why ? `\n${why}` : ''}`}
                            onClick={() => act(startMission(s.id, k), `${MISSION[k].sign} ${L('Misión en marcha.', 'Mission underway.')}`)}
                            className="rounded border border-emerald-600/50 px-2 py-0.5 text-emerald-100 hover:bg-emerald-900/40 disabled:opacity-35"
                          >
                            {MISSION[k].sign} {MISSION[k].name} · {Math.round(chance(g, s, k) * 100)} %
                          </button>
                        );
                      })}
                  </div>
                )}
              </div>
            );
          })}
          {e.log.length > 0 && (
            <div className="rounded-lg border border-white/10 bg-black/30 p-2">
              <div className="mb-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">{L('Informes', 'Reports')}</div>
              {[...e.log].reverse().map((l, i) => (
                <div key={i} className={l.ok === true ? 'text-emerald-200' : l.ok === false ? 'text-red-300' : 'text-slate-300'}>
                  <span className="text-slate-500">T{l.turn}</span> {l.text}
                </div>
              ))}
            </div>
          )}
          <div className="text-[11px] text-slate-500">
            {L(
              `Las naves espía viajan ${SPY_HOPS} saltos por turno sin levantar alarmas ni combatir. El éxito depende de la misión, el rango, el Centro, tu sigilo (árbol tecnológico) y la guarnición del objetivo. Si fallan pueden escapar (y aprenden) o caer: entonces el caudillo sabe que fuiste tú.`,
              `Spy ships travel ${SPY_HOPS} jumps per turn without raising alarms or fighting. Success depends on the mission, rank, Center level, your stealth (tech tree), and target garrison. On failure they may escape (and gain experience) or be caught—revealing your hand to the warlord.`,
            )}
          </div>
        </div>
      </div>
      {mando && <MandoRivalPanel g={g} first={mando} onClose={() => setMando(null)} onSys={(id) => (setMando(null), onSys(id))} />}
    </div>
  );
}
