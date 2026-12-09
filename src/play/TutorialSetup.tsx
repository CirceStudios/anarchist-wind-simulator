// Pantalla previa de selección de ejército para el Tutorial del Cogitador.
// Permite elegir el ejército predeterminado (The Anarchist Wind) y deja preparada la arquitectura para futuras facciones/listas.
import { useState } from 'react';
import { ANARCHIST_WIND_BASE_POINTS, ANARCHIST_WIND_UNITS } from '../data/anarchistWindArmy';
import { officialObjectives, officialTerrain } from '../data/officialMaps';
import { L } from '../i18n';
import TutorialBoard from '../tutorial/TutorialBoard';
import type { DeploymentMapType } from '../types/warhammer';
import { BattleConfig, commanderFor, MAPS, SCENARIOS } from './battle';
import { ANARCHIST_WIND_PROFILE, ArmyTutorialProfile } from './cogitatorTour';
import { DIFFICULTY, Difficulty } from './game';
import { BANNER_ART } from './ResolutionRoom';
import UnitPhoto from './UnitPhoto';

const MAP_NAME: Record<DeploymentMapType, string> = {
  get 'Hammer and Anvil'() { return L('Hammer and Anvil (yunque y martillo)', 'Hammer and Anvil'); },
  get 'Dawn of War'() { return L('Dawn of War (frentes)', 'Dawn of War'); },
  get 'Search and Destroy'() { return L('Search and Destroy (esquinas)', 'Search and Destroy'); },
  get 'Crucible of Battle'() { return L('Crucible of Battle (diagonal)', 'Crucible of Battle'); },
  get 'Sweeping Engagement'() { return L('Sweeping Engagement (escalonado)', 'Sweeping Engagement'); },
  get 'Carguero Clase Gélida'() { return L('Carguero Clase Gélida (abordaje)', 'Frost-Class Freighter (boarding)'); },
  get 'Crucero de Escolta'() { return L('Crucero de Escolta (abordaje)', 'Escort Cruiser (boarding)'); },
  get 'Muelle Orbital'() { return L('Muelle Orbital (atraque)', 'Orbital Dock (berthing)'); },
  get 'Distrito del Diezmo'() { return L('Distrito del Diezmo (ciudad)', 'Tithe District (city)'); },
  get 'Muralla de la Colmena'() { return L('Muralla de la Colmena (asedio)', 'Hive Wall (siege)'); },
  get 'El Último Bastión'() { return L('El Último Bastión (la resistencia final)', 'The Last Bastion (final stand)'); },
};

interface ArmyCatalogEntry {
  id: string;
  name: string;
  faction: string;
  detachment: string;
  points: string;
  summary: string;
  available: boolean;
  profile?: ArmyTutorialProfile;
}

function getTutorialArmies(): ArmyCatalogEntry[] {
  return [
    {
      id: ANARCHIST_WIND_PROFILE.id,
      name: ANARCHIST_WIND_PROFILE.name,
      faction: 'Chaos Space Marines',
      detachment: ANARCHIST_WIND_PROFILE.detachment,
      points: `${ANARCHIST_WIND_BASE_POINTS} pts · ${ANARCHIST_WIND_UNITS.length} ${L('unidades', 'units')}`,
      summary: L(
        'Lista fija de incursión con Lord Discordant, Legionaries + Master of Executions, Possessed + Master of Possession, Havocs, Chaos Terminators y Obliterators.',
        'Fixed incursion list featuring Lord Discordant, Legionaries + Master of Executions, Possessed + Master of Possession, Havocs, Chaos Terminators, and Obliterators.'
      ),
      available: true,
      profile: ANARCHIST_WIND_PROFILE,
    },
    {
      id: 'future_space_marines',
      name: 'Adeptus Astartes (Gladius)',
      faction: 'Space Marines',
      detachment: 'Gladius Task Force',
      points: L('1000 pts · Próxima fase', '1000 pts · Next phase'),
      summary: L(
        'Tutorial táctico de Doctrinas de Combate y Oath of Moment para listas del Imperio.',
        'Tactical tutorial on Combat Doctrines and Oath of Moment for Imperium lists.'
      ),
      available: false,
    },
    {
      id: 'future_orks',
      name: L('Marea Verde de Grakkuz', "Grakkuz's Green Tide"),
      faction: 'Orks',
      detachment: 'War Horde',
      points: L('1000 pts · Próxima fase', '1000 pts · Next phase'),
      summary: L(
        'Asalto masivo, cálculo de Waaagh! y saturación en cuerpo a cuerpo.',
        'Mass assault, Waaagh! timing, and melee saturation.'
      ),
      available: false,
    },
    {
      id: 'future_custom',
      name: L('Tus listas del Creador', 'Your Army Builder Lists'),
      faction: L('Creador de ejércitos', 'Army Builder'),
      detachment: L('Adaptativo con DeepSeek', 'Adaptive with DeepSeek'),
      points: L('1000–3000 pts · Próxima fase', '1000–3000 pts · Next phase'),
      summary: L(
        'Entrenamiento automático adaptado a cualquier lista que montes en el Creador.',
        'Automatic training tailored to any roster you build in the Army Builder.'
      ),
      available: false,
    },
  ];
}

interface Props {
  config: BattleConfig;
  setConfig: (c: BattleConfig) => void;
  difficulty: Difficulty;
  setDifficulty: (d: Difficulty) => void;
  onBack: () => void;
  onContinue: (profile: ArmyTutorialProfile) => void;
}

export default function TutorialSetup({
  config,
  setConfig,
  difficulty,
  setDifficulty,
  onBack,
  onContinue,
}: Props) {
  const [selectedArmyId, setSelectedArmyId] = useState<string>(ANARCHIST_WIND_PROFILE.id);
  const armies = getTutorialArmies();
  const chosenEntry = armies.find((a) => a.id === selectedArmyId && a.available) ?? armies[0];
  const activeProfile = chosenEntry.profile ?? ANARCHIST_WIND_PROFILE;
  const sc = SCENARIOS[config.scenario] ?? SCENARIOS[0];
  const cmd = commanderFor(sc.faction);
  const section = 'mb-2 font-display text-sm font-bold uppercase tracking-wider text-slate-300';

  return (
    <div className="min-h-screen bg-[#140A0B] px-4 py-8 text-slate-100">
      <div className="mx-auto max-w-6xl">
        {/* Cabecera hero */}
        <div className="relative mb-6 flex h-48 items-end justify-between overflow-hidden rounded-2xl border border-white/10 p-5">
          <img
            src={BANNER_ART}
            alt="The Anarchist Wind"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover object-[50%_35%]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#140A0B] via-[#140A0B]/45 to-transparent" />
          <div className="relative drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
            <div className="font-display text-sm font-bold uppercase tracking-[0.35em] text-amber-300/90">
              {L('Academia del Cogitador', 'Cogitator Academy')}
            </div>
            <h1 className="font-display text-3xl font-bold uppercase tracking-wider text-red-400">
              {L('Selección de ejército', 'Army Selection')} <span className="text-slate-200">{L('· Tutorial interactivo', '· Interactive Tutorial')}</span>
            </h1>
          </div>
          <div className="relative flex flex-wrap justify-end gap-2">
            <button
              onClick={onBack}
              className="whitespace-nowrap shrink-0 rounded-lg border border-white/15 bg-black/55 px-4 py-2 text-sm text-slate-200 transition hover:bg-white/10"
            >
              {L('← Volver', '← Back')}
            </button>
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-[1.15fr_1fr]">
          {/* Columna izquierda: selección de ejército + rival */}
          <div className="flex flex-col gap-4">
            <div className="rounded-xl border border-white/10 bg-black/30 p-4">
              <div className="mb-1 font-display text-sm font-bold uppercase tracking-wider text-amber-300">
                {L('1. Elige el ejército que vas a aprender', '1. Choose the army you will learn')}
              </div>
              <p className="mb-3 text-xs leading-relaxed text-slate-400">
                {L(
                  'El Cogitador preparará primero una inspección con la foto y la Datasheet de cada unidad, después harás el despliegue real y finalmente jugarás con sus consejos en vivo.',
                  'The Cogitator will first guide an inspection with each unit photo and Datasheet, then you will run full deployment, and finally play with live tactical advice.'
                )}
              </p>

              <div className="grid gap-2.5">
                {armies.map((army) => {
                  const selected = army.id === selectedArmyId;
                  return (
                    <button
                      key={army.id}
                      disabled={!army.available}
                      onClick={() => army.available && setSelectedArmyId(army.id)}
                      className={`rounded-xl border p-3.5 text-left transition ${
                        !army.available
                          ? 'cursor-not-allowed border-white/10 bg-white/[0.02] opacity-45'
                          : selected
                            ? 'border-red-500 bg-red-950/45 shadow-[0_0_24px_rgba(220,38,38,0.18)]'
                            : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.06]'
                      }`}
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <div className="font-display text-lg font-bold uppercase tracking-wide text-slate-100">
                          {army.name}
                        </div>
                        <div className="font-mono text-xs tabular-nums text-amber-300">
                          {army.available ? L('Predeterminado · Activo', 'Default · Active') : L('Próxima fase', 'Next phase')}
                        </div>
                      </div>
                      <div className="mt-0.5 text-xs text-slate-400">
                        {army.faction} · {army.detachment} · <span className="font-mono tabular-nums">{army.points}</span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{army.summary}</p>

                      {army.available && (
                        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/10 pt-2.5">
                          {ANARCHIST_WIND_UNITS.map((u) => (
                            <div key={u.id} className="flex items-center gap-1.5">
                              <UnitPhoto unit={u.id} name={u.name} className="h-8 w-8 border border-red-500/40" />
                              <span className="text-[11px] text-slate-300">{u.name.replace(/\s*\(.*?\)/, '')}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Rival de entrenamiento */}
            <div className="rounded-xl border border-white/10 bg-black/30 p-4">
              <div className={section}>{L('2. Rival de práctica', '2. Practice Opponent')}</div>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {SCENARIOS.map((x, i) => (
                  <button
                    key={x.id}
                    onClick={() => setConfig({ ...config, scenario: i, map: x.deploymentMap })}
                    className={`rounded-lg border px-3 py-2 text-left transition ${
                      config.scenario === i ? 'border-red-500 bg-red-950/50' : 'border-white/10 hover:bg-white/5'
                    }`}
                  >
                    <div className="text-sm font-bold text-slate-100">{x.faction}</div>
                    <div className="truncate text-[11px] text-slate-400">
                      {x.title.replace(/\s*\(.*?\)\s*/g, ' ').trim()} · {x.difficulty}
                    </div>
                  </button>
                ))}
              </div>
              <div className="mt-2.5 text-xs text-slate-400">
                {L('Comandante rival:', 'Enemy commander:')} <span className="text-slate-200">{cmd.name}</span> · {sc.tacticalBrief}
              </div>
            </div>

            {/* Dificultad */}
            <div className="rounded-xl border border-white/10 bg-black/30 p-4">
              <div className={section}>{L('3. Nivel del rival', '3. Opponent Level')}</div>
              <div className="grid gap-1.5 sm:grid-cols-3">
                {(Object.keys(DIFFICULTY) as Difficulty[]).map((d) => (
                  <button
                    key={d}
                    onClick={() => setDifficulty(d)}
                    className={`rounded-lg border px-3 py-2 text-left transition ${
                      difficulty === d ? 'border-red-500 bg-red-950/50' : 'border-white/10 hover:bg-white/5'
                    }`}
                  >
                    <div className="text-sm font-bold text-slate-100">{DIFFICULTY[d].label}</div>
                    <div className="text-[11px] text-slate-400">{DIFFICULTY[d].hint}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Columna derecha: mapa + itinerario + botón principal */}
          <div className="flex flex-col gap-4">
            <div className="rounded-xl border border-white/10 bg-black/30 p-4">
              <div className={section}>{L('Mapa de despliegue', 'Deployment Map')}</div>
              <div className="flex flex-wrap gap-1.5">
                {MAPS.map((m) => (
                  <button
                    key={m}
                    onClick={() => setConfig({ ...config, map: m })}
                    className={`whitespace-nowrap shrink-0 rounded-lg border px-3 py-1.5 text-left text-xs transition ${
                      config.map === m ? 'border-red-500 bg-red-950/50 font-bold text-white' : 'border-white/10 text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    {MAP_NAME[m]}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-white/10">
              <TutorialBoard
                placements={{}}
                alive={{}}
                units={[]}
                terrain={officialTerrain(config.map)}
                objectives={officialObjectives(config.map)}
                map={config.map}
                highlight="zones"
                guidePos={{ x: 30, y: 22 }}
                mood="pensando"
                talking={false}
                cogitatorHidden
              />
            </div>

            <div className="rounded-xl border border-amber-500/35 bg-amber-950/20 p-4">
              <div className="mb-2 font-display text-sm font-bold uppercase tracking-wider text-amber-300">
                {L('Fases de este entrenamiento', 'Training Stages')}
              </div>
              <ol className="space-y-2 text-xs leading-relaxed text-slate-300">
                <li>
                  <strong className="text-slate-100">{L('01. Tu Ejército al detalle:', '01. Your Army in Detail:')}</strong>{' '}
                  {L('revisión separada unidad por unidad con su fotografía y Datasheet completa.', 'unit-by-unit breakdown with miniature photo and full Datasheet.')}
                </li>
                <li>
                  <strong className="text-slate-100">{L('02. Despliegue real:', '02. Live Deployment:')}</strong>{' '}
                  {L('tirada de Atacante/Defensor, elección de Reservas Deep Strike y colocación en tu zona roja.', 'Attacker/Defender roll-off, Deep Strike Reserves selection, and placement in your red zone.')}
                </li>
                <li>
                  <strong className="text-slate-100">{L('03. Combate guiado:', '03. Guided Combat:')}</strong>{' '}
                  {L('sinergias, Pactos Oscuros, Estratagemas y consejos del Cogitador en tiempo real.', 'synergies, Dark Pacts, Stratagems, and real-time Cogitator coaching.')}
                </li>
              </ol>
            </div>

            <button
              onClick={() => onContinue(activeProfile)}
              className="whitespace-nowrap shrink-0 rounded-xl bg-red-600 px-6 py-4 font-display text-xl font-bold uppercase tracking-widest text-white shadow-[0_0_36px_rgba(220,38,38,0.35)] transition hover:bg-red-500"
            >
              {L('Ver mi Ejército y Empezar ▶', 'Inspect My Army & Start ▶')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
