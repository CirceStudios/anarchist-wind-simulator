// Fase separada previa al despliegue: inspección completa del ejército seleccionado.
// Muestra cada unidad con su fotografía, su Datasheet íntegra (atributos, armas, reglas y sinergias)
// y al Cogitador explicándola paso a paso con DeepSeek y voz de Amazon Polly.
import { useEffect, useMemo, useState } from 'react';
import { L } from '../i18n';
import { ANARCHIST_WIND_UNITS, RENEGADE_STRATAGEMS } from '../data/anarchistWindArmy';
import Cogitator from '../tutorial/Cogitator';
import { FRIENDLY_TEMPLATES } from './battle';
import { cogitatorAvailable } from './cogitatorAI';
import {
  ANARCHIST_WIND_PROFILE,
  ArmyTutorialProfile,
  askUnitBriefingQuestion,
  generateUnitBriefingLesson,
  getUnitBriefingFallback,
  UnitBriefingLesson,
} from './cogitatorTour';
import type { Game } from './game';
import { abilityName } from './Teach';
import UnitPhoto from './UnitPhoto';
import { hush, setVoiceEnabled, speak, speaking, useVoice, voiceAvailable } from './voice';

interface Props {
  g: Game;
  profile?: ArmyTutorialProfile;
  onBack: () => void;
  onDeploy: () => void;
}

const STRAT_BY_ID = Object.fromEntries(RENEGADE_STRATAGEMS.map((s) => [s.id, s]));

export default function TutorialArmyBriefing({
  g,
  profile = ANARCHIST_WIND_PROFILE,
  onBack,
  onDeploy,
}: Props) {
  const units = useMemo(
    () =>
      profile.unitIds
        .map((id) => FRIENDLY_TEMPLATES[id] ?? ANARCHIST_WIND_UNITS.find((u) => u.id === id))
        .filter((u): u is (typeof ANARCHIST_WIND_UNITS)[number] => !!u),
    [profile.unitIds],
  );

  const [idx, setIdx] = useState(0);
  const [seen, setSeen] = useState<Set<string>>(() => new Set(units[0] ? [units[0].id] : []));
  const unit = units[Math.min(idx, Math.max(0, units.length - 1))];

  const [lesson, setLesson] = useState<UnitBriefingLesson>(() =>
    unit ? getUnitBriefingFallback(unit.id) : { speech: '', tip: '', mood: 'pensando', synergies: [], fromAi: false },
  );
  const [loadingLesson, setLoadingLesson] = useState(false);
  const [aiReady, setAiReady] = useState<boolean | null>(null);
  const [voiceOk, voiceOn] = useVoice();
  const [isSpeaking, setIsSpeaking] = useState(false);

  // Q&A en directo por unidad
  const [chatDraft, setChatDraft] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [chatMsgs, setChatMsgs] = useState<{ role: 'user' | 'assistant'; content: string }[]>([]);

  useEffect(() => {
    void cogitatorAvailable().then(setAiReady);
    void voiceAvailable().then((ok) => ok && setVoiceEnabled(true));
    return () => hush();
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setIsSpeaking(speaking()), 180);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!unit) return;
    setSeen((prev) => {
      if (prev.has(unit.id)) return prev;
      const n = new Set(prev);
      n.add(unit.id);
      return n;
    });
    setChatMsgs([]);
    hush();

    const ctrl = new AbortController();
    const fallback = getUnitBriefingFallback(unit.id);
    setLesson(fallback);
    setLoadingLesson(true);

    void generateUnitBriefingLesson(unit.id, g, profile, ctrl.signal).then((res) => {
      if (ctrl.signal.aborted) return;
      setLesson(res);
      setLoadingLesson(false);
      hush();
      speak(`${unit.name}. ${res.speech}`, 'cogitador');
    });

    return () => ctrl.abort();
  }, [unit, g, profile]);

  if (!unit) return null;

  const selectById = (id: string) => {
    const nextIdx = units.findIndex((u) => u.id === id);
    if (nextIdx >= 0) setIdx(nextIdx);
  };

  // Detecta relación Líder <-> Escuadra dentro de la plantilla
  const ledBy = units.filter((other) => other.canLeadUnitIds?.includes(unit.id));
  const leadsUnits = (unit.canLeadUnitIds ?? [])
    .map((id) => units.find((other) => other.id === id))
    .filter((x): x is (typeof ANARCHIST_WIND_UNITS)[number] => !!x);

  const rangedWeapons = unit.weapons.filter((w) => w.type === 'RANGED');
  const meleeWeapons = unit.weapons.filter((w) => w.type === 'MELEE');

  const ask = async (qRaw?: string) => {
    const q = (qRaw ?? chatDraft).trim();
    if (!q || chatBusy) return;
    setChatDraft('');
    const nextHistory = [...chatMsgs, { role: 'user' as const, content: q }];
    setChatMsgs(nextHistory);
    setChatBusy(true);
    try {
      const targetIndex = nextHistory.length;
      let streamed = false;
      const full = await askUnitBriefingQuestion(q, unit.id, g, profile, chatMsgs, (partial) => {
        if (!streamed) {
          streamed = true;
          setChatMsgs([...nextHistory, { role: 'assistant', content: partial }]);
        } else {
          setChatMsgs((cur) => cur.map((m, i) => (i === targetIndex ? { ...m, content: partial } : m)));
        }
      });
      setChatMsgs([...nextHistory, { role: 'assistant', content: full }]);
      hush();
      speak(full, 'cogitador');
    } catch (err) {
      const msg =
        aiReady === false
          ? L('Necesito DEEPSEEK_API_KEY en el servidor para responder preguntas abiertas; puedes revisar toda la Datasheet y pasar al Despliegue.', 'I need DEEPSEEK_API_KEY on the server to answer open questions; you can inspect the full Datasheet and proceed to Deployment.')
          : L(`Interferencia en el vox: ${err instanceof Error ? err.message : 'sin respuesta'}`, `Vox interference: ${err instanceof Error ? err.message : 'no response'}`);
      setChatMsgs([...nextHistory, { role: 'assistant', content: msg }]);
    } finally {
      setChatBusy(false);
    }
  };

  const totalPoints = units.reduce((sum, u) => sum + u.points, 0);
  const isLast = idx === units.length - 1;

  return (
    <div className="min-h-screen bg-[#140A0B] text-slate-100">
      {/* Barra superior de 3 zonas */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 bg-black/40 px-5 py-3">
        <div className="whitespace-nowrap shrink-0 font-display text-lg font-bold uppercase tracking-wider text-red-400">
          {L('Inspección de Ejército', 'Army Briefing')} · {profile.name}
        </div>

        <div className="flex items-center gap-3 text-xs text-slate-400">
          <span>{profile.detachment}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-slate-200">{totalPoints} pts</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-amber-300">
            {L('Unidad', 'Unit')} {idx + 1} / {units.length} ({seen.size} {L('revisadas', 'reviewed')})
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => {
              hush();
              onBack();
            }}
            className="whitespace-nowrap shrink-0 rounded-lg border border-white/15 px-3 py-1.5 text-xs text-slate-300 transition hover:bg-white/10"
          >
            ← {L('Cambiar ejército', 'Change army')}
          </button>
          {voiceOk && (
            <button
              onClick={() => {
                if (voiceOn) hush();
                setVoiceEnabled(!voiceOn);
              }}
              className={`whitespace-nowrap shrink-0 rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                voiceOn
                  ? 'border-fuchsia-500/50 bg-fuchsia-950/60 text-fuchsia-200'
                  : 'border-white/15 bg-white/5 text-slate-400'
              }`}
            >
              {voiceOn ? L('🔊 Voz activa', '🔊 Voice on') : L('🔇 Voz apagada', '🔇 Voice off')}
            </button>
          )}
          <button
            onClick={() => {
              hush();
              onDeploy();
            }}
            className="whitespace-nowrap shrink-0 rounded-lg bg-red-600 px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-white shadow-[0_0_20px_rgba(220,38,38,0.3)] transition hover:bg-red-500"
          >
            {L('Ir al Despliegue', 'Go to Deployment')} ▶
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-[1380px] px-4 py-5">
        {/* Regla del ejército y destacamento */}
        <div className="mb-5 grid gap-3 rounded-xl border border-white/10 bg-black/30 p-4 md:grid-cols-2">
          <div>
            <div className="font-display text-xs font-bold uppercase tracking-wider text-amber-300">
              {L('Regla de Ejército', 'Army Rule')} · Dark Pacts
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-300">{profile.armyRule}</p>
          </div>
          <div className="border-t border-white/10 pt-3 md:border-l md:border-t-0 md:pl-4 md:pt-0">
            <div className="font-display text-xs font-bold uppercase tracking-wider text-red-300">
              {L('Destacamento', 'Detachment')} · {profile.detachment}
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-300">{profile.detachmentRule}</p>
          </div>
        </div>

        {/* Escenario principal en 3 columnas limpias en escritorio: Índice de unidades | Foto + Datasheet | Cogitador */}
        <div className="grid gap-5 lg:grid-cols-[260px_minmax(0,1fr)_360px]">
          {/* Columna 1: Lista de unidades */}
          <aside className="flex flex-col gap-1.5">
            <div className="mb-1 font-display text-xs font-bold uppercase tracking-wider text-slate-400">
              {L('Orden de batalla', 'Order of Battle')} ({units.length})
            </div>
            {units.map((u, i) => {
              const active = i === idx;
              const visited = seen.has(u.id);
              const isReserve = u.specialRules.some((r) => /deep strike/i.test(r.name));
              const isLeader = !!u.canLeadUnitIds?.length;
              return (
                <button
                  key={u.id}
                  onClick={() => setIdx(i)}
                  className={`flex items-center gap-2.5 rounded-xl border p-2 text-left transition ${
                    active
                      ? 'border-red-500 bg-red-950/50 shadow-[0_0_20px_rgba(220,38,38,0.2)]'
                      : 'border-white/10 bg-black/30 hover:bg-white/5'
                  }`}
                >
                  <UnitPhoto unit={u.id} name={u.name} className="h-11 w-11 shrink-0 border border-white/15" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-bold text-slate-100">{u.name}</div>
                    <div className="truncate text-[11px] text-slate-400">
                      <span className="font-mono tabular-nums text-amber-300/90">{u.points} pts</span>
                      {isLeader ? L(' · Líder', ' · Leader') : isReserve ? ' · Deep Strike' : ''}
                    </div>
                  </div>
                  <span className={`text-xs font-bold ${visited ? 'text-emerald-400' : 'text-slate-600'}`}>
                    {visited ? '✓' : '·'}
                  </span>
                </button>
              );
            })}
          </aside>

          {/* Columna 2: Foto + Datasheet completa */}
          <section className="flex flex-col gap-4 rounded-xl border border-white/10 bg-black/35 p-5">
            {/* Cabecera con Foto grande y resumen */}
            <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
              <div className="relative shrink-0 overflow-hidden rounded-xl border border-red-500/40 bg-[#1B0D10] shadow-2xl">
                <UnitPhoto
                  unit={unit.id}
                  name={unit.name}
                  round={false}
                  className="h-52 w-full sm:h-52 sm:w-52 object-cover"
                />
              </div>

              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium text-amber-300/90">
                  {unit.role} · <span className="font-mono tabular-nums">{unit.points} pts</span> · {unit.modelsCount}{' '}
                  {unit.modelsCount === 1 ? L('miniatura', 'model') : L('miniaturas', 'models')} · {L('Peana', 'Base')} {unit.baseMm} mm
                </div>
                <h2 className="mt-1 font-display text-3xl font-bold uppercase tracking-wide text-white [text-wrap:balance]">
                  {unit.name}
                </h2>
                <p className="mt-2 text-sm italic leading-relaxed text-slate-300">{unit.dossierQuote}</p>

                {/* Vínculos de mando Líder / Escuadra */}
                {(leadsUnits.length > 0 || ledBy.length > 0) && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-300">
                    {leadsUnits.map((target) => (
                      <button
                        key={target.id}
                        onClick={() => selectById(target.id)}
                        className="whitespace-nowrap shrink-0 rounded-lg border border-amber-500/35 bg-amber-950/30 px-2.5 py-1 text-xs font-medium text-amber-200 transition hover:bg-amber-900/40"
                      >
                        {L('Lidera a', 'Leads')}: {target.name} →
                      </button>
                    ))}
                    {ledBy.map((leader) => (
                      <button
                        key={leader.id}
                        onClick={() => selectById(leader.id)}
                        className="whitespace-nowrap shrink-0 rounded-lg border border-red-500/35 bg-red-950/30 px-2.5 py-1 text-xs font-medium text-red-200 transition hover:bg-red-900/40"
                      >
                        {L('Líder asignado', 'Attached Leader')}: {leader.name} →
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Datasheet: Atributos principales */}
            <div className="border-t border-white/10 pt-4">
              <div className="mb-2 flex items-baseline justify-between">
                <h3 className="font-display text-sm font-bold uppercase tracking-wider text-slate-200">
                  {L('Datasheet · Perfil y Atributos', 'Datasheet · Profile & Stats')}
                </h3>
                <span className="text-[11px] uppercase tracking-wide text-slate-500">
                  {unit.keywords.join(' · ').replace(/_/g, ' ')}
                </span>
              </div>

              <div className="grid grid-cols-6 gap-2 text-center">
                {(
                  [
                    [L('Movimiento (M)', 'Move (M)'), `${unit.stats.movement}"`],
                    [L('Resistencia (R)', 'Toughness (T)'), unit.stats.toughness],
                    [L('Salvación (Sv)', 'Save (Sv)'), `${unit.stats.save}+${unit.stats.invuln ? ` / ${unit.stats.invuln}++` : ''}`],
                    [L('Heridas (H)', 'Wounds (W)'), unit.stats.woundsPerModel],
                    [L('Liderazgo (L)', 'Leadership (Ld)'), `${unit.stats.leadership}+`],
                    ['OC', unit.stats.oc],
                  ] as const
                ).map(([label, val]) => (
                  <div key={label} className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-2">
                    <div className="text-[10px] text-slate-400">{label}</div>
                    <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-white">{val}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Tablas de armas */}
            <div className="space-y-3 border-t border-white/10 pt-4">
              <h3 className="font-display text-sm font-bold uppercase tracking-wider text-slate-200">
                {L('Armamento en la Datasheet', 'Datasheet Wargear')}
              </h3>

              {[
                { label: L('Armas a distancia', 'Ranged Weapons'), list: rangedWeapons },
                { label: L('Armas cuerpo a cuerpo', 'Melee Weapons'), list: meleeWeapons },
              ]
                .filter((grp) => grp.list.length > 0)
                .map((grp) => (
                  <div key={grp.label} className="overflow-x-auto rounded-lg border border-white/10 bg-black/40 p-2.5">
                    <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300/90">
                      {grp.label}
                    </div>
                    <table className="w-full text-xs">
                      <thead className="text-[10px] uppercase text-slate-500">
                        <tr>
                          <th className="py-1 text-left">{L('Arma', 'Weapon')}</th>
                          <th className="px-2 text-center">{L('Alc', 'Rng')}</th>
                          <th className="px-2 text-center">A</th>
                          <th className="px-2 text-center">{L('HP/HA', 'BS/WS')}</th>
                          <th className="px-2 text-center">{L('F', 'S')}</th>
                          <th className="px-2 text-center">{L('FP', 'AP')}</th>
                          <th className="px-2 text-center">D</th>
                        </tr>
                      </thead>
                      <tbody className="font-mono tabular-nums">
                        {grp.list.map((w) => (
                          <tr key={w.id} className="border-t border-white/5">
                            <td className="py-1.5 pr-2 font-sans text-slate-100">
                              <span className="font-semibold">
                                {w.name}
                                {w.countInUnit > 1 && !w.name.includes('×') ? ` ×${w.countInUnit}` : ''}
                              </span>
                              {w.abilities.length > 0 && (
                                <div className="mt-0.5 text-[11px] text-amber-200/85">
                                  {w.abilities.map(abilityName).join(' · ')}
                                </div>
                              )}
                            </td>
                            <td className="px-2 text-center text-slate-300">
                              {w.type === 'MELEE' ? L('CaC', 'Melee') : `${w.rangeInches}"`}
                            </td>
                            <td className="px-2 text-center text-slate-200">{String(w.attacks)}</td>
                            <td className="px-2 text-center text-slate-200">
                              {w.skill === null ? 'Auto' : `${w.skill}+`}
                            </td>
                            <td className="px-2 text-center text-slate-200">{w.strength}</td>
                            <td className="px-2 text-center text-slate-200">{w.ap}</td>
                            <td className="px-2 text-center text-slate-200">{String(w.damage)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))}
            </div>

            {/* Habilidades especiales, movilidad y combos */}
            <div className="grid gap-4 border-t border-white/10 pt-4 md:grid-cols-2">
              <div className="space-y-2">
                <h3 className="font-display text-sm font-bold uppercase tracking-wider text-purple-300">
                  {L('Habilidades Especiales', 'Special Abilities')}
                </h3>
                {unit.specialRules.map((r) => (
                  <div key={r.name} className="rounded-lg border border-white/10 bg-white/[0.03] p-2.5 text-xs">
                    <div className="font-bold text-purple-200">{r.name}</div>
                    <div className="mt-0.5 leading-relaxed text-slate-300">{r.summary}</div>
                  </div>
                ))}
                {unit.movementNotes.length > 0 && (
                  <div className="pt-1">
                    <div className="mb-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      {L('Movilidad y Posicionamiento', 'Mobility & Positioning')}
                    </div>
                    <ul className="list-disc space-y-1 pl-4 text-xs leading-relaxed text-slate-300">
                      {unit.movementNotes.map((n) => (
                        <li key={n}>{n}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <h3 className="font-display text-sm font-bold uppercase tracking-wider text-emerald-300">
                  {L('Combos Tácticos y Estratagemas', 'Tactical Combos & Stratagems')}
                </h3>
                {unit.tacticalCombos.map((c) => (
                  <div key={c} className="rounded-lg border border-white/10 bg-white/[0.03] p-2.5 text-xs leading-relaxed text-slate-200">
                    {c}
                  </div>
                ))}
                {unit.idealStratagems.length > 0 && (
                  <div className="pt-1">
                    <div className="mb-1 text-[11px] font-bold uppercase tracking-wider text-amber-300/90">
                      {L('Estratagemas clave para esta unidad', 'Key stratagems for this unit')}
                    </div>
                    <div className="space-y-1">
                      {unit.idealStratagems.map((sid) => {
                        const st = STRAT_BY_ID[sid];
                        if (!st) return null;
                        return (
                          <div key={sid} className="text-xs text-slate-300">
                            <span className="font-semibold text-amber-200">
                              {st.name} ({st.cpCost} {L('PM', 'CP')})
                            </span>
                            : {st.summary}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Columna 3: El Cogitador explicando la unidad y respondiendo dudas */}
          <aside className="flex flex-col gap-3 rounded-xl border border-amber-500/35 bg-[#160B0D] p-4">
            <div className="flex items-start gap-3">
              <div className="shrink-0 rounded-xl border border-amber-500/35 bg-[#0e0708] p-1">
                <Cogitator
                  mood={lesson.mood}
                  talking={isSpeaking || loadingLesson}
                  walking={false}
                  facing="left"
                  size={84}
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-display text-sm font-bold uppercase tracking-wider text-amber-300">
                  {L('Comisaria Cogitadora', 'Commissar Cogitator')}
                </div>
                <div className="text-[11px] text-slate-400">
                  {loadingLesson
                    ? L('Analizando ficha técnica con DeepSeek…', 'Analyzing datasheet with DeepSeek…')
                    : lesson.fromAi
                      ? L('Análisis en directo · DeepSeek', 'Live analysis · DeepSeek')
                      : L('Manual táctico de la flota', 'Fleet tactical manual')}
                </div>
                {voiceOk && (
                  <button
                    onClick={() => {
                      hush();
                      speak(`${unit.name}. ${lesson.speech}`, 'cogitador');
                    }}
                    className="mt-2 whitespace-nowrap shrink-0 rounded-md border border-fuchsia-500/40 bg-fuchsia-950/50 px-2.5 py-1 text-[11px] font-semibold text-fuchsia-200 transition hover:bg-fuchsia-900/60"
                  >
                    {isSpeaking ? L('🔊 Narrando…', '🔊 Speaking…') : L('🔊 Repetir explicación', '🔊 Replay explanation')}
                  </button>
                )}
              </div>
            </div>

            <div className="rounded-lg border border-white/10 bg-black/30 p-3 text-[13.5px] leading-relaxed text-slate-100">
              {lesson.speech}
            </div>

            <div className="rounded-lg border border-amber-500/25 bg-amber-950/20 px-3 py-2 text-xs text-amber-200">
              <strong>{L('Clave en mesa:', 'Tabletop key:')}</strong> {lesson.tip}
            </div>

            {/* Sinergias con otras unidades del ejército */}
            {lesson.synergies.length > 0 && (
              <div className="space-y-1.5 border-t border-white/10 pt-3">
                <div className="font-display text-xs font-bold uppercase tracking-wider text-slate-300">
                  {L('Sinergias en tu ejército (clic para inspeccionar)', 'Army synergies (click to inspect)')}
                </div>
                {lesson.synergies.map((syn) => (
                  <button
                    key={syn.partnerId}
                    onClick={() => selectById(syn.partnerId)}
                    className="w-full rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-left transition hover:border-amber-500/40 hover:bg-amber-950/25"
                  >
                    <div className="flex items-center justify-between text-xs font-bold text-amber-200">
                      <span>↔ {syn.partnerName}</span>
                      <span className="text-[11px] font-normal text-slate-400">{L('Ver ficha', 'View sheet')} →</span>
                    </div>
                    <div className="mt-0.5 text-[11.5px] leading-snug text-slate-300">{syn.note}</div>
                  </button>
                ))}
              </div>
            )}

            {/* Chat Q&A directo con DeepSeek sobre la unidad */}
            <div className="mt-auto border-t border-white/10 pt-3">
              <div className="mb-1.5 font-display text-xs font-bold uppercase tracking-wider text-fuchsia-300">
                {L('Pregunta sobre', 'Ask about')} {unit.name}
              </div>
              {chatMsgs.length > 0 && (
                <div className="mb-2 max-h-40 space-y-1.5 overflow-y-auto pr-1 text-xs">
                  {chatMsgs.map((m, i) => (
                    <div
                      key={i}
                      className={`rounded-lg px-2.5 py-1.5 leading-relaxed ${
                        m.role === 'user'
                          ? 'ml-6 bg-white/15 text-white'
                          : 'mr-3 border border-fuchsia-500/30 bg-fuchsia-950/35 text-fuchsia-100'
                      }`}
                    >
                      {m.content}
                    </div>
                  ))}
                </div>
              )}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void ask();
                }}
                className="flex gap-1.5"
              >
                <input
                  value={chatDraft}
                  onChange={(e) => setChatDraft(e.target.value)}
                  placeholder={L('¿Cómo despliego o uso esta unidad?', 'How do I deploy or use this unit?')}
                  className="min-w-0 flex-1 rounded-lg border border-white/15 bg-black/50 px-3 py-1.5 text-xs text-white placeholder:text-slate-500 outline-none focus:border-amber-400"
                />
                <button
                  disabled={chatBusy || !chatDraft.trim()}
                  className="whitespace-nowrap shrink-0 rounded-lg bg-fuchsia-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-fuchsia-500 disabled:opacity-40"
                >
                  {chatBusy ? '…' : L('Enviar', 'Send')}
                </button>
              </form>
            </div>

            {/* Controles Anterior / Siguiente / Ir al Despliegue */}
            <div className="flex items-center gap-2 border-t border-white/10 pt-3">
              <button
                disabled={idx === 0}
                onClick={() => setIdx((i) => Math.max(0, i - 1))}
                className="whitespace-nowrap shrink-0 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 disabled:opacity-35"
              >
                ← {L('Anterior', 'Previous')}
              </button>
              {!isLast ? (
                <button
                  onClick={() => setIdx((i) => Math.min(units.length - 1, i + 1))}
                  className="whitespace-nowrap shrink-0 flex-1 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-black hover:bg-amber-400"
                >
                  {L('Siguiente unidad', 'Next unit')} →
                </button>
              ) : (
                <button
                  onClick={() => {
                    hush();
                    onDeploy();
                  }}
                  className="whitespace-nowrap shrink-0 flex-1 rounded-lg bg-red-600 px-4 py-2 text-xs font-bold uppercase tracking-wider text-white hover:bg-red-500"
                >
                  {L('Ir al Despliegue', 'Go to Deployment')} ▶
                </button>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
