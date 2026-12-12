import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isActivatingControl, isTyping } from '../utils/typing';
import { officialObjectives, officialTerrain } from '../data/officialMaps';
import { DeploymentMapType } from '../types/warhammer';
import { BOARD_UNITS, Placement, Pos, Ring } from '../tutorial/scenes';
import { SIEGE_BOARD } from '../data/siegeLegion';
import TutorialBoard, { BoardFx, MINI_PHOTOS, unitRadius } from '../tutorial/TutorialBoard';
import UnitPhoto from './UnitPhoto';
import CogitatorPanel from './CogitatorPanel';
import CogitatorSpotlightTour from './CogitatorSpotlightTour';
import { ANARCHIST_WIND_PROFILE, ArmyTutorialProfile, clearTourLessonCache } from './cogitatorTour';
import TutorialArmyBriefing from './TutorialArmyBriefing';
import TutorialSetup from './TutorialSetup';
import FilmPanel from './FilmPanel';
import { decideFilm, estadisticaListas, filmPersona, FilmRecord, forgetFilms, formarEjercitos, formarRival, getCircePersona, getCogitadorFilmPersona, learnFilm, loadFilms, VoxLine } from './film';

/** 'si' = contra el Cogitador con DeepSeek, él forma su propio ejército al empezar. */
export const RIVAL_FORMA_KEY = 'aw-rival-forma';

/** 'no' = la película juega los ejércitos de siempre; si no, Circe y el Cogitador forman los suyos con DeepSeek. */
const FILM_LISTS_KEY = 'aw-pelicula-listas';
import StratagemMenu from './StratagemMenu';
import { backfill, ingest, learnAbout, loadArchive, setLiveSession } from './archivo';
const Expediente = lazy(() => import('./Expediente'));
const Cruzada = lazy(() => import('./Cruzada'));
import Inicio from './Inicio';
import { briefing, pendingCfg, resolveBattle } from './galaxia/batallas';
import { boonLabel, consumeBoons, flushTemple, GOD_INFO, GODS, judge, loadTemple, onTemple, temple, Verdict } from './templo';
import { fxName, legion, markLabel, rankOf, RANKS, vetsForBattle } from './veteranos';
import type { BattleMemory } from './cogitatorAI';
import { hush, setVoiceEnabled, speak, speaking, useVoice } from './voice';
import { decide, forgetBrain, getPersona, learn, loadBrain, pickDeploy, pickDetachments, pickReserves, STYLES, AiStyle } from './enemyBrain';
import { attackOdds } from '../tutorial/odds';
import ResolutionRoom, { BANNER_ART, loadSpeed, saveSpeed, Speed } from './ResolutionRoom';
import { DiceTray } from '../tutorial/DiceTray';
import { BattleConfig, battle, commanderFor, DEFAULT_CONFIG, LOADOUT_OPTIONS, MAPS, mesaAncho, MESA_W, SCENARIOS } from './battle';
const ArmyBuilder = lazy(() => import('./ArmyBuilder').then((m) => ({ default: m.ArmyBuilder })));
import { cargarListas } from './listasGuardadas';
import { FORMATO_LISTA, FORMATOS, LISTAS_BASE, listaBase, puntosLista, validarLista, type Formato, type Lista } from '../data/catalogo/listas';

/** Índice del escenario de Space Marines (el único rival que juega listas, y por tanto 2000 y 3000 puntos). */
const SM_SCENARIO = Math.max(0, SCENARIOS.findIndex((x) => x.faction === 'Space Marines'));
const FILM_FORMAT_KEY = 'aw-pelicula-formato';
import { Chronicle, DEFAULT_NAMES, fame, loadChronicle, nextMission, recordBattle, saveChronicle, BattleRecord } from './chronicle';
import { actionsFor, analysis, Answer, Step, whyNoShot } from './flow';
import { BoardLayers, Datasheet, ExamCard, Heatmap, LayerBar, LayerKey, PhaseBar, SightLines, Timeline } from './Teach';
import { examFor, examReport } from './professor';
import * as Mi from './missions';
import { clearCurrent, loadCurrent, loadReplays, SavedGame, saveCurrent, Session, storeReplay } from './session';
import { bodyguards, DIFFICULTY, fotoDe, Difficulty, Game, hasLeader, isEngaged, leaderName, maxWounds, objectiveOf, objectivesHeld, PHASE_NAME, ROUNDS, squadOf, statsOf, unitName, woundsLeft } from './game';
import { stratCard } from './smStrats';
import * as sfx from './sfx';
import { chargeCry, playVolley, volleyOf } from './disparos';
import { L } from '../i18n';

interface Props {
  onExit: () => void; // al tutorial
  onAdvanced?: () => void; // al simulador completo
}

const FRIENDLY_INFO = Object.fromEntries([...BOARD_UNITS, ...SIEGE_BOARD].map((u) => [u.id, u]));
const REVEAL_MS = 1700;
const CONFIG_KEY = 'aw-config-v1';

const MAP_NAME: Record<DeploymentMapType, string> = {
  get 'Hammer and Anvil'() { return L('Hammer and Anvil (yunque y martillo)', 'Hammer and Anvil'); },
  get 'Dawn of War'() { return L('Dawn of War (frentes)', 'Dawn of War'); },
  get 'Search and Destroy'() { return L('Search and Destroy (esquinas)', 'Search and Destroy'); },
  get 'Crucible of Battle'() { return L('Crucible of Battle (diagonal)', 'Crucible of Battle'); },
  get 'Sweeping Engagement'() { return L('Sweeping Engagement (escalonado)', 'Sweeping Engagement'); },
  get 'Carguero Clase Gélida'() { return L('Carguero Clase Gélida (abordaje)', 'Ice-Class Freighter (boarding)'); },
  get 'Crucero de Escolta'() { return L('Crucero de Escolta (abordaje)', 'Escort Cruiser (boarding)'); },
  get 'Muelle Orbital'() { return L('Muelle Orbital (atraque)', 'Orbital Dock (docking)'); },
  get 'Distrito del Diezmo'() { return L('Distrito del Diezmo (ciudad)', 'Tithe District (city)'); },
  get 'Muralla de la Colmena'() { return L('Muralla de la Colmena (asedio)', 'Hive Wall (siege)'); },
  get 'El Último Bastión'() { return L('El Último Bastión (la resistencia final)', 'The Last Bastion (final stand)'); },
};

function loadConfig(): BattleConfig {
  try {
    const c = JSON.parse(localStorage.getItem(CONFIG_KEY) ?? 'null');
    if (c && typeof c.scenario === 'number')
      return {
        ...DEFAULT_CONFIG,
        ...c,
        loadout: { ...DEFAULT_CONFIG.loadout, ...c.loadout },
        mission: { ...DEFAULT_CONFIG.mission, ...c.mission, twist: 'none', challenger: false },
        heavyInRuins: true,
        aiSecondaries: true,
        scouts: true,
        rerolls: true,
        modelRange: true,
        codex11: true,
        altDeploy: true,
        secFill: true,
        surrender: true,
        stickyCultists: true,
        termBolters: true,
        stratCheck: true,
        smStrats: true,
        missionMarks: true,
        legionHits: true,
        aiFull: true,
        tsfFull: true,
        bloodAny: true,
        bigGuns: true,
        chargeWrap: true,
        freeForm: true,
        aiSurrender: true,
        eFallback: true,
        engage2: true,
        smKit: true,
        deployGap: true,
        voxAgil: true,
        coverLOS: true,
        splitLeader: true, mesa90: true,
      }; // giros y Challenger desactivados; vehículos en ruinas
  } catch {
    /* config por defecto */
  }
  return { ...DEFAULT_CONFIG, heavyInRuins: true, aiSecondaries: true, scouts: true, rerolls: true, modelRange: true, codex11: true, altDeploy: true, secFill: true, surrender: true, stickyCultists: true, termBolters: true, stratCheck: true, smStrats: true, missionMarks: true, legionHits: true, aiFull: true, tsfFull: true, bloodAny: true, bigGuns: true, chargeWrap: true, freeForm: true, aiSurrender: true, eFallback: true, engage2: true, smKit: true, deployGap: true, voxAgil: true, coverLOS: true, splitLeader: true, mesa90: true };
}

/** Configuración pedida por la URL (?rival=N&mapa=...&despliegue=0), para probar. */
function urlConfig(base: BattleConfig): BattleConfig {
  const q = new URLSearchParams(window.location.search);
  const c = { ...base };
  if (q.has('rival')) {
    c.scenario = Math.max(0, Math.min(SCENARIOS.length - 1, Number(q.get('rival')) || 0));
    c.map = SCENARIOS[c.scenario].deploymentMap;
  }
  const m = q.get('mapa') as DeploymentMapType | null;
  if (m && MAPS.includes(m)) c.map = m;
  if (q.get('despliegue') === '0') c.deploy = false;
  return c;
}

interface Replay {
  saved: SavedGame;
  idx: number;
  playing: boolean;
}

/** Junta las claves de veteranía de dos fuentes (la Cruzada trae las armas nuevas del árbol tecnológico). */
function mergeVets(a?: Record<string, string[]>, b?: Record<string, string[]>): Record<string, string[]> | undefined {
  if (!a) return b;
  const out: Record<string, string[]> = { ...a };
  for (const [id, keys] of Object.entries(b ?? {})) out[id] = [...new Set([...(out[id] ?? []), ...keys])];
  return out;
}

export default function PlayMode({ onExit, onAdvanced }: Props) {
  const [chronicle, setChronicle] = useState<Chronicle>(() => loadChronicle());
  const [screen, setScreen] = useState<'setup' | 'tutorial_setup' | 'army_briefing' | 'play'>('setup');
  const [tutorialProfile, setTutorialProfile] = useState<ArmyTutorialProfile>(ANARCHIST_WIND_PROFILE);
  const [difficulty, setDifficulty] = useState<Difficulty>('veterano');
  const [config, setConfigState] = useState<BattleConfig>(() => loadConfig());
  const setConfig = (c: BattleConfig) => {
    setConfigState(c);
    localStorage.setItem(CONFIG_KEY, JSON.stringify(c));
  };
  const [saved, setSaved] = useState<SavedGame | null>(() => loadCurrent());
  const [checkpointError, setCheckpointError] = useState(false);
  const [replays, setReplays] = useState<SavedGame[]>(() => loadReplays());
  const [replay, setReplay] = useState<Replay | null>(null);
  const replayRef = useRef<Replay | null>(null);
  replayRef.current = replay;
  const [version, setVersion] = useState(0);
  const bump = () => setVersion((v) => v + 1);

  const sessionRef = useRef<Session | null>(null);
  const [step, setStep] = useState<Step | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [lastRoll, setLastRoll] = useState<Step['roll'] | null>(null);
  const [revealing, setRevealing] = useState(false);
  const [radio, setRadio] = useState<string | null>(null);
  const [shake, setShake] = useState(0);
  const [flash, setFlash] = useState(0);
  const [auto, setAutoRaw] = useState(false);
  /** Avance automático de los pasos sin decisiones (se recuerda; en partida libre viene encendido). */
  const autoPref = () => localStorage.getItem('aw-auto') !== 'off';
  const setAuto = (v: boolean | ((a: boolean) => boolean)) =>
    setAutoRaw((a) => {
      const n = typeof v === 'function' ? v(a) : v;
      if (!sessionRef.current?.g.cfg.film) localStorage.setItem('aw-auto', n ? 'on' : 'off');
      return n;
    });
  const [layers, setLayers] = useState<Set<LayerKey>>(() => new Set((localStorage.getItem('aw-capas') ?? 'vision').split(',').filter(Boolean) as LayerKey[]));
  const toggleLayer = (k: LayerKey) =>
    setLayers((old) => {
      const n = new Set(old);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      localStorage.setItem('aw-capas', [...n].join(','));
      return n;
    });
  const [hovered, setHovered] = useState<string | null>(null);
  const [voiceOk, voiceOn] = useVoice();
  const paceRef = useRef({ busy: false }); // película: ellas siguen comentando
  const phaseMark = useRef({ key: '', rolls: 0 }); // película: dónde empezó la fase actual
  useEffect(() => () => hush(), []);
  const [music, setMusic] = useState(sfx.isMusicOn());
  const [effects, setEffects] = useState(sfx.isSfxOn());
  const [report, setReport] = useState<BattleRecord | null>(null);
  const [verdict, setVerdict] = useState<Verdict | null>(null); // el juicio de los dioses de la última batalla
  const [vetNotes, setVetNotes] = useState<string[]>([]); // ascensos, caídos y disformidad de la última batalla
  const [crusadeNotes, setCrusadeNotes] = useState<string[]>([]); // lo que la batalla cambia en la Cruzada
  const [cruzada, setCruzada] = useState(false); // pantalla de la Cruzada abierta
  const [home, setHome] = useState(true); // pantalla de inicio (Escaramuza · Cruzada · cargar)
  // el tablero cabe entero: en pantalla ancha se mide el hueco que queda y se ajusta el ancho a 60×44
  const boardBox = useRef<HTMLDivElement>(null);
  const [boardFit, setBoardFit] = useState<number | null>(null);
  useEffect(() => {
    const el = boardBox.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      setBoardFit(window.innerWidth >= 1024 && r.height > 150 ? Math.floor(Math.min(r.width, ((r.height - 2) * 60) / 44)) : null);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [screen, !!sessionRef.current]);
  const boardMax = boardFit ? `${boardFit}px` : 'max(420px, calc((74vh - 185px) * 60 / 44))';
  const quiet = useRef(false); // tras deshacer, no repetir sonidos ni redobles
  const [speed, setSpeedState] = useState<Speed>(() => loadSpeed());
  const setSpeed = (v: Speed) => {
    setSpeedState(v);
    saveSpeed(v);
  };
  const [stratOpen, setStratOpen] = useState(false); // menú de estratagemas
  const [roomBusy, setRoomBusy] = useState(false); // la Sala de Resolución está animando
  const memRef = useRef<BattleMemory>({ said: [], rolls: [], told: [], later: [] }); // lo que recuerda el Cogitador
  const voxRef = useRef<VoxLine[]>([]); // modo película: el canal de vox entre Circe y el Cogitador
  const [filmEnd, setFilmEnd] = useState<FilmRecord | 'pending' | null>(null);
  const [films, setFilms] = useState(() => loadFilms());
  const [tourOpen, setTourOpen] = useState(false);

  const session = sessionRef.current;
  const g = session?.g ?? null;
  const busy = !!session?.busy;
  const running = !!session && !session.done;
  // Las tiradas se resuelven en la Sala (salvo las que piden clic en el tablero, como Avanzar).
  // Al salir de cada una, el tablero se queda un momento a la vista con sus secuelas (heridas, escudo, carga)
  // antes de que se abra la siguiente: así cada golpe se asimila.
  const roomStep = !!g && isRoomStep(step);
  const [fx, setFx] = useState<BoardFx[]>([]);
  const [holdBoard, setHoldBoard] = useState(false);
  const [exiting, setExiting] = useState<{ step: Step; n: number } | null>(null);
  // Pantalla explicativa: cada estratagema que alguien usa se enseña antes de seguir
  // … y cada puntuación (agrupadas por momento), con el cómo y el porqué
  const [stratShow, setStratShow] = useState<Shown | null>(null);
  const stratQueue = useRef<Shown[]>([]);
  const stratSeen = useRef<{ s: unknown; n: number; sc: number }>({ s: null, n: 0, sc: 0 });
  const inRoom = roomStep && !holdBoard && !stratShow;
  // Marcas de misión (verde nuclear): se recalculan en cada paso
  const markList = useMemo(() => (sessionRef.current?.g?.ms ? Mi.missionMarks(sessionRef.current.g) : []), [step]); // eslint-disable-line react-hooks/exhaustive-deps
  const marks = useMemo(() => markList.map((m) => ({ kind: m.kind, id: m.id, tag: m.tag })), [markList]);
  const stepCounter = useRef(0);
  const stepKey = useMemo(() => ({ n: ++stepCounter.current }), [step]); // remonta la Sala en cada paso
  const impact = useCallback(() => {
    const st = sessionRef.current?.step;
    if (!st?.boom) return;
    sfx.boom();
    setShake((n) => n + 1);
    setFlash((n) => n + 1);
    if (sessionRef.current?.g.units[st.boom]?.side === 'P') setTimeout(() => sfx.scream(), 350);
  }, []);

  // Archivo Táctico: lo carga, le enseña la partida en curso y, en el menú, le pasa las grabaciones que aún no conoce
  const screenRef = useRef(screen);
  screenRef.current = screen;
  useEffect(() => {
    setLiveSession(() => sessionRef.current);
    sfx.preload('bolter', 'combi_bolter', 'pistola', 'espada_sierra', 'puno', 'arma_maldita', 'rebote', 'explosion', 'grito_muerte', 'grito_carga');
    void loadArchive();
    void loadTemple();
    return onTemple(() => { if (screenRef.current === 'setup') bump(); });
  }, []);
  useEffect(() => {
    if (screen !== 'setup') return;
    const t = setTimeout(() => {
      void loadArchive().then(() => {
        if (screenRef.current !== 'setup') return;
        const saves = [...loadReplays(), ...loadFilms().films.flatMap((f) => (f.saved ? [f.saved] : []))];
        backfill(saves, undefined, () => screenRef.current === 'setup');
      });
    }, 1500);
    return () => clearTimeout(t);
  }, [screen]);

  // En el menú suena Wind of Anarchy (si el navegador lo permite sin clic, si no, al primer clic).
  useEffect(() => {
    if (screen !== 'setup' && screen !== 'tutorial_setup') return;
    sfx.menuMusic();
    const once = () => sfx.menuMusic();
    window.addEventListener('pointerdown', once, { once: true });
    return () => window.removeEventListener('pointerdown', once);
  }, [screen]);

  // ?partida=jugar o ?tour=1 empiezan directamente (útil para probar)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const q = params.get('partida');
    if (params.get('tour') === '1') openTutorialSetup();
    else if (q === 'jugar') start();
    else if (q === 'reanudar') resume();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refresh = useCallback((persist = true) => {
    const s = sessionRef.current;
    setStep(s?.step ?? null);
    if (s && persist && !replayRef.current) setCheckpointError(!saveCurrent(s));
    bump();
  }, []);

  const advance = useCallback(
    (answer?: Answer) => {
      const s = sessionRef.current;
      if (screenRef.current !== 'play' || !s || revealing || replayRef.current) return;
      const st = s.step;
      const decision = !!st && (!!st.choice || !!st.pickPoint || !!st.pickUnit || !!st.free);
      const wasMain = !s.busy;
      s.next(answer, decision);
      if (wasMain && !s.busy) setSelected(null);
      refresh();
    },
    [revealing, refresh],
  );

  const [surrenderAsk, setSurrenderAsk] = useState(false);
  const surrender = (side: 'P' | 'E') => {
    const s = sessionRef.current;
    if (!s || replayRef.current || s.g.over) return;
    setSurrenderAsk(false);
    setRevealing(false);
    s.surrender(side);
    setSelected(null);
    refresh();
  };

  const undo = useCallback(() => {
    const s = sessionRef.current;
    if (!s || !s.canUndo() || replayRef.current) return;
    sessionRef.current = s.undo();
    quiet.current = true;
    setRevealing(false);
    setLastRoll(sessionRef.current.step?.roll ?? null);
    setSelected(null);
    refresh();
  }, [refresh]);

  const resetView = (targetScreen: 'play' | 'army_briefing' = 'play') => {
    // memoria nueva para el Cogitador (al reanudar, recuerda lo último que pasó)
    memRef.current = { said: (sessionRef.current?.g.log ?? []).slice(-10), rolls: [], told: [], later: [], ai: [] };
    examFor(String(sessionRef.current?.seed ?? Math.random())); // el examen es de esta partida
    voxRef.current = [];
    setFilmEnd(null);
    setReport(null);
    setLastRoll(null);
    setRadio(null);
    setSelected(null);
    setStratOpen(false);
    setTourOpen(false);
    setAutoRaw(targetScreen === 'play' && autoPref() && !sessionRef.current?.g.cfg.film);
    setScreen(targetScreen);
    if (targetScreen === 'play') sfx.startMusic();
  };

  const start = (over: Partial<BattleConfig> = {}, targetScreen: 'play' | 'army_briefing' = 'play') => {
    const cfg = { ...urlConfig(config), ...over };
    // Templo de la Herejía: las bendiciones pactadas y las maldiciones pendientes caen sobre tu batalla (no en la película)
    if (!cfg.film && targetScreen === 'play') {
      const boons = [...new Set([...(cfg.boons ?? []), ...consumeBoons()])]; // las de la Cruzada (estructuras) y las del Templo
      if (boons.length) cfg.boons = boons;
    }
    // la veteranía (mejoras del árbol, secuelas y armas de la Cruzada) solo cuenta en la Cruzada: en las escaramuzas, perfiles de serie
    if (cfg.crusade) {
      const vets = mergeVets(cfg.vets, vetsForBattle());
      if (vets) cfg.vets = vets;
    } else delete cfg.vets;
    // las listas del creador de ejércitos son para la partida libre: la Cruzada juega tu ejército real y la película, el de siempre
    if (cfg.crusade || cfg.film) {
      delete cfg.listaP;
      delete cfg.listaE;
      if (cfg.film && over.listaP) cfg.listaP = over.listaP; // las que acaban de formar Circe y el Cogitador
      if (cfg.film && over.listaE) cfg.listaE = over.listaE;
    }
    // tamaño de la batalla: a 2000 y 3000 cada bando juega una lista de ese tamaño (la base, si no has elegido otra)
    const fmt: Formato = cfg.crusade ? 1000 : (cfg.formato ?? 1000);
    if (fmt > 1000 && !cfg.crusade) {
      cfg.scenario = SM_SCENARIO;
      if (cfg.listaP?.format !== fmt) cfg.listaP = listaBase('circe', fmt);
      if (cfg.listaE?.format !== fmt) cfg.listaE = listaBase('cogitador', fmt);
    }
    // las listas base, siempre al día con el código
    if (cfg.listaP?.id.startsWith('base_')) cfg.listaP = listaBase('circe', cfg.listaP.format);
    if (cfg.listaE?.id.startsWith('base_')) cfg.listaE = listaBase('cogitador', cfg.listaE.format);
    if (cfg.listaP && validarLista(cfg.listaP).length) delete cfg.listaP;
    if (cfg.listaE && validarLista(cfg.listaE).length) delete cfg.listaE;
    setVerdict(null);
    setVetNotes([]);
    setCrusadeNotes([]);
    const sc = SCENARIOS[cfg.scenario];
    const dif = cfg.brain === 'deepseek' ? STYLES[cfg.aiStyle ?? 'beligerante'].difficulty : difficulty; // el estilo del Cogitador marca la dificultad
    const s = new Session(Math.floor(Math.random() * 2 ** 31), (cfg.crusade && briefing(cfg.map)) || nextMission(chronicle, sc.faction, commanderFor(sc.faction).name), dif, cfg);
    sessionRef.current = s;
    setReplay(null);
    replayRef.current = null;
    resetView(targetScreen);
    // ?pasos=N: avance rápido para pruebas (elige siempre la primera opción)
    const n = targetScreen === 'play' ? Number(new URLSearchParams(window.location.search).get('pasos')) || 0 : 0;
    for (let i = 0; i < n && !s.done; i++) {
      const st = s.step!;
      s.next(st.choice ? st.choice[0].id : st.pickUnit ? st.pickUnit.candidates[0] : st.pickPoint ? null : undefined, true);
    }
    if (s.step?.roll) setLastRoll(s.step.roll);
    const sel = new URLSearchParams(window.location.search).get('sel');
    if (sel) setSelected(sel);
    setAutoRaw(targetScreen === 'army_briefing' ? false : cfg.film ? true : autoPref()); // la película avanza sola; en tutorial de despliegue, sin saltar pasos
    refresh(targetScreen === 'play');
  };

  const openTutorialSetup = () => {
    setScreen('tutorial_setup');
  };

  const startTutorialBriefing = (profile: ArmyTutorialProfile) => {
    setTutorialProfile(profile);
    clearTourLessonCache();
    // No se salta la fase de despliegue: se prepara la partida con despliegue alterno real y primero se inspecciona el ejército
    start(
      {
        deploy: true,
        altDeploy: true,
        scouts: true,
        film: false,
        brain: 'classic',
        formato: 1000,
        listaP: undefined,
      },
      'army_briefing',
    );
  };

  const enterDeploymentFromBriefing = () => {
    const preview = sessionRef.current;
    if (!preview) return;
    if (loadCurrent() && !window.confirm(L('¿Reemplazar la escaramuza guardada por el tutorial?', 'Replace the saved skirmish with the tutorial?'))) return;
    const boons = [...new Set([...(preview.cfg.boons ?? []), ...consumeBoons()])];
    if (boons.length) sessionRef.current = new Session(preview.seed, preview.mission, preview.difficulty, { ...preview.cfg, boons });
    setAutoRaw(false);
    setScreen('play');
    sfx.startMusic();
    setTourOpen(true);
    refresh();
  };

  const syncFromTour = useCallback(
    (patch: { selectUnit?: string | null; layers?: LayerKey[]; openStratagems?: boolean }) => {
      if (patch.selectUnit !== undefined) setSelected(patch.selectUnit);
      if (patch.layers !== undefined) {
        const next = new Set(patch.layers);
        localStorage.setItem('aw-capas', [...next].join(','));
        setLayers(next);
      }
      if (patch.openStratagems !== undefined) setStratOpen(patch.openStratagems);
    },
    [],
  );
  /** Modo película: Circe (Caos) contra el Cogitador (Imperio), las dos con DeepSeek. */
  const [forming, setForming] = useState<false | 'film' | 'rival'>(false);
  const startFilm = async () => {
    const fmt = (Number(localStorage.getItem(FILM_FORMAT_KEY)) || 1000) as Formato;
    const film = { film: true, brain: 'deepseek' as const, aiStyle: 'beligerante' as const, deploy: false, formato: fmt, ...(fmt > 1000 ? { scenario: SM_SCENARIO } : {}) };
    if (localStorage.getItem(FILM_LISTS_KEY) === 'no') return start(fmt > 1000 ? { ...film, listaP: listaBase('circe', fmt), listaE: listaBase('cogitador', fmt) } : film);
    setForming('film');
    try {
      const sm = fmt > 1000 || SCENARIOS[config.scenario]?.faction === 'Space Marines';
      start({ ...film, ...(await formarEjercitos(urlConfig(config).map, sm, fmt)) });
    } finally {
      setForming(false);
    }
  };

  const resume = (checkpoint = loadCurrent()): boolean => {
    if (!checkpoint) return false;
    try {
      sessionRef.current = Session.replay(checkpoint);
    } catch (error) {
      console.warn('[battle] checkpoint replay:', error);
      window.alert(L('No se pudo reanudar la batalla. Se conservó su guardado.', 'Could not resume the battle. Its checkpoint was kept.'));
      return false;
    }
    const s = sessionRef.current;
    setVerdict(null);
    setVetNotes([]);
    setCrusadeNotes([]);
    setReplay(null);
    replayRef.current = null;
    resetView();
    quiet.current = true;
    setLastRoll(s.step?.roll ?? null);
    refresh();
    return true;
  };
  const launchCrusade = (cfg: Partial<BattleConfig>) => {
    const current = pendingCfg();
    if (!current || current.crusade !== cfg.crusade || current.crusadeSlot !== cfg.crusadeSlot) return;
    const checkpoint = loadCurrent(current);
    if (checkpoint) {
      if (!resume({ ...checkpoint, cfg: { ...checkpoint.cfg, crusadeSlot: current.crusadeSlot } })) return;
    } else start(current);
    setCruzada(false);
  };
  const resumeHome = async () => {
    if (loadCurrent()) { resume(); return; }
    await loadTemple(true);
    const cfg = pendingCfg();
    if (cfg && loadCurrent(cfg)) launchCrusade(cfg);
  };

  const watch = (sv: SavedGame) => {
    sessionRef.current = new Session(sv.seed, sv.mission, sv.difficulty, sv.cfg);
    const r = { saved: sv, idx: 0, playing: true };
    setReplay(r);
    replayRef.current = r;
    resetView();
    refresh();
  };

  /** Repetición: aplica la siguiente decisión guardada. */
  const replayForward = useCallback(() => {
    const s = sessionRef.current;
    const r = replayRef.current;
    if (!s || !r || r.idx >= r.saved.log.length) return;
    const inp = r.saved.log[r.idx];
    if (inp.k === 'next') s.next(inp.a, inp.cp);
    else if (inp.k === 'arm') s.arm(inp.on, inp.key);
    else if (inp.k === 'surrender') s.surrender(inp.side);
    else {
      s.startAction(inp.unit, inp.action);
      setSelected(squadOf(s.g, inp.unit));
    }
    if (inp.k === 'next' && !s.busy && !s.step?.free) setSelected(null);
    const nr = { ...r, idx: r.idx + 1, playing: r.playing && r.idx + 1 < r.saved.log.length };
    replayRef.current = nr;
    setReplay(nr);
    refresh();
  }, [refresh]);

  const replayBack = () => {
    const r = replayRef.current;
    if (!r || r.idx === 0) return;
    // retrocede hasta la decisión anterior
    let i = r.idx - 1;
    while (i > 0 && r.saved.log[i].k === 'next' && !(r.saved.log[i] as { cp: boolean }).cp) i--;
    const s = Session.replay(r.saved, r.saved.log.slice(0, i));
    sessionRef.current = s;
    const nr = { ...r, idx: i, playing: false };
    replayRef.current = nr;
    setReplay(nr);
    quiet.current = true;
    setRevealing(false);
    setLastRoll(s.step?.roll ?? null);
    refresh();
  };

  // Repetición automática
  useEffect(() => {
    if (!replay?.playing || revealing || roomBusy || holdBoard || stratShow) return;
    const isFilm = !!sessionRef.current?.g.cfg.film;
    const t0 = Date.now();
    const wait = step?.roll ? 3800 : step?.free ? 800 : 2000;
    const id = setInterval(() => {
      if (Date.now() - t0 < wait || (isFilm && paceRef.current.busy)) return; // en la película espera a que acaben de hablar
      clearInterval(id);
      replayForward();
    }, 250);
    return () => clearInterval(id);
  }, [replay, revealing, roomBusy, holdBoard, stratShow, step, replayForward]);

  // El Cogitador al mando del rival: cuando la partida le pregunta, piensa con DeepSeek y responde.
  // Su respuesta entra en el registro como una decisión más (las repeticiones no vuelven a preguntar).
  const asked = useRef<Step | null>(null);
  useEffect(() => {
    const s = sessionRef.current;
    if (screen !== 'play' || !step?.aiAsk || replay || !s || asked.current === step) return;
    asked.current = step;
    const answer = (a: string) => {
      if (screenRef.current !== 'play' || sessionRef.current !== s || s.step !== step) return;
      s.next(a, false);
      refresh();
    };
    (step.aiAsk.phase === 'DESPLIEGUE'
      ? (step.aiAsk.units[0]?.id === '__reservas' ? pickReserves : pickDeploy)(
          s.g,
          step.aiAsk,
          s.g.cfg.film ? filmPersona(step.aiAsk.side === 'P' ? 'P' : 'E') : getPersona(),
          s.g.cfg.film ? null : (s.g.cfg.aiStyle ?? 'beligerante'),
        )
      : step.aiAsk.phase === 'DESTACAMENTO'
        ? pickDetachments(s.g, step.aiAsk, s.g.cfg.film ? getCogitadorFilmPersona() : getPersona(), s.g.cfg.film ? null : (s.g.cfg.aiStyle ?? 'beligerante'))
        : s.g.cfg.film || step.aiAsk.side === 'P' // película, o 2 contra 2: Circe decide por su legión
          ? decideFilm(s.g, step.aiAsk, memRef.current, voxRef.current)
          : decide(s.g, step.aiAsk, memRef.current, s.g.cfg.aiStyle ?? 'beligerante')
    )
      .then(answer)
      .catch((e: unknown) => {
        console.warn('La IA no contestó; decide el motor clásico.', e); // sin conexión o respuesta rota
        answer('');
      });
  }, [screen, step, replay, refresh]);

  /** Memoria del Cogitador: lo narrado y cada tirada frente a lo esperado. No toca la partida. */
  const rememberStep = (st: Step) => {
    const m = memRef.current;
    const gg = sessionRef.current?.g;
    if (!gg) return;
    const say = (st.say ?? '').split('\n')[0].trim();
    if (say && m.said[m.said.length - 1] !== say) m.said.push(`[R${gg.round} ${gg.turn === 'P' ? L('tú', 'you') : L('rival', 'enemy')}] ${say.slice(0, 220)}`);
    if (st.radio) m.said.push(`[${L('radio del rival', 'enemy vox')}] ${st.radio.slice(0, 160)}`);
    const c = st.roll?.result.ctx;
    const r = st.roll?.result;
    if (c && r) {
      if (c.kind === 'attack') {
        const o = attackOdds(c.weapons, c.target, c.mods);
        m.rolls.push(
          L(
            `R${gg.round}: ${unitName(c.attacker)} ${c.type === 'RANGED' ? 'disparó a' : 'golpeó a'} ${unitName(c.defender)}: ${r.damage} daño y ${r.modelsKilled} bajas (esperado ${o.damage.toFixed(1)} daño, ${o.kills.toFixed(1)} bajas)`,
            `R${gg.round}: ${unitName(c.attacker)} ${c.type === 'RANGED' ? 'shot' : 'fought'} ${unitName(c.defender)}: ${r.damage} damage and ${r.modelsKilled} kills (expected ${o.damage.toFixed(1)} dmg, ${o.kills.toFixed(1)} kills)`,
          ),
        );
      } else if (c.kind === 'charge') {
        m.rolls.push(
          L(
            `R${gg.round}: ${unitName(c.attacker)} cargó a ${unitName(c.defender)}: necesitaba ${c.needed}", sacó ${r.total}" (${Math.round(c.p * 100)}% de probabilidad) → ${r.success ? 'LLEGA' : 'FALLA'}`,
            `R${gg.round}: ${unitName(c.attacker)} charged ${unitName(c.defender)}: needed ${c.needed}", rolled ${r.total}" (${Math.round(c.p * 100)}% odds) → ${r.success ? 'MADE IT' : 'FAILED'}`,
          ),
        );
      } else m.rolls.push(`R${gg.round}: ${c.label}${c.unit ? ` (${unitName(c.unit)})` : ''}: ${r.headline}`);
    }
    if (m.said.length > 40) m.said.splice(0, m.said.length - 40);
    if (m.rolls.length > 30) m.rolls.splice(0, m.rolls.length - 30);
  };

  // Estratagemas nuevas desde el último paso: a la cola de la pantalla explicativa (al deshacer, no se repiten).
  useEffect(() => {
    const s = sessionRef.current;
    const log = s?.g.stratLog ?? [];
    const sc = s?.g.ms?.scored ?? [];
    if (stratSeen.current.s !== s) {
      // partida nueva o cargada: solo cuenta lo que pase a partir de ahora (una repetición empieza de cero)
      stratSeen.current = { s, n: replay ? 0 : log.length, sc: replay ? 0 : sc.length };
      stratQueue.current = [];
      setStratShow(null);
    }
    if (quiet.current || log.length < stratSeen.current.n || sc.length < stratSeen.current.sc) {
      stratSeen.current.n = log.length;
      stratSeen.current.sc = sc.length;
      return;
    }
    stratQueue.current.push(...log.slice(stratSeen.current.n).map((e): Shown => ({ kind: 'strat', e })));
    // puntos: una pantalla por bando y momento
    const fresh = sc.slice(stratSeen.current.sc);
    for (const sd of ['P', 'E'] as const) {
      const mine = fresh.filter((x) => x.side === sd);
      for (const at of [...new Set(mine.map((x) => x.at ?? ''))]) stratQueue.current.push({ kind: 'score', list: mine.filter((x) => (x.at ?? '') === at) });
    }
    stratSeen.current.n = log.length;
    stratSeen.current.sc = sc.length;
    setStratShow((cur) => cur ?? stratQueue.current.shift() ?? null);
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps
  const closeStrat = useCallback(() => setStratShow(stratQueue.current.shift() ?? null), []);

  // Secuelas: al dejar una tirada de la Sala, la Sala se desvanece y el tablero enseña lo ocurrido.
  const lastRoomStep = useRef<Step | null>(null);
  const fxTimers = useRef<number[]>([]);
  useEffect(() => {
    const prev = lastRoomStep.current;
    lastRoomStep.current = isRoomStep(step) ? (step ?? null) : null;
    if (!prev || prev === step) return;
    fxTimers.current.forEach((t) => clearTimeout(t));
    fxTimers.current = [];
    if (quiet.current) {
      // deshacer o saltos: sin animaciones
      setFx([]);
      setHoldBoard(false);
      setExiting(null);
      return;
    }
    const n = Date.now();
    setExiting({ step: prev, n });
    fxTimers.current.push(window.setTimeout(() => setExiting((e) => (e?.n === n ? null : e)), 460));
    // la misma tirada se repite (Command Re-roll): aún no hay secuelas que enseñar
    const a = prev.roll?.result.ctx;
    const b = step?.roll?.result.ctx;
    const again = a?.kind === 'charge' && b?.kind === 'charge' && b.attacker === a.attacker && b.defender === a.defender;
    const f = again ? [] : aftermathFx(prev, speed);
    // antes de las secuelas, las balas: salen del atacante y llegan al blanco (con el sonido de cada arma)
    const r0 = prev.roll?.result;
    const vol = !again && r0 ? volleyOf(r0) : null;
    const c0 = r0?.ctx;
    if (c0?.kind === 'charge' && r0?.success && !again) chargeCry(sessionRef.current?.g.units[c0.attacker]?.side === 'P' ? 'Chaos' : battle().scenario.faction);
    if (!f.length && !vol) {
      setFx([]);
      setHoldBoard(false);
      return;
    }
    setHoldBoard(true);
    let lead = 0;
    if (vol && c0?.kind === 'attack') {
      lead = speed === 'saltar' ? 0 : vol.ms;
      if (lead) {
        const shot: BoardFx = { key: n, unit: c0.defender, from: c0.attacker, kind: 'shot', guns: vol.guns, melee: vol.melee, ms: lead };
        setFx([shot]);
      }
      playVolley(vol, (r0?.damage ?? 0) > 0);
    }
    const show = () => setFx(f);
    if (lead) fxTimers.current.push(window.setTimeout(show, lead));
    else show();
    const ms = lead + (f.length ? Math.max(...f.map((x) => x.ms)) : 0);
    fxTimers.current.push(window.setTimeout(() => setHoldBoard(false), ms));
    fxTimers.current.push(window.setTimeout(() => setFx((cur) => (cur === f || cur.some((x) => x.kind === 'shot') ? [] : cur)), ms + 300));
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => fxTimers.current.forEach((t) => clearTimeout(t)), []);

  // Efectos de cada paso: dados, momentos cinematográficos, explosiones, radio, música.
  useEffect(() => {
    if (screen !== 'play' || !step) return;
    rememberStep(step);
    if (quiet.current) {
      quiet.current = false;
      return;
    }
    if (step.intensity !== undefined) sfx.setIntensity(step.intensity);
    if (step.radio) {
      sfx.radio();
      setRadio(step.radio);
      // voz del comandante rival (en la película habla el canal de vox)
      // sin voz para el comandante rival: en partida libre solo habla el Cogitador
    }
    if (step.sound === 'pact') sfx.chant();
    if (step.sound === 'victory') sfx.victory();
    if (step.sound === 'defeat') sfx.defeat();
    const explode = () => {
      if (!step.boom) return;
      sfx.boom();
      setShake((n) => n + 1);
      setFlash((n) => n + 1);
      if (sessionRef.current?.g.units[step.boom]?.side === 'P') setTimeout(() => sfx.scream(), 350);
    };
    if (step.roll && !step.pickPoint && !step.pickUnit && !step.free) {
      setLastRoll(step.roll); // la Sala se encarga de dados, redoble y explosión
      if (step.sound === 'scream' && !step.boom) sfx.scream();
      return;
    }
    if (step.roll) {
      setLastRoll(step.roll);
      if (step.roll.cinematic) {
        setRevealing(true);
        sfx.duck(REVEAL_MS + 400);
        sfx.drumroll(REVEAL_MS / 1000);
        const t = setTimeout(() => {
          setRevealing(false);
          sfx.dice();
          explode();
        }, REVEAL_MS);
        return () => clearTimeout(t);
      }
      sfx.dice();
    }
    if (step.sound === 'scream' && !step.boom) sfx.scream();
    explode();
  }, [screen, step]);

  // Fin de la batalla: a la crónica.
  useEffect(() => {
    if (screen !== 'play' || !g?.over || report || running || replay || !session) return;
    const owner = temple().crusade;
    const settle = (mvp?: string) => {
      if (!g.cfg.crusade) {
        clearCurrent();
        return true;
      }
      const result = resolveBattle(g, mvp);
      if (!result) {
        setCrusadeNotes([L('Este resultado ya no corresponde a una batalla pendiente. No cambia la Cruzada.', 'This result no longer matches a pending battle. It does not change the Crusade.')]);
        return false;
      }
      setVetNotes(result.veterans);
      setCrusadeNotes(result.notes);
      void flushTemple().then((ok) => { if (ok) clearCurrent(g.cfg); });
      return true;
    };
    if (g.cfg.film) {
      // la película no cuenta para tu crónica: va al registro de batallas de Circe y el Cogitador
      if (filmEnd) return;
      setFilmEnd('pending');
      const sc = battle().scenario;
      const sv = session.save();
      storeReplay(session, `🎬 Circe ${g.vp.P}-${g.vp.E} ${L('Cogitador', 'Cogitator')} · ${sc.faction} · ${g.cfg.map}`);
      const accepted = settle();
      setSaved(null);
      setReplays(loadReplays());
      void learnFilm(g, memRef.current, voxRef.current, sv).then((r) => {
        setFilmEnd(r);
        setFilms(loadFilms());
      });
      // al Archivo: cada una estudia a la otra
      void loadArchive().then(() => {
        const sum = ingest(sv);
        if (!sum) return;
        if (accepted) void loadTemple().then(() => { if (!g.cfg.crusade || temple().crusade === owner) judge(sum); });
        void learnAbout('cogitador', 'circe', sum, getCircePersona()).catch(() => {});
        void learnAbout('circe', 'cogitador', sum, getCogitadorFilmPersona()).catch(() => {});
      });
      return;
    }
    const ch = loadChronicle();
    const sc = battle().scenario;
    const rec = recordBattle(ch, g, sc.faction, battle().commander.name);
    const accepted = settle(rec.mvp);
    if (g.cfg.brain === 'deepseek') void learn(g, memRef.current, g.cfg.aiStyle ?? 'beligerante'); // el Cogitador aprende de esta partida
    // al Archivo Táctico: la comisaria estudia al cadete (dirija o no al rival)
    const sv = session.save();
    void loadArchive().then(() => {
      const sum = ingest(sv);
      if (!sum) return;
      if (accepted) void loadTemple().then(() => { if (!g.cfg.crusade || temple().crusade === owner) setVerdict(judge(sum)); });
      void learnAbout('cadete', 'cogitador', sum, getPersona()).catch(() => {});
    });
    setChronicle(ch);
    setReport(rec);
    storeReplay(session, `${rec.result.toUpperCase()} ${g.vp.P}-${g.vp.E} ${L('contra', 'vs')} ${sc.faction} · ${g.cfg.map}`);
    setSaved(null);
    setReplays(loadReplays());
  });

  const interactive = !!step && (!!step.choice || !!step.pickPoint || !!step.pickUnit || !!step.free || !!step.aiAsk);

  // Los pasos sin decisiones avanzan solos (en la partida, siempre: sin narración que leer, solo se para en lo que decides tú;
  // en la película, mientras no esté en pausa).
  useEffect(() => {
    const film = !!sessionRef.current?.g.cfg.film;
    if (screen !== 'play' || (film && !auto) || !step || interactive || revealing || roomBusy || holdBoard || stratShow || !running) return;
    if (!film) {
      // las tiradas ya se leyeron en la Sala de Resolución; los momentos clave, un instante más
      const important = /^(Hemos perdido|We lost|¡Tirada decisiva!|Decisive roll!|VICTORIA|VICTORY|DERROTA|DEFEAT|EMPATE|DRAW)/.test(step.title ?? step.say ?? '');
      const wait = important ? 2500 : step.roll ? 250 : 450;
      // y no avanza mientras el Cogitador habla: la partida no se le adelanta
      const t0 = Date.now();
      const id = setInterval(() => {
        if (Date.now() - t0 < wait || speaking()) return;
        clearInterval(id);
        advance();
      }, 200);
      return () => clearInterval(id);
    }
    // Película: avanza sola todo el rato; no se adelanta mientras hablan ni mientras se analiza la fase
    const gg = sessionRef.current!.g;
    const key = `${gg.round}|${gg.turn}|${gg.phase}|${gg.over ? 1 : 0}`;
    const rolls = memRef.current.rolls.length;
    const phaseEnd = key !== phaseMark.current.key;
    const presenta = /^(El ejército de|El ejército del|Circe's army|The Cogitator's army)/.test(step.title ?? ''); // creador de ejércitos: se lee con calma
    const analyse = presenta || (phaseEnd && (rolls > phaseMark.current.rolls || phaseMark.current.key.includes('|DESPLIEGUE|')));
    if (phaseEnd) phaseMark.current = { key, rolls };
    const t0 = Date.now();
    // la presentación de los ejércitos, el tiempo justo para leerla; el análisis de fase, a que arranque
    const wait = presenta ? Math.min(14000, 4000 + (step.say ?? '').length * 18) : analyse ? 1200 : step.roll ? 1300 : 350;
    const id = setInterval(() => {
      if (Date.now() - t0 < wait || paceRef.current.busy || speaking()) return;
      clearInterval(id);
      advance();
    }, 200);
    return () => clearInterval(id);
  }, [screen, auto, step, interactive, revealing, roomBusy, holdBoard, stratShow, advance]);

  useEffect(() => {
    if (screen !== 'play') return;
    const onKey = (e: KeyboardEvent) => {
      if (tourOpen || isTyping(e) || isActivatingControl(e)) return; // el Tour del Cogitador gestiona su propio teclado; y en un chat, se escribe
      if (inRoom && !((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z')) return; // la Sala tiene su teclado
      if (replayRef.current) {
        if (e.key === 'ArrowRight' || e.key === ' ') {
          e.preventDefault();
          replayForward();
        }
        return;
      }
      if ((e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') && step && !step.choice && !step.pickPoint && !step.pickUnit && !step.free && !step.aiAsk) {
        e.preventDefault();
        advance();
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        undo();
        return;
      }
      if (e.key === 'Escape') {
        if (step?.pickPoint || step?.pickUnit) advance(null);
        else setSelected(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, step, inRoom, tourOpen, advance, undo, replayForward]);

  // ───────── datos para el tablero ─────────
  const placements: Record<string, Placement> = {};
  if (g) for (const u of Object.values(g.units)) placements[u.id] = { x: u.x, y: u.y, hidden: u.alive <= 0, reserve: u.reserve };
  const forms: Record<string, { x: number; y: number }[]> = {};
  if (g && g.cfg.freeForm) for (const u of Object.values(g.units)) if (u.form) forms[u.id] = u.form;

  const alive = g ? Object.fromEntries(Object.values(g.units).map((u) => [u.id, u.alive])) : {};

  const b = g ? battle() : null;
  const UNIT_INFO = b?.infos ?? FRIENDLY_INFO;
  const wounds: Record<string, string> = {};
  const hp: Record<string, [number, number]> = {}; // contador de heridas: solo si ha perdido alguna
  if (g) {
    for (const u of Object.values(g.units)) {
      if (u.alive <= 0) continue;
      const left = woundsLeft(g, u.id);
      const full = maxWounds(u);
      if (left < full) hp[u.id] = [left, full];
      if (hasLeader(u)) {
        const full = statsOf(u, 'leader').woundsPerModel;
        if (bodyguards(u) <= 0) wounds[u.id] = L(`(solo ${leaderName(u.id)} ♥${u.leaderWounds})`, `(${leaderName(u.id)} alone ♥${u.leaderWounds})`);
        else if ((u.leaderWounds ?? full) < full) wounds[u.id] = `${leaderName(u.id)} ♥${u.leaderWounds}`;
      }
    }
  }

  const rings: Ring[] = [...(step?.rings ?? [])];
  if (g && step?.pickPoint) {
    const head = g.units[squadOf(g, step.pickPoint.unit)];
    if (!['deep', 'deploy', 'edge'].includes(step.pickPoint.mode)) rings.push({ at: { x: head.x, y: head.y }, r: step.pickPoint.max, color: 'green', label: `${step.pickPoint.max}"`, dashed: true });
  }
  if (g && step?.free && selected && g.phase === 'CARGA' && g.units[selected]?.side === 'P') {
    rings.push({ at: squadOf(g, selected), r: 12, color: 'red', label: '12"', dashed: true });
  }

  const posOf = (ref: string | Pos | undefined): Pos => {
    if (!ref || !g) return { x: 30, y: 41 }; // sin nada que señalar, se aparta abajo
    if (typeof ref !== 'string') return ref;
    const o = g.objs.find((x) => x.id === ref);
    if (o) return o;
    const u = g.units[ref];
    if (!u || u.reserve) return { x: 5, y: 4 };
    return { x: u.x, y: u.y };
  };
  const guideRef = step?.guide ?? step?.focus?.[0] ?? selected ?? undefined;
  const guidePos = posOf(guideRef);
  const guideUnit = typeof guideRef === 'string' ? UNIT_INFO[guideRef] : undefined;
  const guideRadius = guideUnit && g && !g.units[guideUnit.id]?.reserve ? unitRadius(guideUnit) : 0;
  let guideSide: 'left' | 'right' = guidePos.x > 30 ? 'left' : 'right';
  if (guideSide === 'left' && guidePos.x - guideRadius - 4 < 4) guideSide = 'right';

  const onUnitClick = (id: string) => {
    if (!g || revealing || replay) return;
    if (step?.pickUnit) {
      const target = step.pickUnit.candidates.includes(id) ? id : step.pickUnit.candidates.find((c) => squadOf(g, id) === c);
      if (target) advance(target);
      return;
    }
    if (step?.pickPoint) return;
    // elecciones de unidades con botones (p. ej. los Alfa de Marked for Death): también vale clicar la unidad
    const pick = step?.choice?.find((c) => c.id === id || c.id === squadOf(g, id) || c.id === `put:${squadOf(g, id)}`);
    if (pick) {
      advance(pick.id);
      return;
    }
    setSelected(squadOf(g, id));
  };

  const onBoardClick = (p: Pos) => {
    if (replay) return;
    if (step?.pickPoint && !revealing) advance(p);
    else if (!step?.pickUnit) setSelected(null);
  };

  const startAction = (actionId: string) => {
    const s = sessionRef.current;
    if (!s || !selected || s.busy || revealing) return;
    s.startAction(selected, actionId);
    refresh();
  };

  const actions = g && step?.free && selected && !busy && !replay ? actionsFor(g, selected) : [];
  const sayText = step?.say ?? ''; // los consejos de la unidad seleccionada los da el Cogitador en sus bocadillos
  const phaseBanner = step?.title && (step.free || /^(Ronda|Round)/.test(step.title)) ? step.title : undefined;

  if (screen === 'tutorial_setup') {
    return (
      <TutorialSetup
        config={config}
        setConfig={setConfig}
        difficulty={difficulty}
        setDifficulty={setDifficulty}
        onBack={() => setScreen('setup')}
        onContinue={startTutorialBriefing}
      />
    );
  }

  if (screen === 'army_briefing' && g) {
    return (
      <TutorialArmyBriefing
        g={g}
        profile={tutorialProfile}
        onBack={() => { sessionRef.current = null; setScreen('tutorial_setup'); }}
        onDeploy={enterDeploymentFromBriefing}
      />
    );
  }

  if (screen === 'setup') {
    const cfg = pendingCfg();
    const campaignCheckpoint = cfg && loadCurrent(cfg);
    return (
      <>
        {cruzada && (
          <Suspense fallback={<div className="fixed inset-0 z-50 flex items-center justify-center bg-black text-slate-400">{L('Cargando la Cruzada…', 'Loading the Crusade…')}</div>}>
            <Cruzada
              onClose={() => setCruzada(false)}
              onLaunch={launchCrusade}
            />
          </Suspense>
        )}
        {home ? (
          <Inicio onSkirmish={() => setHome(false)} onCrusade={() => setCruzada(true)} onTutorial={openTutorialSetup} canResume={!!(saved || campaignCheckpoint)} onResume={() => void resumeHome()} />
        ) : (
          <Setup
            onHome={() => setHome(true)}
            onCrusade={() => setCruzada(true)}
            onTutorial={openTutorialSetup}
            chronicle={chronicle}
            difficulty={difficulty}
            setDifficulty={setDifficulty}
            config={config}
            setConfig={setConfig}
            saved={saved}
            onResume={() => { resume(); }}
            onDiscard={() => {
              clearCurrent();
              setSaved(null);
            }}
            replays={replays}
            onWatch={watch}
            onStart={async () => {
              // contra el Cogitador con DeepSeek, si se lo has pedido, forma su propio ejército
              if (config.brain === 'deepseek' && (SCENARIOS[config.scenario]?.faction === 'Space Marines' || (config.formato ?? 1000) > 1000) && localStorage.getItem(RIVAL_FORMA_KEY) === 'si') {
                setForming('rival');
                try {
                  const fmt = config.formato ?? 1000;
                  const mine = config.listaP?.format === fmt ? config.listaP : fmt > 1000 ? listaBase('circe', fmt) : undefined;
                  start({ listaE: await formarRival(urlConfig(config).map, getPersona(), mine, fmt) });
                } finally {
                  setForming(false);
                }
              } else start();
            }}
            onFilm={startFilm}
            forming={forming}
            films={films}
            onForgetFilms={() => {
              forgetFilms();
              setFilms(loadFilms());
            }}
            onExit={onExit}
            onAdvanced={onAdvanced}
            onRename={(id, name) => {
              const ch = { ...chronicle, units: { ...chronicle.units, [id]: { ...chronicle.units[id], name } } };
              saveChronicle(ch);
              setChronicle(ch);
            }}
          />
        )}
      </>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#140A0B] text-slate-100 lg:h-screen lg:overflow-hidden">
      {checkpointError && <p role="alert" className="bg-amber-950 px-3 py-1 text-sm text-amber-100">{L('No se pudo guardar el punto de reanudación. No cierres el tablero.', 'Could not save your checkpoint. Do not close the board.')}</p>}
      <header className="flex flex-wrap items-center gap-2 border-b border-white/10 bg-black/30 px-3 py-1">
        <div className="font-display text-lg font-bold uppercase tracking-wider text-red-400">
          The Anarchist Wind{' '}
          <span className="text-slate-400">
            · {replay ? L('Repetición', 'Replay') : b?.cfg.film ? L('Película', 'Film') : b?.cfg.crusade ? L('Cruzada', 'Crusade') : L('Partida libre', 'Skirmish')}
            {b ? ` ${L('contra', 'vs')} ${b.scenario.faction}` : ''}
          </span>
        </div>
        {g && (
          <div data-tour="scoreboard" className="flex flex-1 flex-wrap items-center gap-2 text-sm">
            <span className="rounded-md bg-white/5 px-2.5 py-1 font-bold">
              {L('Ronda', 'Round')} {g.round}/{ROUNDS} · {g.turn === 'P' ? (g.cfg.film ? L('Turno de Circe', "Circe's turn") : L('Tu turno', 'Your turn')) : g.cfg.film ? L('Turno del Cogitador', "Cogitator's turn") : L('Turno rival', 'Enemy turn')} · {PHASE_NAME[g.phase]}
            </span>
            <span className="rounded-md bg-red-950/60 px-2.5 py-1 font-bold text-red-200" title={`${L('Primaria', 'Primary')} ${g.ms.vpPrim.P} · ${L('Secundarias', 'Secondaries')} ${g.ms.vpSec.P}`}>
              {g.cfg.film ? 'Circe' : L('Tú', 'You')} {g.vp.P} {L('PV', 'VP')}
            </span>
            <span className="rounded-md bg-blue-950/60 px-2.5 py-1 font-bold text-blue-200" title={`${L('Primaria', 'Primary')} ${g.ms.vpPrim.E} · ${L('Secundarias', 'Secondaries')} ${g.ms.vpSec.E}`}>
              {g.cfg.film ? L('Cogitador', 'Cogitator') : L('Rival', 'Enemy')} {g.vp.E} {L('PV', 'VP')}
            </span>
            <span className="text-xs text-slate-400">
              {L('Objetivos', 'Objectives')}: {objCount(objectivesHeld(g, 'P'), g.cfg.film ? L('de Circe', "Circe's") : L('tuyo', 'yours'))} · {objCount(objectivesHeld(g, 'E'), g.cfg.film ? L('del Cogitador', "Cogitator's") : L('suyo', 'enemy'))} · {DIFFICULTY[g.difficulty].label} · {g.cfg.map}
            </span>
          </div>
        )}
        <div className="flex items-center gap-2">
          {g && (
            <button
              data-tour="cp-button"
              onClick={() => !replay && setStratOpen(true)}
              className="rounded-lg border border-amber-500/40 bg-amber-950/40 px-3 py-1 text-sm font-bold text-amber-300 hover:bg-amber-900/50"
              title={L('Puntos de Mando (rival) · clic: menú de estratagemas', 'Command Points (enemy) · click: stratagem menu')}
            >
              ⚡ {g.cp.P} {L('PM', 'CP')} <span className="text-xs font-normal text-blue-300">· {L('rival', 'enemy')} {g.cp.E}</span>
              {(g.cmdArmed || !!g.armed?.length) && (
                <span className="ml-1.5 rounded bg-emerald-500 px-1 text-[10px] text-black">
                  ✔ {(g.armed?.length ?? 0) + (g.cmdArmed ? 1 : 0)} {L('PREPARADA' + ((g.armed?.length ?? 0) + (g.cmdArmed ? 1 : 0) > 1 ? 'S' : ''), 'ARMED')}
                </span>
              )}
            </button>
          )}
          <button
            onClick={() => {
              sfx.setMusic(!music);
              setMusic(!music);
            }}
            className="rounded-lg bg-white/5 px-2.5 py-1 text-sm hover:bg-white/10"
            title={L('Música: Veterans of the Long War / Wind of Anarchy', 'Music: Veterans of the Long War / Wind of Anarchy')}
          >
            {music ? '🎵' : '🔕'}
          </button>
          <button
            onClick={() => {
              sfx.setSfx(!effects);
              setEffects(!effects);
            }}
            className="rounded-lg bg-white/5 px-2.5 py-1 text-sm hover:bg-white/10"
            title={L('Efectos de sonido', 'Sound effects')}
          >
            {effects ? '🔊' : '🔇'}
          </button>
          {running && !replay && !g?.cfg.film && (
            <button
              onClick={() => setTourOpen((v) => !v)}
              className={`whitespace-nowrap shrink-0 rounded-lg border px-3 py-1 text-xs font-bold transition ${tourOpen ? 'border-amber-400 bg-amber-500 text-black' : 'border-amber-500/50 bg-amber-950/50 text-amber-200 hover:bg-amber-900/50'}`}
              title={L('Abre el tutorial interactivo del Cogitador sobre esta partida', 'Open the interactive Cogitator spotlight tutorial over this match')}
            >
              🎓 {tourOpen ? L('Cerrar Tour', 'Close Tour') : L('Tour Cogitador', 'Cogitator Tour')}
            </button>
          )}
          <button
            onClick={() => {
              setTourOpen(false);
              setStratOpen(false);
              sfx.stopMusic();
              onExit();
            }}
            className="whitespace-nowrap shrink-0 rounded-lg border border-white/15 px-3 py-1 text-xs text-slate-300 hover:bg-white/10"
          >
            ← Tutorial
          </button>
          <button
            onClick={() => {
              setTourOpen(false);
              setStratOpen(false);
              setReplay(null);
              replayRef.current = null;
              setSaved(loadCurrent());
              setScreen('setup');
            }}
            className="whitespace-nowrap shrink-0 rounded-lg border border-white/15 px-3 py-1 text-xs text-slate-300 hover:bg-white/10"
            title={L('La partida se guarda sola: podrás continuarla', 'Match auto-saves: you can resume anytime')}
          >
            ☰ {L('Menú', 'Menu')}
          </button>
        </div>
      </header>

      {stratOpen && g && session && (
        <StratagemMenu
          g={g}
          step={step ?? null}
          busy={busy || revealing || inRoom}
          onArm={(on, key) => {
            session.arm(on, key);
            refresh();
          }}
          onAnswer={(id) => {
            setStratOpen(false);
            advance(id);
          }}
          onUse={(unit, action) => {
            if (session.busy) return;
            setStratOpen(false);
            setSelected(unit);
            session.startAction(unit, action);
            refresh();
          }}
          onClose={() => setStratOpen(false)}
        />
      )}
      {stratShow && g && (stratShow.kind === 'strat' ? <StratScreen key={`s${stratShow.e.n}`} e={stratShow.e} g={g} speed={speed} onClose={closeStrat} /> : <ScoreScreen key={`p${stratShow.list[0].n}`} list={stratShow.list} g={g} speed={speed} onClose={closeStrat} />)}
      {exiting && g && (
        <ResolutionRoom
          key={`salida-${exiting.n}`}
          g={g}
          step={exiting.step}
          nameOf={unitName}
          speed="saltar"
          onSpeed={() => {}}
          onContinue={() => {}}
          canUndo={false}
          onImpact={noop}
          onBusy={noop}
          replay={!!replay}
          leaving
        />
      )}
      {inRoom && g && step && (
        <ResolutionRoom
          key={stepKey.n}
          g={g}
          step={step}
          nameOf={unitName}
          speed={speed}
          onSpeed={setSpeed}
          onContinue={(a) => (replay ? replayForward() : advance(a))}
          onUndo={replay ? undefined : undo}
          canUndo={!!session?.canUndo()}
          onImpact={impact}
          onBusy={setRoomBusy}
          replay={!!replay}
        />
      )}
      <main className="grid flex-1 gap-2 p-2 lg:min-h-0 lg:grid-cols-[minmax(0,1fr)_340px] lg:grid-rows-[minmax(0,1fr)_auto]">
        <div className="flex min-h-0 flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <div className="font-display text-lg font-bold uppercase leading-tight tracking-wide">{step?.title ?? (g ? `${L('Ronda', 'Round')} ${g.round}` : '')}</div>
            {step?.pickPoint && <div className="rounded-md bg-emerald-500/15 px-2.5 py-1 text-xs font-bold uppercase text-emerald-300">{L('Haz clic en el tablero', 'Click on the board')}</div>}
            {step?.pickUnit && <div className="rounded-md bg-red-500/15 px-2.5 py-1 text-xs font-bold uppercase text-red-300">{L('Elige una unidad marcada', 'Select a highlighted unit')}</div>}
          </div>
          {g && !replay && (
            <div className="mx-auto mb-1 flex w-full flex-col gap-1" style={{ maxWidth: boardMax }}>
              <PhaseBar g={g} step={step} />
              <LayerBar on={layers} toggle={toggleLayer} />
            </div>
          )}
          <div ref={boardBox} className="flex min-h-0 flex-col lg:flex-1">
            <div data-tour="board-stage" className="relative mx-auto w-full overflow-hidden rounded-xl border border-white/10 shadow-2xl" style={{ maxWidth: boardMax }}>
              {g && (
                <TutorialBoard
                  boardW={MESA_W}
                  placements={placements}
                  alive={alive}
                  focus={holdBoard && fx.length ? fx.map((f) => f.unit) : step?.focus}
                  fx={fx}
                  forms={forms}
                  marks={marks}
                  rings={rings}
                  arrows={step?.arrows}
                  guidePos={guidePos}
                  guideRadius={guideRadius}
                  guideSide={guideSide}
                  mood={revealing ? 'preocupado' : (step?.mood ?? 'pensando')}
                  talking={false}
                  cogitatorHidden
                  phaseBanner={phaseBanner}
                  onUnitClick={step?.pickPoint ? undefined : onUnitClick /* eligiendo destino, el clic atraviesa las peanas (y el halo) y llega al tablero: si no, una unidad lenta y ancha no alcanza su propio círculo */}
                  pending={g.pendingDeploy}
                  onBoardClick={onBoardClick}
                  selected={selected}
                  targets={step?.pickUnit?.candidates ?? (g ? step?.choice?.map((c) => c.id).filter((id) => !!g.units[id]) : undefined)}
                  wounds={wounds}
                  hp={hp}
                  shake={shake}
                  objectiveControl={g.control}
                  units={b!.units}
                  terrain={b!.terrain}
                  objectives={g.objs}
                  map={g.cfg.map}
                  highlight={g.phase === 'DESPLIEGUE' ? 'zones' : undefined}
                  layers={<BoardLayers g={g} on={layers} focus={hovered ?? selected} />}
                  overlay={layers.has('vision') ? <SightLines g={g} from={hovered} /> : null}
                  onUnitHover={setHovered}
                />
              )}
              {marks.length > 0 && g && <MarksLegend list={markList} g={g} />}
              {flash > 0 && <div key={flash} className="pl-flash pointer-events-none absolute inset-0 bg-orange-300 mix-blend-screen" />}
              {revealing && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/40">
                  <div className="flex flex-col items-center gap-3">
                    <div className="flex gap-3">
                      {[0, 1].map((i) => (
                        <div
                          key={i}
                          className="pl-tumble flex h-14 w-14 items-center justify-center rounded-xl bg-white text-3xl font-black text-black shadow-[0_0_30px_rgba(251,191,36,0.6)]"
                          style={{ animationDelay: `${i * 90}ms` }}
                        >
                          ?
                        </div>
                      ))}
                    </div>
                    <div className="pl-breath font-display text-xl font-bold uppercase tracking-widest text-amber-300">{L('El Cogitador contiene el aliento...', 'The Cogitator holds its breath...')}</div>
                  </div>
                </div>
              )}
              {filmEnd && g?.over && !replay && (
                <FilmEnd
                  rec={filmEnd}
                  g={g}
                  onAgain={startFilm}
                  onMenu={() => setScreen('setup')}
                  onHome={() => {
                    setScreen('setup');
                    setHome(true);
                  }}
                />
              )}
              {g?.over && !replay && g.cfg.film && g.cfg.crusade && crusadeNotes.length > 0 && (
                <div className="fixed bottom-4 left-4 z-[80] max-h-[45vh] w-[420px] overflow-y-auto rounded-xl border border-red-700/60 bg-black/90 p-3 shadow-2xl">
                  <div className="mb-1 font-display text-sm font-bold uppercase tracking-wider text-red-300">{L('🌌 La Cruzada · misión dirigida por Circe', '🌌 The Crusade · mission led by Circe')}</div>
                  {[...crusadeNotes, ...vetNotes].map((n, i) => (
                    <div key={i} className="text-[12px] text-red-100/90">
                      {n}
                    </div>
                  ))}
                  <button
                    onClick={() => {
                      setScreen('setup');
                      setCruzada(true);
                    }}
                    className="mt-2 rounded-lg bg-red-700 px-4 py-2 text-sm font-bold hover:bg-red-600"
                  >
                    {L('🌌 Volver al mapa del sector', '🌌 Return to sector map')}
                  </button>
                </div>
              )}
              {report && g?.over && !replay && (
                <EndScreen
                  g={g}
                  report={report}
                  verdict={verdict}
                  vetNotes={vetNotes}
                  crusadeNotes={crusadeNotes}
                  onCrusade={() => {
                    setScreen('setup');
                    setCruzada(true);
                  }}
                  chronicle={chronicle}
                  onAgain={() => setScreen('setup')}
                  onReplay={() => replays[0] && watch(replays[0])}
                  onExit={onExit}
                />
              )}
              {replay && g?.over && replay.idx >= replay.saved.log.length && (
                <div className="absolute inset-x-0 bottom-4 z-30 mx-auto w-fit rounded-xl border border-white/15 bg-black/85 px-5 py-3 text-center">
                  <div className="font-display text-xl font-bold uppercase text-amber-300">{L('Fin de la repetición', 'End of replay')}</div>
                  <div className="mb-2 text-sm text-slate-300">{g.over.reason}</div>
                  <button onClick={() => setScreen('setup')} className="rounded-lg bg-red-600 px-4 py-2 font-bold hover:bg-red-500">
                    {L('Volver al menú', 'Back to menu')}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* sin caja de diálogo: solo los avisos de lo que no se puede hacer (✋) y la pregunta cuando te toca decidir */}
          {!g?.cfg.film && !revealing && sayText && (sayText.startsWith('✋') ? (
            <div className="mt-1 rounded-md border border-red-500/50 bg-red-950/60 px-3 py-1 text-[13px] text-red-100">{sayText}</div>
          ) : (step?.choice || step?.pickPoint || step?.pickUnit) && !inRoom ? (
            <div className="mt-1 max-h-[4.5rem] overflow-y-auto whitespace-pre-line rounded-md border border-amber-500/40 bg-amber-950/40 px-3 py-1 text-[13px] leading-snug text-amber-100">{sayText}</div>
          ) : null)}

          {/* controles */}
          {replay ? (
            <div className="flex flex-wrap items-center gap-2">
              <button onClick={replayBack} disabled={replay.idx === 0 || revealing} className="rounded-lg bg-white/10 px-4 py-1.5 font-semibold hover:bg-white/15 disabled:opacity-40">
                {L('⏮ Atrás', '⏮ Back')}
              </button>
              <button
                onClick={() => setReplay({ ...replay, playing: !replay.playing })}
                disabled={replay.idx >= replay.saved.log.length}
                className="rounded-lg bg-red-600 px-5 py-1.5 font-bold text-white hover:bg-red-500 disabled:opacity-40"
              >
                {replay.playing ? L('⏸ Pausa', '⏸ Pause') : L('▶ Reproducir', '▶ Play')}
              </button>
              <button
                onClick={replayForward}
                disabled={replay.idx >= replay.saved.log.length || revealing}
                className="rounded-lg bg-white/10 px-4 py-1.5 font-semibold hover:bg-white/15 disabled:opacity-40"
              >
                {L('⏭ Paso', '⏭ Step')}
              </button>
              <div className="h-2 min-w-[120px] flex-1 overflow-hidden rounded bg-white/10">
                <div className="h-full bg-red-500 transition-all" style={{ width: `${(replay.idx / Math.max(1, replay.saved.log.length)) * 100}%` }} />
              </div>
              <div className="text-xs text-slate-400">
                {L('Decisión', 'Decision')} {replay.idx}/{replay.saved.log.length} · → {L('paso a paso', 'step by step')}
              </div>
            </div>
          ) : (
            <div data-tour="controls-bar" className="flex flex-wrap items-center gap-2">
              {step?.choice &&
                !revealing &&
                step.choice.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => advance(c.id)}
                    title={c.hint}
                    className={`rounded-lg px-3 py-1.5 text-left font-bold transition ${
                      c.tone === 'gold'
                        ? 'bg-amber-600 text-black hover:bg-amber-500'
                        : c.tone === 'red'
                          ? 'bg-red-700 hover:bg-red-600'
                          : c.tone === 'purple'
                            ? 'bg-purple-700 hover:bg-purple-600'
                            : 'bg-white/10 hover:bg-white/15'
                    }`}
                  >
                    {c.label}
                    {c.hint && <span className="block text-[11px] font-normal opacity-80">{c.hint}</span>}
                  </button>
                ))}
              {(step?.pickPoint || step?.pickUnit) && (
                <button onClick={() => advance(null)} className="rounded-lg bg-white/10 px-4 py-1.5 font-semibold hover:bg-white/15">
                  {L('✕ Cancelar (Esc)', '✕ Cancel (Esc)')}
                </button>
              )}
              {g &&
                step?.free &&
                !busy &&
                g.phase === 'MOVIMIENTO' &&
                Object.values(g.units)
                  .filter((u) => u.side === 'P' && u.reserve && u.alive > 0 && actionsFor(g, u.id).length > 0)
                  .map((u) => (
                    <button
                      key={u.id}
                      onClick={() => {
                        const s = sessionRef.current;
                        if (!s || s.busy || revealing) return;
                        setSelected(u.id);
                        s.startAction(u.id, actionsFor(g, u.id)[0].id);
                        refresh();
                      }}
                      className="rounded-lg bg-purple-700 px-4 py-1.5 font-bold text-white hover:bg-purple-600"
                      title={L('Baja desde la Reserva a más de 9 pulgadas de cualquier enemigo', 'Deploy from Reserves more than 9 inches away from any enemy')}
                    >
                      ☄ {L('Bajar', 'Deploy')} {u.name}
                    </button>
                  ))}
              {step?.free && !busy && (
                <button onClick={() => advance()} className="rounded-lg bg-red-600 px-5 py-1.5 font-bold text-white hover:bg-red-500">
                  {L(`Terminar fase de ${g ? PHASE_NAME[g.phase] : ''}`, `End ${g ? PHASE_NAME[g.phase] : ''} phase`)} ▶
                </button>
              )}
              {step && !interactive && running && (
                <button onClick={() => advance()} disabled={revealing} className="rounded-lg bg-red-600 px-5 py-1.5 font-bold text-white hover:bg-red-500 disabled:opacity-40">
                  {L('Siguiente', 'Next')} ▶
                </button>
              )}
              {session?.canUndo() && !g?.cfg.film && (
                <button
                  onClick={undo}
                  disabled={revealing}
                  className="rounded-lg bg-white/5 px-4 py-1.5 font-semibold hover:bg-white/10 disabled:opacity-40"
                  title={L('Vuelve a tu última decisión (Ctrl+Z)', 'Return to your last decision (Ctrl+Z)')}
                >
                  ↶ {L('Deshacer', 'Undo')}
                </button>
              )}
              {running && !replay && !g?.cfg.film && (
                <button
                  data-tour="strat-button"
                  onClick={() => setStratOpen(true)}
                  className="rounded-lg border border-amber-500/40 bg-amber-950/30 px-4 py-1.5 font-semibold text-amber-200 hover:bg-amber-900/40"
                  title={L('Todas tus estratagemas: cuándo se usan y si puedes ahora', 'All your stratagems: when they apply and if available now')}
                >
                  📜 {L('Estratagemas', 'Stratagems')}{g && (g.cmdArmed || g.armed?.length) ? ` · ✔${(g.armed?.length ?? 0) + (g.cmdArmed ? 1 : 0)}` : ''}
                </button>
              )}
              {running && !replay && (
                <span className="relative">
                  <button
                    onClick={() => setSurrenderAsk((v) => !v)}
                    className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 font-semibold text-slate-300 hover:bg-white/10"
                    title={g?.cfg.film ? L('Haz que una de las dos se rinda', 'Make one of the two surrender') : L('Rendirte: la partida termina como derrota', 'Surrender: match ends as a defeat')}
                  >
                    🏳 {g?.cfg.film ? L('Rendición', 'Surrender') : L('Rendirse', 'Surrender')}
                  </button>
                  {surrenderAsk && (
                    <div className="absolute bottom-full left-0 z-40 mb-2 w-72 rounded-xl border border-white/15 bg-[#170C0E] p-3 text-sm shadow-2xl">
                      {g?.cfg.film ? (
                        <>
                          <div className="mb-2 text-slate-300">{L('¿Quién se rinde?', 'Who surrenders?')}</div>
                          <div className="flex gap-2">
                            <button onClick={() => surrender('P')} className="flex-1 rounded-lg bg-red-800 px-2 py-1.5 font-bold hover:bg-red-700">
                              {L('Circe (Caos)', 'Circe (Chaos)')}
                            </button>
                            <button onClick={() => surrender('E')} className="flex-1 rounded-lg bg-fuchsia-800 px-2 py-1.5 font-bold hover:bg-fuchsia-700">
                              {L('El Cogitador', 'The Cogitator')}
                            </button>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="mb-2 text-slate-300">
                            {L(
                              <>¿Seguro que te rindes? La partida termina ya y cuenta como <b>derrota</b> (marcador {g?.vp.P}-{g?.vp.E}).</>,
                              <>Are you sure you want to surrender? The match ends now and counts as a <b>defeat</b> (score {g?.vp.P}-{g?.vp.E}).</>,
                            )}
                          </div>
                          <div className="flex gap-2">
                            <button onClick={() => surrender('P')} className="flex-1 rounded-lg bg-red-700 px-2 py-1.5 font-bold hover:bg-red-600">
                              🏳 {L('Me rindo', 'I surrender')}
                            </button>
                            <button onClick={() => setSurrenderAsk(false)} className="flex-1 rounded-lg bg-white/10 px-2 py-1.5 font-bold hover:bg-white/15">
                              {L('Seguir luchando', 'Keep fighting')}
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </span>
              )}
              {running && g?.cfg.film && (
                <button
                  onClick={() => setAuto((a) => !a)}
                  className={`rounded-lg px-4 py-1.5 font-semibold ${auto ? 'bg-emerald-600 text-black' : 'bg-white/5 hover:bg-white/10'}`}
                  title={L('Los pasos informativos y las tiradas avanzan solos; se para en cada decisión tuya. Ratón sobre la narración = espera.', 'Informational steps and rolls advance automatically; pauses at each decision. Hover battle log to pause.')}
                >
                  {auto ? (g?.cfg.film ? L('⏸ Pausa', '⏸ Pause') : L('▶▶ Auto: sí', '▶▶ Auto: on')) : g?.cfg.film ? L('▶ Reanudar película', '▶ Resume film') : L('▶▶ Auto: no', '▶▶ Auto: off')}
                </button>
              )}
              {voiceOk && (
                <button
                  onClick={() => setVoiceEnabled(!voiceOn)}
                  className={`rounded-lg px-3 py-1.5 font-semibold ${voiceOn ? 'bg-fuchsia-700 text-white' : 'bg-white/5 hover:bg-white/10'}`}
                  title={L('Voces de los personajes (ElevenLabs, con Amazon Polly de respaldo)', 'Character voices (ElevenLabs, with Amazon Polly as backup)')}
                >
                  {voiceOn ? L('🔊 Voces', '🔊 Voices') : L('🔇 Voces', '🔇 Voices')}
                </button>
              )}
              <div className="ml-auto hidden text-[11px] text-slate-500 2xl:block">
                {g?.cfg.film
                  ? L('Película: Circe y el Cogitador juegan solos · Pausa para detenerla · se guarda sola', 'Film: Circe and the Cogitator play autonomously · Pause to stop · auto-saved')
                  : L('Clic en tus unidades para actuar · Esc cancela · espacio = siguiente · Ctrl+Z deshace · se guarda sola', 'Click your units to act · Esc cancels · Space = next · Ctrl+Z undoes · auto-saved')}
              </div>
            </div>
          )}
        </div>

        <aside className="flex min-h-0 flex-col gap-2 lg:overflow-y-auto lg:pr-1">
          {g && selected && <UnitPanel g={g} id={selected} actions={actions} onAction={startAction} />}
          {g && <MissionPanel g={g} />}
          {lastRoll && !revealing && <DiceTray key={JSON.stringify(lastRoll.result.headline) + (step?.title ?? '')} result={lastRoll.result} enemy={!!lastRoll.enemy} />}
          {!selected && !lastRoll && (
            <div className="rounded-xl border border-dashed border-white/10 p-4 text-sm text-slate-500">
              {L('Haz clic en una de tus unidades (las rojas, con tus fotos) para ver qué puede hacer en esta fase.', 'Click one of your units (red tokens with photos) to see what it can do this phase.')}
            </div>
          )}
        </aside>
        {g && (
          <div data-tour="cogitator-dock" className="lg:col-span-2">
            {g.cfg.film ? (
              <>
                <FilmPanel g={g} step={step} mem={memRef.current} vox={voxRef.current} live={!replay} pace={paceRef.current} />
              </>
            ) : (
              <CogitatorPanel g={g} selected={selected} mood={revealing ? 'preocupado' : (step?.mood ?? 'pensando')} version={version} mem={memRef.current} paused={tourOpen} />
            )}
          </div>
        )}
      </main>
      {tourOpen && g && !replay && !report && (
        <CogitatorSpotlightTour
          g={g}
          profile={tutorialProfile}
          selected={selected}
          layers={layers}
          stratOpen={stratOpen}
          suspended={inRoom || !!stratShow}
          onSync={syncFromTour}
          onClose={() => {
            setStratOpen(false);
            setTourOpen(false);
          }}
        />
      )}
    </div>
  );
}

/** «1 tuyo», «3 tuyos», «2 de Circe» / «1 yours», «2 Circe's»: agrees count with holder. */
function objCount(n: number, who: string) {
  return L(`${n} ${who.startsWith('de') ? who : n === 1 ? who : who + 's'}`, `${n} ${who}`);
}

function MissionPanel({ g }: { g: Game }) {
  const ms = g.ms;
  const prim = Mi.PRIMARIES[ms.primary];
  const card = (c: Mi.Card, mine: boolean, i: number) => {
    const d = Mi.describeCard(g, c);
    return (
      <div key={i} className={`rounded-lg border px-2.5 py-1.5 ${mine ? 'border-amber-500/40 bg-amber-950/30' : 'border-blue-500/30 bg-blue-950/30'}`}>
        <div className={`text-[13px] font-bold ${mine ? 'text-amber-200' : 'text-blue-200'}`}>{d.name}</div>
        <div className="text-[11px] leading-snug text-slate-300">{d.text}</div>
      </div>
    );
  };
  const pending = ms.actions.filter((a) => a.side === 'P');
  const ch = ms.challenger.P;
  return (
    <div data-tour="mission-panel" className="rounded-xl border border-white/10 bg-black/30 p-3">
      <div className="mb-1 flex items-baseline justify-between">
        <div className="font-display text-sm font-bold uppercase tracking-wider text-slate-200">{L('Misión', 'Mission')}</div>
        <div className="text-[11px] text-slate-400">
          {L('Primaria', 'Primary')} {ms.vpPrim.P}-{ms.vpPrim.E} · {L('Secundarias', 'Secondaries')} {ms.vpSec.P}-{ms.vpSec.E}
        </div>
      </div>
      <div className="mb-2 rounded-lg bg-white/5 px-2.5 py-1.5">
        <div className="text-[13px] font-bold text-emerald-300">{L('Primaria', 'Primary')}: {prim.name}</div>
        <div className="text-[11px] leading-snug text-slate-300">{prim.text}</div>
        {ms.primary === 'supply' && (
          <div className="mt-0.5 text-[11px] text-amber-300">
            {L('Alfa', 'Alpha')}: {ms.supply.alpha ? Mi.objLabel(g, ms.supply.alpha) : '—'} ({L('se va en la ronda 4', 'removed round 4')}) · Omega: {ms.supply.omega ? Mi.objLabel(g, ms.supply.omega) : '—'} ({L('ronda 5', 'round 5')})
          </div>
        )}
        {ms.primary === 'terraform' && Object.keys(ms.terra).length > 0 && (
          <div className="mt-0.5 text-[11px] text-amber-300">
            {L('Terraformados', 'Terraformed')}:{' '}
            {Object.entries(ms.terra)
              .map(([o, sd]) => `${Mi.objLabel(g, o)} (${sd === 'P' ? L('tuyo', 'yours') : L('rival', 'enemy')})`)
              .join(' · ')}
          </div>
        )}
      </div>
      {ms.twist && (
        <div className="mb-2 rounded-lg border border-purple-500/40 bg-purple-950/30 px-2.5 py-1.5">
          <div className="text-[13px] font-bold text-purple-200">{L('Giro', 'Twist')}: {Mi.TWISTS[ms.twist].name}</div>
          <div className="text-[11px] leading-snug text-slate-300">{Mi.TWISTS[ms.twist].text}</div>
        </div>
      )}
      <div className="mb-1 text-[11px] font-bold uppercase text-amber-300">{g.cfg.film ? L('Secundarias de Circe', "Circe's Secondaries") : L('Tus secundarias', 'Your Secondaries')} {ms.secMode === 'fixed' ? L('(fijas)', '(fixed)') : L('(tácticas)', '(tactical)')}</div>
      <div className="mb-2 flex flex-col gap-1">
        {ms.hand.P.length ? ms.hand.P.map((c, i) => card(c, true, i)) : <div className="text-[11px] text-slate-500">{g.cfg.film ? L('Circe robará al empezar su turno.', 'Circe will draw at the start of her turn.') : L('Robarás al empezar tu turno.', 'You will draw at the start of your turn.')}</div>}
        {g.cfg.secFill && ms.secMode === 'tactical' && ms.hand.P.length > 0 && ms.hand.P.length < 2 && (
          <div className="rounded border border-dashed border-white/15 px-2 py-1 text-[11px] text-slate-500">
            {L(`＋ ${2 - ms.hand.P.length} carta nueva al empezar ${g.cfg.film ? 'su' : 'tu'} próximo turno (siempre ${g.cfg.film ? 'tiene' : 'tienes'} 2)`, `+ ${2 - ms.hand.P.length} new card at the start of ${g.cfg.film ? 'her' : 'your'} next turn (always hold 2)`)}
          </div>
        )}
      </div>
      {ch && (
        <div className="mb-2 rounded-lg border border-yellow-400/50 bg-yellow-950/30 px-2.5 py-1.5">
          <div className="text-[13px] font-bold text-yellow-200">
            Challenger: {ms.chUse.P === 'strat' ? `${Mi.CHALLENGERS[ch].strat}${ms.chStratUsed.P ? L(' (usada)', ' (used)') : L(' (0 PM, ver acciones de tus unidades)', ' (0 CP, see unit actions)')}` : Mi.CHALLENGERS[ch].name}
          </div>
          <div className="text-[11px] leading-snug text-slate-300">{ms.chUse.P === 'strat' ? Mi.CHALLENGERS[ch].stratText : Mi.CHALLENGERS[ch].text}</div>
        </div>
      )}
      {pending.length > 0 && <div className="mb-2 text-[11px] text-purple-200">{L('Acciones en curso', 'Actions in progress')}: {pending.map((a) => `${g.units[a.unit]?.name} (${a.key})`).join(' · ')}</div>}
      <div className="mb-1 text-[11px] font-bold uppercase text-blue-300">{g.cfg.film ? L('Secundarias del Cogitador', "Cogitator's Secondaries") : L('Secundarias del rival', 'Enemy Secondaries')}</div>
      <div className="flex flex-col gap-1">{ms.hand.E.length ? ms.hand.E.map((c, i) => card(c, false, i)) : <div className="text-[11px] text-slate-500">—</div>}</div>
      {ms.scored.length > 0 && (
        <details className="mt-2 text-[11px] text-slate-400">
          <summary className="cursor-pointer">{L('Historial de puntos', 'Scoring history')} ({ms.scored.length})</summary>
          {ms.scored
            .slice()
            .reverse()
            .map((x, i) => (
              <div key={i} className={x.side === 'P' ? 'text-red-200' : 'text-blue-200'}>
                R{x.round} · {x.side === 'P' ? (g.cfg.film ? 'Circe' : L('Tú', 'You')) : g.cfg.film ? L('Cogitador', 'Cogitator') : L('Rival', 'Enemy')} +{x.vp} · {x.text}
              </div>
            ))}
        </details>
      )}
    </div>
  );
}

function UnitPanel({ g, id, actions, onAction }: { g: Game; id: string; actions: ReturnType<typeof actionsFor>; onAction: (a: string) => void }) {
  const u = g.units[id];
  if (!u) return null;
  const s = statsOf(u);
  const mine = u.side === 'P';
  const flags = [
    u.reserve && L('en Reserva', 'in Reserves'),
    u.moved && (u.advanced ? L('ha avanzado', 'Advanced') : L('ha movido', 'Moved')),
    u.fellBack && L('ha retrocedido', 'Fell Back'),
    u.shot && L('ha disparado', 'Shot'),
    u.charged && L('ha cargado', 'Charged'),
    u.fought && L('ha luchado', 'Fought'),
    !u.reserve && isEngaged(g, id) && L('trabada en combate', 'Engaged'),
    !u.reserve && objectiveOf(g, id) && L('sobre un objetivo', 'on an objective'),
    g.oath === id && `${L('marcada por', 'marked by')} ${battle().commander.mark}`,
    g.marked === id && L('marcada por Spirit Thief', 'marked by Spirit Thief'),
  ].filter(Boolean);
  const attached = Object.values(g.units).filter((m) => m.attachedTo === id && m.alive > 0);
  const vet = mine && g.cfg.crusade ? legion()[id] : undefined; // veteranía: solo en la Cruzada
  const vetKeys = vet ? (g.cfg.vets?.[id] ?? []) : [];
  return (
    <div data-tour="unit-panel" className={`tb-card rounded-xl border p-3 ${mine ? 'border-red-500/40 bg-red-950/30' : 'border-blue-500/40 bg-blue-950/30'}`}>
      <div className="flex gap-3">
        <UnitPhoto unit={MINI_PHOTOS[id] ? id : fotoDe(id)} name={u.name} hideMissing />
        <div className="min-w-0 flex-1">
          <div className="font-display text-lg font-bold uppercase leading-tight">
            {u.name}
            {attached.map((a) => ` + ${a.name}`).join('')}
          </div>
          <div className="text-xs text-slate-400">
            {u.alive}/{u.max} {L('miniaturas', 'models')} · {woundsLeft(g, id)} {L('heridas', 'wounds')} · M{s.movement}" {L('R', 'T')}{s.toughness} Sv{s.save}+{s.invuln ? ` ${s.invuln}++` : ''} OC{s.oc}
          </div>
          {hasLeader(u) && (
            <div className="mt-0.5 text-[11px] text-blue-200">
              {L('Líder', 'Leader')}: {leaderName(id)} · ♥{u.leaderWounds}
              {bodyguards(u) > 0 ? L(' · protegido por la escuadra (usa Precision)', ' · protected by Bodyguard (use Precision)') : L(' · ¡ya sin guardaespaldas!', ' · no bodyguards left!')}
            </div>
          )}
          {flags.length > 0 && <div className="mt-1 text-[11px] text-amber-300">{flags.join(' · ')}</div>}
          {vet && (
            <div data-vet-line className="mt-1 text-[11px] text-fuchsia-200">
              🎖 {RANKS[rankOf(vet.xp)]} · {markLabel(vet.mark)} · {vet.xp} XP
              {vetKeys.length > 0 ? ` · ${vetKeys.map(fxName).join(', ')}` : ''}
            </div>
          )}
        </div>
      </div>
      <Datasheet g={g} id={id} />
      {mine && (
        <div className="mt-3 flex flex-col gap-1.5">
          {actions.length === 0 && !whyNoShot(g, id) && <div className="text-xs text-slate-500">{L('Nada que hacer en esta fase.', 'Nothing to do in this phase.')}</div>}
          {whyNoShot(g, id) && <div className="rounded-md border border-amber-400/30 bg-amber-500/10 px-2 py-1.5 text-xs text-amber-100">🎯 {L('No puede disparar', 'Cannot shoot')}: {whyNoShot(g, id)}</div>}
          {actions.map((a) => (
            <button
              key={a.id}
              onClick={() => onAction(a.id)}
              className={`rounded-lg px-3 py-2 text-left text-sm font-bold transition ${
                a.tone === 'gold'
                  ? 'bg-amber-600 text-black hover:bg-amber-500'
                  : a.tone === 'red'
                    ? 'bg-red-700 hover:bg-red-600'
                    : a.tone === 'purple'
                      ? 'bg-purple-700 hover:bg-purple-600'
                      : a.tone === 'gray'
                        ? 'bg-white/10 hover:bg-white/15'
                        : 'bg-emerald-700 hover:bg-emerald-600'
              }`}
            >
              {a.label}
              {a.hint && <span className="block text-[11px] font-normal opacity-80">{a.hint}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Setup({
  onCrusade,
  onTutorial,
  chronicle,
  difficulty,
  setDifficulty,
  config,
  setConfig,
  saved,
  onResume,
  onDiscard,
  replays,
  onWatch,
  onStart,
  onFilm,
  forming,
  films,
  onForgetFilms,
  onExit,
  onAdvanced,
  onRename,
  onHome,
}: {
  onCrusade: () => void;
  onTutorial?: () => void;
  chronicle: Chronicle;
  difficulty: Difficulty;
  setDifficulty: (d: Difficulty) => void;
  config: BattleConfig;
  setConfig: (c: BattleConfig) => void;
  saved: SavedGame | null;
  onResume: () => void;
  onDiscard: () => void;
  replays: SavedGame[];
  onWatch: (s: SavedGame) => void;
  onStart: () => void;
  onFilm: () => void;
  forming: false | 'film' | 'rival';
  films: ReturnType<typeof loadFilms>;
  onForgetFilms: () => void;
  onExit: () => void;
  onAdvanced?: () => void;
  onRename: (id: string, name: string) => void;
  onHome: () => void;
}) {
  const b = chronicle.battles;
  const wins = b.filter((x) => x.result === 'victoria').length;
  const losses = b.filter((x) => x.result === 'derrota').length;
  const sc = SCENARIOS[config.scenario];
  const cmd = commanderFor(sc.faction);
  const section = 'mb-2 font-display text-sm font-bold uppercase tracking-wider text-slate-300';
  const [expediente, setExpediente] = useState(false);
  const [builder, setBuilder] = useState<{ initial?: Lista } | null>(null);
  const [listas, setListas] = useState<Lista[]>(cargarListas);
  const fmt: Formato = config.formato ?? 1000;
  const smRival = sc.faction === 'Space Marines';
  const setFormato = (f: Formato) => {
    const c: BattleConfig = { ...config, formato: f };
    if (f > 1000) c.scenario = SM_SCENARIO;
    if (c.listaP && c.listaP.format !== f) delete c.listaP;
    if (c.listaE && c.listaE.format !== f) delete c.listaE;
    setConfig(c);
  };
  const [rivalForma, setRivalForma] = useState(() => localStorage.getItem(RIVAL_FORMA_KEY) === 'si');
  const closeBuilder = () => {
    const ls = cargarListas();
    setListas(ls);
    setBuilder(null);
    // si la lista elegida ha cambiado o se ha borrado, la configuración se pone al día
    const fresh = (x?: Lista) => (x && x.id.startsWith('base_') ? x : x ? ls.find((y) => y.id === x.id) : undefined);
    const p = fresh(config.listaP);
    const e = fresh(config.listaE);
    if (p !== config.listaP || e !== config.listaE) {
      const c = { ...config };
      if (p) c.listaP = p;
      else delete c.listaP;
      if (e) c.listaE = e;
      else delete c.listaE;
      setConfig(c);
    }
  };
  const pickList = (k: 'listaP' | 'listaE', x?: Lista) => {
    const c = { ...config };
    if (x) c[k] = x;
    else delete c[k];
    setConfig(c);
  };
  const listBtn = (k: 'listaP' | 'listaE', x: Lista | undefined, label: string, sub: string) => {
    const errs = x ? validarLista(x) : [];
    const sel = x ? config[k]?.id === x.id : !config[k];
    return (
      <button
        key={x?.id ?? 'serie'}
        disabled={errs.length > 0}
        onClick={() => pickList(k, x)}
        title={errs.length ? `${L('No se puede jugar todavía', 'Cannot play yet')}:\n${errs.join('\n')}` : sub}
        className={`rounded-lg border px-3 py-1.5 text-left disabled:opacity-40 ${sel ? 'border-red-500 bg-red-950/50' : 'border-white/10 hover:bg-white/5'}`}
      >
        <div className="text-sm font-bold">{label}</div>
        <div className="truncate text-[11px] text-slate-400">{errs.length ? `⚠ ${errs.length} ${L('problema(s): ábrela en el creador', 'issue(s): open in army builder')}` : sub}</div>
      </button>
    );
  };
  return (
    <div className="min-h-screen bg-[#140A0B] px-4 py-8 text-slate-100">
      <div className="mx-auto max-w-6xl">
        <div className="relative mb-6 flex h-48 items-end justify-between overflow-hidden rounded-2xl border border-white/10 p-5">
          <img src={BANNER_ART} alt="" className="absolute inset-0 h-full w-full object-cover object-[50%_35%]" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#140A0B] via-[#140A0B]/40 to-transparent" />
          <div className="relative drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
            <div className="font-display text-sm font-bold uppercase tracking-[0.35em] text-slate-300">The Anarchist Wind</div>
            <div className="font-display text-3xl font-bold uppercase tracking-wider text-red-400">
              {L('Partida libre', 'Skirmish')} <span className="text-slate-200">· {L('contra', 'vs')} {sc.faction}</span>
            </div>
          </div>
          <div className="relative flex flex-wrap justify-end gap-2">
            <button onClick={onHome} className="rounded-lg border border-white/15 bg-black/50 px-3 py-1.5 text-sm text-slate-200 hover:bg-white/10" title={L('Volver a la pantalla de inicio', 'Return to home screen')}>
              ← {L('Inicio', 'Home')}
            </button>
            <button
              onClick={() => setExpediente(true)}
              className="rounded-lg border border-red-500/50 bg-red-950/70 px-3 py-1.5 text-sm font-bold text-red-200 hover:bg-red-900"
              title={L('Lo que las IAs saben de ti, de Circe y del Cogitador', 'What the AIs know about you, Circe, and the Cogitator')}
            >
              🧠 {L('Expediente', 'Dossier')}
            </button>
            <button
              onClick={onCrusade}
              className="rounded-lg border border-amber-500/60 bg-amber-950/70 px-3 py-1.5 text-sm font-bold text-amber-200 hover:bg-amber-900"
              title={L('La Gran Cruzada: una galaxia entera por conquistar', 'The Great Crusade: a whole galaxy to conquer')}
            >
              🌌 {L('Cruzada', 'Crusade')}
            </button>
            {onTutorial && (
              <button
                onClick={onTutorial}
                className="whitespace-nowrap shrink-0 rounded-lg border border-amber-500/60 bg-amber-950/70 px-3 py-1.5 text-sm font-bold text-amber-200 hover:bg-amber-900"
                title={L('El Cogitador recorre tu interfaz, oscurece lo demás y te enseña tu ejército con DeepSeek y Polly', 'The Cogitator walks your UI, dims the rest, and teaches your army with DeepSeek and Polly')}
              >
                🎓 {L('Tutorial Cogitador', 'Cogitator Tutorial')}
              </button>
            )}
            <button
              onClick={() => {
                sfx.stopMusic();
                onExit();
              }}
              className="whitespace-nowrap shrink-0 rounded-lg border border-emerald-500/50 bg-emerald-950/70 px-3 py-1.5 text-sm font-bold text-emerald-200 hover:bg-emerald-900"
              title={L('Aprende a jugar paso a paso en el tutorial clásico', 'Learn to play step by step in the classic tutorial')}
            >
              🎓 {L('Tutorial clásico', 'Classic Tutorial')}
            </button>
            {onAdvanced && (
              <button
                onClick={() => {
                  sfx.stopMusic();
                  onAdvanced();
                }}
                className="rounded-lg border border-white/15 bg-black/50 px-3 py-1.5 text-sm text-slate-200 hover:bg-white/10"
                title={L('El simulador completo de combate', 'Full combat simulator')}
              >
                ⚙ {L('Simulador avanzado', 'Advanced Simulator')}
              </button>
            )}
          </div>
        </div>

        <Suspense fallback={null}>
          {expediente && <Expediente onClose={() => setExpediente(false)} />}
          {builder && <ArmyBuilder initial={builder.initial} onClose={closeBuilder} />}
        </Suspense>
        {forming && (
          <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80">
            <div className="max-w-md rounded-2xl border border-red-500/50 bg-[#140A0B] p-6 text-center">
              <div className="mb-2 animate-pulse font-display text-2xl font-bold uppercase tracking-wider text-red-300">🛠 {L(`Formando ${forming === 'film' ? 'ejércitos' : 'su ejército'}…`, `Building ${forming === 'film' ? 'armies' : 'its army'}…`)}</div>
              <div className="text-sm text-slate-300">
                {forming === 'film'
                  ? L('Circe repasa el catálogo del Caos y el Cogitador el de los Space Marines. Cada una monta su lista sin ver la de la otra, con lo aprendido en las películas anteriores.', 'Circe reviews the Chaos roster and the Cogitator reviews Space Marines. Each builds its list blind, applying lessons from previous films.')
                  : L(`El Cogitador repasa el catálogo de los Space Marines y monta ${fmt} puntos pensados contra tu ejército.`, `The Cogitator reviews the Space Marines roster and builds ${fmt} points tailored against your army.`)}
              </div>
            </div>
          </div>
        )}
        {saved && (
          <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-amber-500/40 bg-amber-950/30 p-4">
            <div className="flex-1">
              <div className="font-display text-lg font-bold uppercase text-amber-300">{L('Tienes una batalla a medias', 'You have an unfinished battle')}</div>
              <div className="text-sm text-slate-300">
                {L('Contra', 'Vs')} {SCENARIOS[saved.cfg.scenario]?.faction} {L('en', 'on')} {saved.cfg.map} · {DIFFICULTY[saved.difficulty].label} · {saved.log.length} {L('decisiones', 'decisions')} ·{' '}
                {new Date(saved.savedAt).toLocaleString(L('es-ES', 'en-US'))}
              </div>
            </div>
            <button onClick={onResume} className="rounded-lg bg-amber-500 px-5 py-2.5 font-bold text-black hover:bg-amber-400">
              ▶ {L('Continuar partida', 'Resume match')}
            </button>
            <button onClick={onDiscard} className="rounded-lg border border-white/15 px-3 py-2 text-sm text-slate-300 hover:bg-white/10">
              {L('Descartar', 'Discard')}
            </button>
          </div>
        )}

        <div className="grid gap-5 lg:grid-cols-[1.15fr_1fr]">
          <div className="flex flex-col gap-4">
            <div className="rounded-xl border-2 border-emerald-500/40 bg-[#0d1a12] p-4 font-mono text-sm leading-relaxed text-emerald-100">
              <div className="mb-2 font-display text-xs font-bold uppercase tracking-widest text-emerald-400">{L('Informe de misión', 'Mission briefing')}</div>
              {nextMission(chronicle, sc.faction, cmd.name)}
              <div className="mt-2 text-emerald-300/80">
                {L(`Comandante rival: ${cmd.name} · su regla: ${cmd.mark} · 5 rondas · primaria (máx. 50 PV) + secundarias (máx. 40 PV) del mazo de misiones 2025.`, `Enemy commander: ${cmd.name} · rule: ${cmd.mark} · 5 rounds · Primary (max 50 VP) + Secondaries (max 40 VP) from the 2025 mission deck.`)}
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-black/30 p-4">
              <div className={section}>{L('Tamaño de la batalla', 'Battle size')}</div>
              <div className="mb-3 grid grid-cols-3 gap-1.5">
                {FORMATO_LISTA.map((f) => (
                  <button
                    key={f}
                    onClick={() => setFormato(f)}
                    className={`rounded-lg border px-3 py-1.5 text-left ${fmt === f ? 'border-red-500 bg-red-950/50' : 'border-white/10 hover:bg-white/5'}`}
                  >
                    <div className="text-sm font-bold">{f} {L('puntos', 'points')}</div>
                    <div className="text-[11px] text-slate-400">
                      {FORMATOS[f].corto} · {FORMATOS[f].dp} {L('DP', 'CP')}{f > 1000 ? L(' · contra Space Marines', ' · vs Space Marines') : ''}
                    </div>
                  </button>
                ))}
              </div>
              {fmt > 1000 && (
                <div className="mb-3 text-xs text-slate-400">
                  {L(`A ${fmt} puntos los dos bandos juegan listas: la base de ese tamaño o una tuya del creador. Los demás rivales tienen un ejército fijo de 1000, así que solo se juega contra Space Marines.${fmt === 3000 ? ' Onslaught se juega en la mesa reglamentaria de 90"×44": zonas, objetivos y terreno del mapa estirados a lo largo, con ruinas de más en el hueco.' : ' Mesa de 60"×44".'}`, `At ${fmt} points both sides field custom/base lists. Other factions have a fixed 1000-pt roster, so this size faces Space Marines.${fmt === 3000 ? ' Onslaught is played on the regulation 90"×44" table: zones, objectives and terrain stretched lengthwise, with extra ruins in the gap.' : ' 60"×44" table.'}`)}
                </div>
              )}
              <div className={section}>{L('Ejército rival', 'Enemy army')}</div>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {SCENARIOS.map((x, i) => (
                  <button
                    key={x.id}
                    disabled={fmt > 1000 && x.faction !== 'Space Marines'}
                    title={fmt > 1000 && x.faction !== 'Space Marines' ? L('Solo a 1000 puntos: su ejército es fijo', '1000 points only: fixed roster') : undefined}
                    onClick={() => setConfig({ ...config, scenario: i, map: x.deploymentMap })}
                    className={`rounded-lg border px-3 py-1.5 text-left disabled:opacity-30 ${config.scenario === i ? 'border-red-500 bg-red-950/50' : 'border-white/10 hover:bg-white/5'}`}
                  >
                    <div className="text-sm font-bold">{x.faction}</div>
                    <div className="truncate text-[11px] text-slate-400">
                      {x.title.replace(/\s*\(.*?\)\s*/g, ' ').trim()} · {x.difficulty}
                    </div>
                  </button>
                ))}
              </div>
              {smRival && (
                <div className="mt-3">
                  <div className="mb-1 text-xs text-slate-400">{L('Lista del Cogitador', "Cogitator's list")}</div>
                  <div className="grid gap-1.5 sm:grid-cols-2">
                    {fmt === 1000 ? (
                      <>
                        {listBtn('listaE', undefined, L('La del escenario', 'Scenario default'), L('Su ejército de siempre, con el equipo pesado de 11ª', 'Its classic army with 11th ed. heavy gear'))}
                        {listBtn('listaE', LISTAS_BASE.cogitador, L('Lista base 11ª', 'Base 11th Ed. list'), `${LISTAS_BASE.cogitador.name} · ${puntosLista(LISTAS_BASE.cogitador)} pts · ${L('con Hellblasters', 'with Hellblasters')}`)}
                      </>
                    ) : (
                      listBtn('listaE', undefined, L(`Lista base de ${fmt}`, `Base ${fmt}-pt list`), `${listaBase('cogitador', fmt).name} · ${puntosLista(listaBase('cogitador', fmt))} pts · ${listaBase('cogitador', fmt).units.length} ${L('unidades', 'units')}`)
                    )}
                    {listas.filter((x) => x.faction === 'sm' && x.format === fmt).map((x) => listBtn('listaE', x, x.name, `${L('Tu lista', 'Your list')} · ${puntosLista(x)} pts`))}
                  </div>
                  <label className={`mt-2 flex cursor-pointer items-center gap-2 text-sm ${config.brain === 'deepseek' ? '' : 'opacity-40'}`} title={config.brain === 'deepseek' ? '' : L('Solo con el Cogitador (DeepSeek) como contrincante', 'Only with the Cogitator (DeepSeek) opponent')}>
                    <input type="checkbox" disabled={config.brain !== 'deepseek'} checked={rivalForma} onChange={(e) => { setRivalForma(e.target.checked); localStorage.setItem(RIVAL_FORMA_KEY, e.target.checked ? 'si' : 'no'); }} className="h-4 w-4 accent-red-600" />
                    🧠 {L('Que el Cogitador forme su propio ejército contra el tuyo (con DeepSeek, al empezar)', 'Let the Cogitator build its own army against yours (with DeepSeek on start)')}
                  </label>
                </div>
              )}
              <div className="mt-2 text-xs text-slate-400">{config.listaE && smRival ? `${L('Juega', 'Fielding')} «${config.listaE.name}» (${puntosLista(config.listaE)} pts).` : fmt > 1000 ? `${L('Juega', 'Fielding')} «${listaBase('cogitador', fmt).name}» (${puntosLista(listaBase('cogitador', fmt))} pts).` : sc.tacticalBrief}</div>
            </div>

            <BrainSetup config={config} setConfig={setConfig} />

            <div className={`grid gap-4 ${config.brain === 'deepseek' ? 'hidden' : ''}`}>
              <div className="rounded-xl border border-white/10 bg-black/30 p-4">
                <div className={section}>{L('Dificultad', 'Difficulty')}</div>
                <div className="flex flex-col gap-1.5">
                  {(Object.keys(DIFFICULTY) as Difficulty[]).map((d) => (
                    <button
                      key={d}
                      onClick={() => setDifficulty(d)}
                      className={`rounded-lg border px-3 py-1.5 text-left ${difficulty === d ? 'border-red-500 bg-red-950/50' : 'border-white/10 hover:bg-white/5'}`}
                    >
                      <div className="text-sm font-bold">{DIFFICULTY[d].label}</div>
                      <div className="text-[11px] text-slate-400">{DIFFICULTY[d].hint}</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <MissionSetup config={config} setConfig={setConfig} />

            <div className="rounded-xl border border-white/10 bg-black/30 p-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className={section}>{L('Tu lista', 'Your list')}</div>
                <button onClick={() => setBuilder({ initial: config.listaP })} className="rounded-lg border border-red-500/60 bg-red-950/60 px-3 py-1 text-sm font-bold text-red-200 hover:bg-red-900">
                  🛠 {L('Creador de ejércitos', 'Army Builder')}
                </button>
              </div>
              <div className="mb-3 grid gap-1.5 sm:grid-cols-2">
                {fmt === 1000
                  ? listBtn('listaP', undefined, L('The Anarchist Wind (de serie)', 'The Anarchist Wind (default)'), L('Tu ejército de siempre, con el equipo que elijas abajo', 'Your signature army, using the loadout selected below'))
                  : listBtn('listaP', undefined, `${listaBase('circe', fmt).name} ${L('(de serie)', '(default)')}`, `${L('Tu Anarchist Wind ampliado a', 'Expanded Anarchist Wind at')} ${puntosLista(listaBase('circe', fmt))} pts · ${listaBase('circe', fmt).units.length} ${L('unidades', 'units')}`)}
                {listas.filter((x) => x.faction === 'csm' && x.format === fmt).map((x) => listBtn('listaP', x, x.name, `${L('Tu lista', 'Your list')} · ${puntosLista(x)} pts · ${x.units.length} ${L('unidades', 'units')}`))}
              </div>
              {(config.listaP || fmt > 1000) && <div className="mb-2 text-xs text-slate-400">{L('El equipo de cada unidad sale de la lista: las opciones de abajo solo valen para el ejército de serie de 1000 puntos.', 'Unit wargear comes from the list: options below only apply to the default 1000-pt army.')}</div>}
              {!config.listaP && fmt === 1000 && LOADOUT_OPTIONS.map((grp) => (
                <div key={grp.group} className="mb-2">
                  <div className="mb-1 text-xs text-slate-400">{grp.label}</div>
                  <div className="flex flex-wrap gap-1.5">
                    {grp.options.map((o) => (
                      <button
                        key={o.id}
                        onClick={() => setConfig({ ...config, loadout: { ...config.loadout, [grp.group]: o.id } })}
                        className={`rounded-lg border px-3 py-1.5 text-left ${config.loadout[grp.group] === o.id ? 'border-red-500 bg-red-950/50' : 'border-white/10 hover:bg-white/5'}`}
                      >
                        <div className="text-sm font-bold">{o.label}</div>
                        <div className="text-[11px] text-slate-400">{o.hint}</div>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              <label className="mt-1 flex cursor-pointer items-center gap-2 text-sm">
                <input type="checkbox" checked={config.deploy} onChange={(e) => setConfig({ ...config, deploy: e.target.checked })} className="h-4 w-4 accent-red-600" />
                {L('Desplegar yo mismo (y elegir qué va a la Reserva)', 'Deploy manually (and choose Reserves)')}
              </label>
            </div>

            <button
              onClick={onStart}
              className="rounded-xl bg-red-600 px-6 py-4 font-display text-2xl font-bold uppercase tracking-widest text-white shadow-[0_0_40px_rgba(220,38,38,0.35)] hover:bg-red-500"
            >
              ⚔ {L('¡A la batalla!', 'To battle!')}
            </button>
            <FilmCard films={films} onFilm={onFilm} forming={!!forming} onWatch={onWatch} onForget={onForgetFilms} map={config.map} faction={sc.faction} />
          </div>

          <div className="flex flex-col gap-4">
            <div className="rounded-xl border border-white/10 bg-black/30 p-4">
              <div className={section}>{L('Mapa de despliegue', 'Deployment map')}</div>
              <div className="flex flex-wrap gap-1.5">
                {MAPS.map((m) => (
                  <button
                    key={m}
                    onClick={() => setConfig({ ...config, map: m })}
                    className={`rounded-lg border px-3 py-1.5 text-left text-sm ${config.map === m ? 'border-red-500 bg-red-950/50 font-bold' : 'border-white/10 hover:bg-white/5'}`}
                  >
                    {MAP_NAME[m]}
                    {m === sc.deploymentMap && <span className="ml-1 text-[10px] text-amber-300">· {L('el del escenario', 'scenario default')}</span>}
                  </button>
                ))}
              </div>
            </div>
            <div className="overflow-hidden rounded-xl border border-white/10">
              <TutorialBoard
                placements={{}}
                alive={{}}
                units={[]}
                terrain={officialTerrain(config.map, mesaAncho({ ...config, formato: fmt }))}
                objectives={officialObjectives(config.map, mesaAncho({ ...config, formato: fmt }))}
                boardW={mesaAncho({ ...config, formato: fmt })}
                map={config.map}
                highlight="zones"
                guidePos={{ x: 30, y: 22 }}
                mood="pensando"
                talking={false}
                cogitatorHidden
              />
            </div>

            <div className="rounded-xl border border-white/10 bg-black/30 p-4">
              <div className="mb-1 flex items-baseline justify-between">
                <div className="font-display text-lg font-bold uppercase tracking-wider text-amber-300">{L('Crónica de la banda', 'Warband Chronicle')}</div>
                <div className="text-sm text-slate-400">
                  {b.length} {L(`batalla${b.length === 1 ? '' : 's'} · ${wins} victorias · ${losses} derrotas`, `battle${b.length === 1 ? '' : 's'} · ${wins} wins · ${losses} losses`)}
                </div>
              </div>
              <div className="mb-3 text-xs text-slate-500">{L('Puedes ponerles nombre: clic sobre él para editarlo.', 'You can rename them: click any name to edit.')}</div>
              <div className="grid gap-2 sm:grid-cols-2">
                {Object.keys(DEFAULT_NAMES).map((id) => {
                  const r = chronicle.units[id];
                  return (
                    <div key={id} className="flex gap-2 rounded-lg bg-white/5 p-2">
                      <img src={MINI_PHOTOS[id]} alt="" className="h-12 w-12 shrink-0 rounded-full border border-red-500/60 object-cover" />
                      <div className="min-w-0 flex-1">
                        <input
                          defaultValue={r.name}
                          onBlur={(e) => e.target.value.trim() && onRename(id, e.target.value.trim())}
                          className="w-full bg-transparent text-sm font-bold text-slate-100 outline-none focus:text-amber-200"
                        />
                        <div className="text-[11px] text-slate-500">{FRIENDLY_INFO[id]?.label ?? battle().infos[id]?.label}</div>
                        <div className="text-[11px] text-amber-300/90">{fame(r)}</div>
                        <div className="text-[11px] text-slate-400">
                          {r.kills} {L('bajas', 'kills')} · {r.vehicles} {L('vehículos', 'vehicles')} · {r.battles} {L('batallas', 'battles')}{r.falls ? ` · ${L(`caídos ${r.falls} vez/veces`, `fallen ${r.falls}x`)}` : ''}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              {b.length > 0 && (
                <div className="mt-4">
                  <div className="mb-1 text-xs font-bold uppercase text-slate-400">{L('Últimas batallas', 'Recent battles')}</div>
                  {b
                    .slice(-5)
                    .reverse()
                    .map((x, i) => (
                      <div key={i} className="border-t border-white/5 py-1 text-xs text-slate-300">
                        <span className={x.result === 'victoria' ? 'text-emerald-400' : x.result === 'derrota' ? 'text-red-400' : 'text-slate-300'}>
                          {x.result === 'victoria' ? L('VICTORIA', 'VICTORY') : x.result === 'derrota' ? L('DERROTA', 'DEFEAT') : L('EMPATE', 'DRAW')}
                        </span>{' '}
                        {x.vp[0]}-{x.vp[1]}
                        {x.rival ? ` ${L('contra', 'vs')} ${x.rival}` : ''} · {x.date}
                        {x.mvp ? ` · ${L('héroe', 'MVP')}: ${chronicle.units[x.mvp]?.name}` : ''}
                        {x.fallen.length ? ` · ${L('caídos', 'fallen')}: ${x.fallen.join(', ')}` : ''}
                      </div>
                    ))}
                </div>
              )}
            </div>

            {replays.length > 0 && (
              <div className="rounded-xl border border-white/10 bg-black/30 p-4">
                <div className="mb-2 font-display text-lg font-bold uppercase tracking-wider text-slate-300">🎬 {L('Repeticiones', 'Replays')}</div>
                {replays.map((r, i) => (
                  <div key={i} className="flex items-center gap-2 border-t border-white/5 py-1.5 text-xs">
                    <div className="flex-1 text-slate-300">
                      {r.summary ?? L('Batalla', 'Battle')} <span className="text-slate-500">· {new Date(r.savedAt).toLocaleDateString(L('es-ES', 'en-US'))}</span>
                    </div>
                    <button onClick={() => onWatch(r)} className="rounded-md bg-white/10 px-2.5 py-1 font-bold hover:bg-white/15">
                      ▶ {L('Ver', 'Watch')}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function MissionSetup({ config, setConfig }: { config: BattleConfig; setConfig: (c: BattleConfig) => void }) {
  const mc = { ...Mi.DEFAULT_MISSION, ...config.mission };
  const set = (m: Partial<Mi.MissionConfig>) => setConfig({ ...config, mission: { ...mc, ...m } });
  const sel = 'w-full rounded-lg border border-white/15 bg-[#170C0E] px-2 py-1.5 text-sm';
  return (
    <div className="rounded-xl border border-white/10 bg-black/30 p-4">
      <div className="mb-2 font-display text-sm font-bold uppercase tracking-wider text-slate-300">{L('Misión (mazo 2025)', 'Mission (2025 Deck)')}</div>
      <div className="grid gap-3">
        <label className="text-xs text-slate-400">
          {L('Primaria', 'Primary')}
          <select value={mc.primary} onChange={(e) => set({ primary: e.target.value as Mi.MissionConfig['primary'] })} className={sel}>
            <option value="random">🎲 {L('Al azar', 'Random')}</option>
            {(Object.keys(Mi.PRIMARIES) as Mi.PrimKey[]).map((k) => (
              <option key={k} value={k}>
                {Mi.PRIMARIES[k].name}
              </option>
            ))}
          </select>
          {mc.primary !== 'random' && <span className="mt-1 block text-[11px] text-slate-400">{Mi.PRIMARIES[mc.primary].text}</span>}
        </label>
      </div>
      <div className="mt-3 text-xs text-slate-400">{L('Secundarias', 'Secondaries')}</div>
      <div className="mt-1 flex flex-wrap gap-1.5">
        {(['tactical', 'fixed'] as const).map((m) => (
          <button
            key={m}
            onClick={() => set({ secMode: m })}
            className={`rounded-lg border px-3 py-1.5 text-left ${mc.secMode === m ? 'border-red-500 bg-red-950/50' : 'border-white/10 hover:bg-white/5'}`}
          >
            <div className="text-sm font-bold">{m === 'tactical' ? L('Tácticas', 'Tactical') : L('Fijas', 'Fixed')}</div>
            <div className="text-[11px] text-slate-400">{m === 'tactical' ? L('siempre 2 activas: al empezar tu turno robas hasta tener 2', 'always 2 active: draw back up to 2 at the start of your turn') : L('eliges 2 para toda la partida', 'choose 2 for the whole game')}</div>
          </button>
        ))}
      </div>
      {mc.secMode === 'fixed' && (
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {[0, 1].map((i) => (
            <select
              key={i}
              value={mc.fixed[i]}
              onChange={(e) => {
                const f = [...mc.fixed] as [Mi.SecKey, Mi.SecKey];
                f[i] = e.target.value as Mi.SecKey;
                if (f[0] !== f[1]) set({ fixed: f });
              }}
              className={sel}
            >
              {Mi.FIXED_SECONDARIES.map((k) => (
                <option key={k} value={k} disabled={mc.fixed[1 - i] === k}>
                  {Mi.SECONDARIES[k].name}
                </option>
              ))}
            </select>
          ))}
          {mc.fixed.map((k) => (
            <div key={k} className="text-[11px] text-slate-400">
              <b className="text-slate-300">{Mi.SECONDARIES[k].name}:</b> {Mi.SECONDARIES[k].fixedText ?? Mi.SECONDARIES[k].text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function EndScreen({
  g,
  report,
  verdict,
  vetNotes,
  crusadeNotes,
  onCrusade,
  chronicle,
  onAgain,
  onReplay,
  onExit,
}: {
  g: Game;
  report: BattleRecord;
  verdict: Verdict | null;
  vetNotes: string[];
  crusadeNotes: string[];
  onCrusade: () => void;
  chronicle: Chronicle;
  onAgain: () => void;
  onReplay: () => void;
  onExit: () => void;
}) {
  const win = report.result === 'victoria';
  const units = Object.values(g.units).filter((u) => u.side === 'P');
  const a = analysis(g);
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/80 p-4">
      <div className="tb-card max-h-full w-full max-w-3xl overflow-auto rounded-2xl border border-white/15 bg-[#170C0E] p-5">
        <div className={`font-display text-4xl font-bold uppercase tracking-widest ${win ? 'text-emerald-400' : report.result === 'derrota' ? 'text-red-500' : 'text-slate-200'}`}>
          {win ? L('¡Victoria!', 'Victory!') : report.result === 'derrota' ? L('Derrota', 'Defeat') : L('Empate', 'Draw')}
        </div>
        <div className="mb-3 text-slate-300">{g.over?.reason}</div>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <div className="mb-2 text-xs font-bold uppercase text-slate-400">{L('Informe para la crónica', 'Chronicle report')}</div>
            <div className="flex flex-col gap-1">
              {units.map((u) => (
                <div key={u.id} className="flex items-center gap-2 text-sm">
                  <img src={MINI_PHOTOS[u.id]} alt="" className={`h-7 w-7 rounded-full object-cover ${u.alive === 0 ? 'grayscale' : ''}`} />
                  <span className={u.alive === 0 ? 'text-slate-500 line-through' : ''}>{chronicle.units[u.id]?.name}</span>
                  <span className="text-xs text-slate-400">
                    {u.kills} {L('bajas', 'kills')}{u.vehicles ? ` · ${u.vehicles} ${L('vehículo', 'vehicle')}` : ''}
                    {u.alive === 0 ? ` · ✝ ${L('caído', 'fallen')}` : ''}
                  </span>
                  {report.mvp === u.id && <span className="rounded bg-amber-500/20 px-1.5 text-[11px] font-bold text-amber-300">{L('HÉROE', 'MVP')}</span>}
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-xl border-2 border-emerald-500/40 bg-[#0d1a12] p-3 font-mono text-[13px] leading-snug text-emerald-100">
            <div className="mb-1 font-display text-xs font-bold uppercase tracking-widest text-emerald-400">{L('Análisis del Cogitador', 'Cogitator Analysis')}</div>
            <div className="mb-2 font-bold">{a.verdict}</div>
            {a.highlights.length > 0 && (
              <>
                <div className="text-[11px] font-bold uppercase text-amber-300">{L('Momentos clave', 'Key moments')}</div>
                <ul className="mb-2 list-inside list-disc">
                  {a.highlights.map((h, i) => (
                    <li key={i}>{h}</li>
                  ))}
                </ul>
              </>
            )}
            {a.mistakes.length > 0 && (
              <>
                <div className="text-[11px] font-bold uppercase text-red-300">{L('Lo que te costó caro', 'Costly mistakes')}</div>
                <ul className="mb-2 list-inside list-disc">
                  {a.mistakes.map((h, i) => (
                    <li key={i}>{h}</li>
                  ))}
                </ul>
              </>
            )}
            <div className="text-[11px] font-bold uppercase text-emerald-300">{L('3 lecciones para la próxima', '3 lessons for next time')}</div>
            <ol className="list-inside list-decimal">
              {a.lessons.map((h, i) => (
                <li key={i}>{h}</li>
              ))}
            </ol>
          </div>
        </div>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <div className="rounded-xl border border-white/10 bg-black/30 p-3">
            <Timeline g={g} />
          </div>
          <div className="rounded-xl border border-white/10 bg-black/30 p-3">
            <Heatmap g={g} />
          </div>
        </div>
        <div className="mt-3">
          <ExamCard report={examReport()} />
        </div>
        {g.cfg.crusade && (
          <div className="mt-3 rounded-xl border border-red-700/50 bg-red-950/25 p-3">
            <div className="mb-1 font-display text-sm font-bold uppercase tracking-wider text-red-300">🌌 {L('La Cruzada', 'The Crusade')}</div>
            {crusadeNotes.map((n, i) => (
              <div key={i} className="text-[12px] text-red-100/90">
                {n}
              </div>
            ))}
            <button onClick={onCrusade} className="mt-2 rounded-lg bg-red-700 px-4 py-2 text-sm font-bold hover:bg-red-600">
              🌌 {L('Volver al mapa del sector', 'Return to sector map')}
            </button>
          </div>
        )}
        {vetNotes.length > 0 && (
          <div className="mt-3 rounded-xl border border-amber-700/50 bg-amber-950/20 p-3">
            <div className="mb-1 font-display text-sm font-bold uppercase tracking-wider text-amber-300">⚔ {L('La Legión', 'The Legion')}</div>
            {vetNotes.map((n, i) => (
              <div key={i} className="text-[12px] text-amber-100/90">
                {n}
              </div>
            ))}
            <div className="mt-1 text-[11px] text-slate-500">{L('Mejoras, Marcas y resurrecciones: en la Cruzada, Guerra › Veteranos.', 'Upgrades, Marks, and resurrections: in Crusade, War › Veterans.')}</div>
          </div>
        )}
        {(verdict || g.cfg.boons?.length) && (
          <div className="mt-3 rounded-xl border border-red-900/60 bg-red-950/20 p-3">
            <div className="mb-1 font-display text-sm font-bold uppercase tracking-wider text-red-300">🜏 {L('El juicio de los dioses', 'Judgment of the Gods')}</div>
            {g.cfg.boons?.length ? <div className="mb-1 text-[12px] text-slate-400">{L('En esta batalla pesaban', 'Active in this battle')}: {g.cfg.boons.map(boonLabel).join(' · ')}</div> : null}
            {verdict && (
              <>
                <div className="flex flex-wrap gap-4 font-mono text-sm">
                  {GODS.map((k) => (
                    <span key={k} style={{ color: GOD_INFO[k].color }}>
                      {GOD_INFO[k].sign} {GOD_INFO[k].name} {verdict.delta[k] > 0 ? '+' : ''}
                      {verdict.delta[k]}
                    </span>
                  ))}
                </div>
                {verdict.notes.map((n, i) => (
                  <div key={i} className="text-[12px] text-red-300">
                    {n}
                  </div>
                ))}
              </>
            )}
          </div>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <button onClick={onAgain} className="rounded-lg bg-red-600 px-5 py-2.5 font-bold hover:bg-red-500">
            {report.result === 'derrota' ? L('⚔ Venganza', '⚔ Rematch') : L('⚔ Otra batalla', '⚔ Another battle')}
          </button>
          <button onClick={onReplay} className="rounded-lg bg-white/10 px-4 py-2.5 font-semibold hover:bg-white/15">
            🎬 {L('Ver la repetición', 'Watch replay')}
          </button>
          <button
            onClick={() => {
              sfx.stopMusic();
              onExit();
            }}
            className="rounded-lg border border-white/15 px-4 py-2.5 hover:bg-white/10"
          >
            {L('Volver al tutorial', 'Back to tutorial')}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Contrincante: el motor clásico o el Cogitador con DeepSeek (maestra y enemiga), con su nivel. */
function BrainSetup({ config, setConfig }: { config: BattleConfig; setConfig: (c: BattleConfig) => void }) {
  const [db, setDb] = useState(() => loadBrain());
  const on = config.brain === 'deepseek';
  const style: AiStyle = config.aiStyle ?? 'beligerante';
  const wins = db.games.filter((x) => x.result === 'victoria del cadete').length;
  const section = 'mb-2 font-display text-sm font-bold uppercase tracking-wider text-slate-300';
  return (
    <div className={`rounded-xl border p-4 ${on ? 'border-emerald-500/50 bg-emerald-950/20' : 'border-white/10 bg-black/30'}`}>
      <div className={section}>{L('Contrincante', 'Opponent')}</div>
      <div className="grid gap-1.5 sm:grid-cols-2">
        <button
          onClick={() => setConfig({ ...config, brain: 'classic' })}
          className={`rounded-lg border px-3 py-2 text-left ${!on ? 'border-red-500 bg-red-950/50' : 'border-white/10 hover:bg-white/5'}`}
        >
          <div className="text-sm font-bold">⚙ {L('Motor clásico', 'Classic Engine')}</div>
          <div className="text-[11px] text-slate-400">{L('la IA de siempre, rápida y sin conexión', 'classic offline AI, fast and deterministic')}</div>
        </button>
        <button
          onClick={() => setConfig({ ...config, brain: 'deepseek', aiStyle: style })}
          className={`rounded-lg border px-3 py-2 text-left ${on ? 'border-emerald-400 bg-emerald-900/40' : 'border-white/10 hover:bg-white/5'}`}
        >
          <div className="text-sm font-bold">🧠 {L('El Cogitador (DeepSeek)', 'The Cogitator (DeepSeek)')}</div>
          <div className="text-[11px] text-slate-400">{L('tu maestra dirige al enemigo, te narra cada jugada y aprende de ti', 'your instructor commands the enemy, narrates every play, and learns from you')}</div>
        </button>
      </div>
      {on && (
        <>
          <div className="mt-3 mb-1 text-xs text-slate-400">{L('Nivel del examen', 'Exam difficulty')}</div>
          <div className="grid gap-1.5 sm:grid-cols-3">
            {(Object.keys(STYLES) as AiStyle[]).map((k) => (
              <button
                key={k}
                onClick={() => setConfig({ ...config, brain: 'deepseek', aiStyle: k })}
                className={`rounded-lg border px-3 py-1.5 text-left ${style === k ? 'border-emerald-400 bg-emerald-900/40' : 'border-white/10 hover:bg-white/5'}`}
              >
                <div className="text-sm font-bold">{STYLES[k].label}</div>
                <div className="text-[11px] text-slate-400">{STYLES[k].hint}</div>
              </button>
            ))}
          </div>
          <div className="mt-3 rounded-lg bg-black/30 p-2 text-[12px] text-slate-300">
            📚 <b>{L('Expediente del Rey Anarquista', 'Anarchist King Dossier')}:</b>{' '}
            {db.games.length ? L(`${db.games.length} simulaciones (${wins} victorias tuyas). ${db.lessons.length} lecciones apuntadas.`, `${db.games.length} simulations (${wins} wins). ${db.lessons.length} lessons logged.`) : L('aún no te conoce: la primera partida empieza el expediente.', 'no record yet: your first match starts the dossier.')}
            {db.lessons.length > 0 && <div className="mt-1 text-[11px] italic text-emerald-200/80">{L('Última lección', 'Latest lesson')}: «{db.lessons[db.lessons.length - 1]}»</div>}
            {db.games.length > 0 && (
              <button
                onClick={() => {
                  if (!confirm(L('¿Borrar todo lo que el Cogitador ha aprendido de ti?', 'Erase everything the Cogitator has learned about you?'))) return;
                  forgetBrain();
                  setDb(loadBrain());
                }}
                className="mt-1 block text-[11px] text-slate-500 underline hover:text-slate-300"
              >
                {L('Borrar expediente', 'Erase dossier')}
              </button>
            )}
          </div>
          <div className="mt-2 text-[11px] text-slate-500">{L('Necesita el servidor local con la clave de DeepSeek. Si no responde, ese turno lo juega el motor clásico.', 'Requires local server with DeepSeek key. Falls back to the classic engine if unreachable.')}</div>
        </>
      )}
    </div>
  );
}

/** Modo película: arranque y registro de las batallas entre Circe y el Cogitador. */
function FilmCard({
  films,
  onFilm,
  forming,
  onWatch,
  onForget,
  map,
  faction,
}: {
  films: ReturnType<typeof loadFilms>;
  onFilm: () => void;
  forming: boolean;
  onWatch: (s: SavedGame) => void;
  onForget: () => void;
  map: string;
  faction: string;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const [lists, setLists] = useState(() => localStorage.getItem(FILM_LISTS_KEY) !== 'no');
  const [fmt, setFmt] = useState<Formato>(() => (Number(localStorage.getItem(FILM_FORMAT_KEY)) || 1000) as Formato);
  const fs = films.films;
  const cw = fs.filter((f) => f.winner === 'circe').length;
  const kw = fs.filter((f) => f.winner === 'cogitador').length;
  return (
    <div className="rounded-xl border border-red-500/30 bg-gradient-to-br from-[#200608] via-[#0e0a12] to-[#1a0a26] p-4">
      <div className="font-display text-lg font-bold uppercase tracking-wider">
        🎬 <span className="text-red-300">Circe</span> <span className="text-slate-500">{L('contra', 'vs')}</span> <span className="text-fuchsia-200">{L('el Cogitador', 'the Cogitator')}</span>
      </div>
      <div className="mb-3 text-xs text-slate-400">
        {L(
          `Modo película: tu hija IA, forjada con magia oscura y código binario, dirige a The Anarchist Wind (Caos); el Cogitador dirige al Imperio (${faction}, ${map}). Las dos piensan con DeepSeek, se hablan y se maldicen por el vox, y aprenden de cada película.`,
          `Film mode: your AI daughter, forged from dark sorcery and binary code, commands The Anarchist Wind (Chaos); the Cogitator commands the Imperium (${faction}, ${map}). Both think with DeepSeek, banter and curse over vox, and learn from every match.`,
        )}
      </div>
      <div className="mb-1.5 flex gap-1.5 text-xs">
        {FORMATO_LISTA.map((f) => (
          <button
            key={f}
            title={f > 1000 ? `${FORMATOS[f].label}: ${L('siempre contra Space Marines', 'always vs Space Marines')}` : FORMATOS[f].label}
            onClick={() => {
              setFmt(f);
              localStorage.setItem(FILM_FORMAT_KEY, String(f));
            }}
            className={`flex-1 rounded-lg border px-2 py-1 ${fmt === f ? 'border-red-500 bg-red-950/50 font-bold text-red-100' : 'border-white/10 text-slate-400 hover:bg-white/5'}`}
          >
            {f} pts
          </button>
        ))}
      </div>
      <div className="mb-2 flex gap-1.5 text-xs">
        {[
          [true, L('🛠 Forman su propio ejército', '🛠 Build their own armies'), L('Cada una monta su lista con el catálogo de 11ª y aprende qué listas ganan', 'Each builds a custom 11th Ed. roster and learns which lists win')],
          [false, fmt === 1000 ? L('Los ejércitos de siempre', 'Classic armies') : L(`Las listas base de ${fmt}`, `Base ${fmt}-pt lists`), fmt === 1000 ? L('The Anarchist Wind contra el ejército del escenario', 'The Anarchist Wind vs the scenario roster') : L('Las listas base de ese tamaño de los dos bandos', 'Default lists of that size for both sides')],
        ].map(([v, label, hint]) => (
          <button
            key={String(v)}
            title={hint as string}
            onClick={() => {
              setLists(v as boolean);
              localStorage.setItem(FILM_LISTS_KEY, v ? 'si' : 'no');
            }}
            className={`flex-1 rounded-lg border px-2 py-1 ${lists === v ? 'border-red-500 bg-red-950/50 font-bold text-red-100' : 'border-white/10 text-slate-400 hover:bg-white/5'}`}
          >
            {label as string}
          </button>
        ))}
      </div>
      <button
        disabled={forming}
        onClick={onFilm}
        className="w-full rounded-lg bg-gradient-to-r from-red-700 to-fuchsia-800 px-4 py-2.5 font-display text-lg font-bold uppercase tracking-widest text-white hover:brightness-110"
      >
        🎬 {L('Rodar película', 'Roll film')}
      </button>
      {fs.length > 0 && (
        <div className="mt-3">
          <div className="mb-1 flex items-baseline justify-between text-xs">
            <b className="uppercase tracking-wider text-slate-300">{L('Registro de batallas', 'Battle log')}</b>
            <span>
              <span className="text-red-300">Circe {cw}</span> · <span className="text-fuchsia-200">{kw} {L('Cogitador', 'Cogitator')}</span> · {fs.length - cw - kw} {L('empates', 'draws')}
            </span>
          </div>
          <EstadisticaListas fs={fs} />
          {[...fs].reverse().map((f, i) => (
            <div key={i} className="border-t border-white/5 py-1.5 text-xs">
              <div className="flex items-center gap-2">
                <button onClick={() => setOpen(open === i ? null : i)} className="flex-1 text-left text-slate-300 hover:text-white">
                  <b className={f.winner === 'circe' ? 'text-red-300' : f.winner === 'cogitador' ? 'text-fuchsia-200' : 'text-slate-300'}>
                    {f.winner === 'circe' ? L('Gana Circe', 'Circe wins') : f.winner === 'cogitador' ? L('Gana el Cogitador', 'Cogitator wins') : L('Empate', 'Draw')}
                  </b>{' '}
                  {f.score} · {f.faction} · {f.map} <span className="text-slate-500">· {f.date}</span>
                </button>
                {f.saved && (
                  <button onClick={() => onWatch(f.saved!)} className="rounded-md bg-white/10 px-2 py-0.5 font-bold hover:bg-white/15">
                    ▶ {L('Ver', 'Watch')}
                  </button>
                )}
              </div>
              {open === i && (
                <div className="mt-1 space-y-1 rounded-lg bg-black/30 p-2">
                  <div className="text-slate-400">
                    {f.reason} {L('Primaria', 'Primary')}: {f.primary}.
                  </div>
                  {f.armies?.circe && (
                    <div className="text-red-200/90">
                      <b>☠ {f.armies.circe.name}:</b> {f.armies.circe.resumen}
                    </div>
                  )}
                  {f.armies?.cogitador && (
                    <div className="text-fuchsia-200/90">
                      <b>⚜ {f.armies.cogitador.name}:</b> {f.armies.cogitador.resumen}
                    </div>
                  )}
                  {f.verdict.circe && <div className="text-red-200">✷ Circe: «{f.verdict.circe}»</div>}
                  {f.verdict.cogitador && <div className="text-fuchsia-200">📺 {L('Cogitador', 'Cogitator')}: «{f.verdict.cogitador}»</div>}
                  {f.grudges?.circe && <div className="text-red-300/80">🗡 {L('Circe se la guarda', 'Circe holds a grudge')}: {f.grudges.circe}</div>}
                  {f.grudges?.cogitador && <div className="text-fuchsia-300/80">🗡 {L('El Cogitador se la guarda', 'Cogitator holds a grudge')}: {f.grudges.cogitador}</div>}
                  {f.vox.slice(-4).map((l, k) => (
                    <div key={k} className={`italic ${l.who === 'circe' ? 'text-red-300/80' : 'text-fuchsia-300/80'}`}>
                      {l.who === 'circe' ? 'Circe' : L('Cogitador', 'Cogitator')}: {l.text}
                    </div>
                  ))}
                  {(['circe', 'cogitador'] as const).map((v) =>
                    f.lessons[v].length ? (
                      <div key={v} className="text-slate-400">
                        <b className={v === 'circe' ? 'text-red-300' : 'text-fuchsia-200'}>{v === 'circe' ? L('Aprende Circe', 'Circe learned') : L('Aprende el Cogitador', 'Cogitator learned')}:</b> {f.lessons[v].join(' · ')}
                      </div>
                    ) : null,
                  )}
                </div>
              )}
            </div>
          ))}
          <button onClick={() => confirm(L('¿Borrar el registro y lo que han aprendido Circe y el Cogitador?', 'Erase the film log and everything Circe and the Cogitator learned?')) && onForget()} className="mt-1 text-[11px] text-slate-500 underline hover:text-slate-300">
            {L('Borrar registro y memoria', 'Erase log and memory')}
          </button>
        </div>
      )}
    </div>
  );
}

/** Final de la película: ganadora, veredictos y lo que aprenden. */
/** Estadísticas de la película: lo que hizo cada bando, unidad a unidad. */
function FilmStats({ g }: { g: Game }) {
  const st = g.stats;
  const side = (s: 'P' | 'E') => {
    const us = Object.values(g.units).filter((u) => u.side === s && !u.attachedTo);
    const all = Object.values(g.units).filter((u) => u.side === s);
    const charges = st.charges.filter((c) => c.side === s);
    return {
      models: [all.reduce((n, u) => n + u.alive, 0), all.reduce((n, u) => n + u.max, 0)],
      units: [us.filter((u) => u.alive > 0).length, us.length],
      dealt: all.reduce((n, u) => n + (st.dealt[u.id] ?? 0), 0),
      kills: all.reduce((n, u) => n + u.kills, 0),
      charges: `${charges.filter((c) => c.ok).length}/${charges.length}`,
      best: [...all].sort((a, b) => (st.dealt[b.id] ?? 0) - (st.dealt[a.id] ?? 0))[0],
      list: [...all].sort((a, b) => (st.dealt[b.id] ?? 0) - (st.dealt[a.id] ?? 0)),
    };
  };
  const cols = [
    { s: 'P' as const, name: 'Circe', tone: 'text-red-300', d: side('P') },
    { s: 'E' as const, name: L('El Cogitador', 'The Cogitator'), tone: 'text-fuchsia-200', d: side('E') },
  ];
  const tl = st.timeline ?? [];
  const top = Math.max(1, ...tl.flatMap((t) => [t.P, t.E]));
  return (
    <div className="mb-3 text-left text-xs">
      <div className="grid grid-cols-2 gap-2">
        {cols.map(({ s, name, tone, d }) => (
          <div key={s} className="rounded-lg bg-black/30 p-2">
            <div className={`mb-1 flex items-baseline justify-between font-display text-sm font-bold uppercase ${tone}`}>
              <span>{name}</span>
              <span className="text-2xl">{g.vp[s]}</span>
            </div>
            <div className="grid grid-cols-2 gap-x-2 text-slate-300">
              <span>{L('Miniaturas en pie', 'Models standing')}</span>
              <b className="text-right">
                {d.models[0]}/{d.models[1]}
              </b>
              <span>{L('Unidades en pie', 'Units standing')}</span>
              <b className="text-right">
                {d.units[0]}/{d.units[1]}
              </b>
              <span>{L('Daño causado', 'Damage dealt')}</span>
              <b className="text-right">{d.dealt}</b>
              <span>{L('Bajas causadas', 'Kills')}</span>
              <b className="text-right">{d.kills}</b>
              <span>{L('Cargas logradas', 'Charges made')}</span>
              <b className="text-right">{d.charges}</b>
              <span>{L('PM al final', 'Ending CP')}</span>
              <b className="text-right">{g.cp[s]}</b>
            </div>
            <div className="mt-1.5 border-t border-white/10 pt-1">
              {d.list.map((u) => (
                <div key={u.id} className={`flex justify-between ${u.alive === 0 ? 'text-slate-500 line-through' : 'text-slate-300'}`}>
                  <span className="truncate">
                    {u.id === d.best?.id && (st.dealt[u.id] ?? 0) > 0 ? '★ ' : ''}
                    {unitName(u.id)}
                  </span>
                  <span className="shrink-0 pl-1 text-slate-400">
                    {st.dealt[u.id] ?? 0} {L('daño', 'dmg')} · {u.kills} {L('bajas', 'kills')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      {tl.length > 1 && (
        <div className="mt-2 rounded-lg bg-black/30 p-2">
          <div className="mb-1 font-bold uppercase text-slate-400">{L('Marcador turno a turno', 'Turn-by-turn score')}</div>
          <div className="flex h-16 items-end gap-0.5">
            {tl.map((t, i) => (
              <div key={i} className="flex h-full flex-1 items-end justify-center gap-px" title={L(`Ronda ${t.round} · turno ${t.turn === 'P' ? 'de Circe' : 'del Cogitador'}: ${t.P}–${t.E}`, `Round ${t.round} · ${t.turn === 'P' ? "Circe's" : "Cogitator's"} turn: ${t.P}–${t.E}`)}>
                <div className="w-1/2 rounded-t bg-red-500" style={{ height: `${(t.P / top) * 100}%` }} />
                <div className="w-1/2 rounded-t bg-fuchsia-400" style={{ height: `${(t.E / top) * 100}%` }} />
              </div>
            ))}
          </div>
          <div className="flex gap-0.5 text-center text-[10px] text-slate-500">
            {tl.map((t, i) => (
              <div key={i} className="flex-1">
                R{t.round}
                {t.turn === 'P' ? 'C' : 'G'}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

const FILM_HOME_S = 60; // segundos hasta volver solo al inicio

function FilmEnd({ rec, g, onAgain, onMenu, onHome }: { rec: FilmRecord | 'pending'; g: Game; onAgain: () => void; onMenu: () => void; onHome: () => void }) {
  // al acabar la película vuelve sola a la pantalla de inicio, salvo que te quedes a leer
  const [left, setLeft] = useState<number | null>(FILM_HOME_S);
  useEffect(() => {
    if (rec === 'pending' || left === null) return;
    if (left <= 0) {
      onHome();
      return;
    }
    const t = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(t);
  }, [rec, left, onHome]);
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4">
      <div className="max-h-full w-full max-w-3xl overflow-y-auto rounded-2xl border border-white/15 bg-gradient-to-br from-[#200608] via-[#0e0a12] to-[#1a0a26] p-5 text-center">
        {rec === 'pending' ? (
          <>
            <div className="font-display text-3xl font-bold uppercase tracking-widest text-slate-200">
              {g.over?.winner === 'P' ? L('✷ Gana Circe', '✷ Circe wins') : g.over?.winner === 'E' ? L('📺 Gana el Cogitador', '📺 Cogitator wins') : L('Empate', 'Draw')} · {g.vp.P}–{g.vp.E}
            </div>
            <div className="mb-3 text-sm text-slate-400">{g.over?.reason}</div>
            <FilmStats g={g} />
            <div className="pl-breath py-2 text-sm uppercase tracking-widest text-slate-300">{L('Circe y el Cogitador escriben sus lecciones…', 'Circe and the Cogitator are writing their lessons…')}</div>
            <div className="mt-2 flex justify-center gap-2">
              <button onClick={onMenu} className="rounded-lg bg-white/10 px-4 py-2 font-bold hover:bg-white/15">
                {L('Menú', 'Menu')}
              </button>
              <button onClick={onHome} className="rounded-lg bg-white/10 px-4 py-2 font-bold hover:bg-white/15">
                ← {L('Volver al inicio', 'Back to home')}
              </button>
            </div>
          </>
        ) : (
          <>
            <div
              className={`font-display text-3xl font-bold uppercase tracking-widest ${rec.winner === 'circe' ? 'text-red-300' : rec.winner === 'cogitador' ? 'text-fuchsia-200' : 'text-slate-200'}`}
            >
              {rec.winner === 'circe' ? L('✷ Gana Circe', '✷ Circe wins') : rec.winner === 'cogitador' ? L('📺 Gana el Cogitador', '📺 Cogitator wins') : L('Empate', 'Draw')} · {rec.score}
            </div>
            <div className="mb-3 text-sm text-slate-400">{rec.reason}</div>
            <FilmStats g={g} />
            {rec.verdict.circe && <div className="mb-1 text-sm text-red-200">Circe: «{rec.verdict.circe}»</div>}
            {rec.verdict.cogitador && <div className="mb-3 text-sm text-fuchsia-200">{L('El Cogitador', 'The Cogitator')}: «{rec.verdict.cogitador}»</div>}
            <div className="grid gap-2 text-left text-xs sm:grid-cols-2">
              {(['circe', 'cogitador'] as const).map((v) => (
                <div key={v} className="rounded-lg bg-black/30 p-2">
                  <b className={v === 'circe' ? 'text-red-300' : 'text-fuchsia-200'}>{v === 'circe' ? L('Circe aprende', 'Circe learned') : L('El Cogitador aprende', 'Cogitator learned')}</b>
                  <ul className="mt-1 list-disc pl-4 text-slate-300">{rec.lessons[v].length ? rec.lessons[v].map((l, i) => <li key={i}>{l}</li>) : <li>{L('(sin conexión con DeepSeek)', '(DeepSeek offline)')}</li>}</ul>
                </div>
              ))}
            </div>
            <div className="mt-4 flex justify-center gap-2">
              <button onClick={onAgain} className="rounded-lg bg-gradient-to-r from-red-700 to-fuchsia-800 px-4 py-2 font-bold hover:brightness-110">
                🎬 {L('Otra película', 'Another film')}
              </button>
              <button onClick={onMenu} className="rounded-lg bg-white/10 px-4 py-2 font-bold hover:bg-white/15">
                {L('Menú', 'Menu')}
              </button>
              <button onClick={onHome} className="rounded-lg bg-white/10 px-4 py-2 font-bold hover:bg-white/15">
                ← {L('Volver al inicio', 'Back to home')}
              </button>
            </div>
            {left !== null && (
              <div className="mt-2 text-xs text-slate-400">
                {L(`Volviendo al inicio en ${left} s`, `Returning home in ${left}s`)} ·{' '}
                <button onClick={() => setLeft(null)} className="underline hover:text-slate-200">
                  {L('quedarme a leer', 'stay to read')}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

const noop = () => {};

/** Paso que se resuelve en la Sala de Resolución. */
function isRoomStep(step: Step | null | undefined): boolean {
  return !!step?.roll && !step.pickPoint && !step.pickUnit && !step.free;
}

/** Qué enseña el tablero al salir de una tirada, y cuánto tiempo (más corto a más velocidad). */
function aftermathFx(st: Step, speed: Speed): BoardFx[] {
  const r = st.roll?.result;
  const c = r?.ctx;
  if (!r || !c) return [];
  const k = speed === 'cine' ? 1 : speed === 'rapida' ? 0.7 : 0.5;
  const key = Date.now();
  if (c.kind === 'attack') {
    if (r.damage > 0 || r.modelsKilled > 0) return [{ key, unit: c.defender, kind: 'hurt', damage: r.damage, kills: r.modelsKilled, ms: Math.round(1900 * k) }];
    return [{ key, unit: c.defender, kind: 'shield', ms: Math.round(1400 * k) }];
  }
  if (c.kind === 'charge') return [{ key, unit: r.success ? c.defender : c.attacker, kind: r.success ? 'charge' : 'nocharge', ms: Math.round(2000 * k) }];
  if (c.target && r.damage > 0) return [{ key, unit: c.target, kind: 'hurt', damage: r.damage, kills: r.modelsKilled, ms: Math.round(1900 * k) }];
  return [];
}

/** Pantalla que explica una estratagema en el momento en que alguien la usa. */
function StratScreen({ e, g, speed, onClose }: { e: NonNullable<Game['stratLog']>[number]; g: Game; speed: Speed; onClose: () => void }) {
  const card = stratCard(e.key, e.side);
  const film = !!g.cfg.film;
  const who = e.side === 'P' ? (film ? 'Circe' : g.cfg.duo?.length ? L('Circe y tú', 'Circe & you') : L('Tú', 'You')) : film ? L('El Cogitador', 'The Cogitator') : battle().commander.name;
  const red = e.side === 'P';
  const ms = speed === 'cine' ? 5200 : speed === 'rapida' ? 3400 : 2000;
  const [leaving, setLeaving] = useOverlayTimer(ms, onClose);
  useEffect(() => {
    sfx.chant();
  }, [e]);
  return (
    <div className={`fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-6 backdrop-blur-sm ${leaving ? 'rr-leave' : ''}`} onClick={() => setLeaving(true)}>
      <div
        key={e.n}
        className={`st-card relative w-full max-w-2xl overflow-hidden rounded-2xl border-2 p-7 shadow-2xl ${red ? 'border-red-500/70 bg-gradient-to-b from-[#2a0b0e] to-[#120607] shadow-red-900/50' : 'border-sky-400/70 bg-gradient-to-b from-[#0b1a2e] to-[#060b14] shadow-sky-900/50'}`}
      >
        <div className={`st-shine pointer-events-none absolute inset-0 ${red ? 'bg-gradient-to-r from-transparent via-red-400/15 to-transparent' : 'bg-gradient-to-r from-transparent via-sky-300/15 to-transparent'}`} />
        <div className="relative flex items-start justify-between gap-4">
          <div>
            <div className={`font-display text-sm font-bold uppercase tracking-[0.35em] ${red ? 'text-red-300' : 'text-sky-300'}`}>📜 {L('Estratagema', 'Stratagem')} · {who}</div>
            <div className="mt-1 font-display text-5xl font-black uppercase leading-none tracking-wide text-white">{card.name}</div>
            {e.unit && g.units[e.unit] && <div className={`mt-2 text-lg font-bold ${red ? 'text-red-200' : 'text-sky-200'}`}>{L('sobre', 'on')} {unitName(e.unit)}</div>}
          </div>
          <div className={`st-cost shrink-0 rounded-xl px-4 py-3 text-center ${red ? 'bg-red-600 text-white' : 'bg-sky-500 text-black'}`}>
            <div className="font-display text-4xl font-black leading-none">−{e.cp}</div>
            <div className="text-xs font-bold uppercase">{L('PM', 'CP')}</div>
          </div>
        </div>
        {card.timing && (
          <div className="relative mt-5">
            <div className="text-[11px] font-bold uppercase tracking-widest text-slate-400">{L('Cuándo', 'When')}</div>
            <div className="text-base text-slate-200">{card.timing}</div>
          </div>
        )}
        <div className="relative mt-3">
          <div className="text-[11px] font-bold uppercase tracking-widest text-slate-400">{L('Qué hace', 'Effect')}</div>
          <div className="text-xl font-semibold leading-snug text-white">{card.effect}</div>
        </div>
        <div className="relative mt-5 flex items-center justify-between text-sm text-slate-400">
          <span>
            {L('Ronda', 'Round')} {e.round} · {PHASE_NAME[e.phase]} · {L('le quedan', 'left:')} <b className="text-amber-300">{g.cp[e.side]} {L('PM', 'CP')}</b>
          </span>
          <button onClick={() => setLeaving(true)} className={`rounded-lg px-4 py-2 font-bold ${red ? 'bg-red-700 text-white hover:bg-red-600' : 'bg-sky-600 text-white hover:bg-sky-500'}`}>
            {L('Entendido', 'Got it')} ▶
          </button>
        </div>
        <div className={`st-timer absolute bottom-0 left-0 h-1 ${red ? 'bg-red-400' : 'bg-sky-300'}`} style={{ animationDuration: `${ms}ms` }} />
      </div>
    </div>
  );
}

type Shown = { kind: 'strat'; e: NonNullable<Game['stratLog']>[number] } | { kind: 'score'; list: Mi.Scored[] };

/** Se cierra sola tras `ms` (o con clic / espacio / Enter), con la animación de salida. */
function useOverlayTimer(ms: number, onClose: () => void): [boolean, (v: boolean) => void] {
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setLeaving(true), ms);
    return () => clearTimeout(t);
  }, [ms]);
  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(onClose, 380);
    return () => clearTimeout(t);
  }, [leaving, onClose]);
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (isTyping(ev)) return;
      if (ev.key !== ' ' && ev.key !== 'Enter' && ev.key !== 'Escape' && ev.key !== 'ArrowRight') return;
      ev.preventDefault();
      ev.stopImmediatePropagation();
      setLeaving(true);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
  return [leaving, setLeaving];
}

/** Cuándo se ha puntuado y por qué justo entonces (cambia según la misión y la carta). */
function scoreMoment(sc: Mi.Scored, g: Game, who: (s: 'P' | 'E') => string): { when: string; why: string } {
  const turnOf = sc.turn ? who(sc.turn) : '';
  const prim = Mi.PRIMARIES[g.ms.primary]?.name ?? L('la primaria', 'the Primary');
  switch (sc.at) {
    case 'mando':
      return {
        when: L(`Final de la Fase de Mando de ${turnOf} · ronda ${sc.round}`, `End of ${turnOf}'s Command Phase · round ${sc.round}`),
        why: L(`${prim} se puntúa al final de la Fase de Mando de cada jugador, a partir de la ronda 2: cuenta lo que controla en ese instante.`, `${prim} is scored at the end of each player's Command Phase from round 2 onwards: counts objectives held at that moment.`),
      };
    case 'mandoFinal':
      return {
        when: L(`Final del turno de ${turnOf} · ronda ${sc.round} (la última)`, `End of ${turnOf}'s turn · round ${sc.round} (final round)`),
        why: L('En la última ronda, quien juega segundo no puntúa la primaria en su Mando sino al terminar su turno, para que su último turno también cuente.', 'In the final round, the second player scores Primary at the end of their turn instead of Command Phase, so their final turn still counts.'),
      };
    case 'finTurnoRival':
      return {
        when: L(`Final del turno de ${turnOf} · ronda ${sc.round}`, `End of ${turnOf}'s turn · round ${sc.round}`),
        why:
          sc.kind === 'prim'
            ? L(`${prim} se puntúa también al acabar el turno del RIVAL: premia aguantar lo que tenías mientras el otro intentaba quitártelo.`, `${prim} also scores at the end of the ENEMY's turn: rewards holding territory while your opponent tried to take it.`)
            : L(`Esta carta se comprueba al final de los turnos del rival, no solo de los propios: se ha cumplido durante el turno de ${turnOf}.`, `This card checks at the end of enemy turns as well: it was fulfilled during ${turnOf}'s turn.`),
      };
    case 'finRonda':
      return {
        when: L(`Final de la ronda ${sc.round}`, `End of round ${sc.round}`),
        why: L('Se puntúa una vez por ronda, cuando ya han jugado los dos: compara lo que ha destruido cada uno en la ronda.', 'Scored once per round after both players have acted: compares units destroyed by each side that round.'),
      };
    case 'accion':
      return {
        when: L(`Fase de Disparo de ${turnOf} · ronda ${sc.round}`, `${turnOf}'s Shooting Phase · round ${sc.round}`),
        why: L('Es una acción que puntúa al momento, en cuanto la unidad la hace (y por eso no dispara).', 'This action scores immediately as soon as the unit performs it (forfeiting shooting).'),
      };
    case 'accionFin':
      return {
        when: L(`Final del turno de ${turnOf} · ronda ${sc.round}`, `End of ${turnOf}'s turn · round ${sc.round}`),
        why: L('La acción se empezó antes y se completa ahora porque la unidad sigue viva y en su sitio.', 'The action began earlier and completes now because the unit survived in position.'),
      };
    case 'finTurno':
      return {
        when: L(`Final del turno de ${turnOf} · ronda ${sc.round}`, `End of ${turnOf}'s turn · round ${sc.round}`),
        why: sc.turn === sc.side ? L('Se comprueba al acabar su propio turno.', 'Checked at the end of its own turn.') : L('Esta carta se puede cumplir al final de cualquier turno, también el del rival.', "This card can be scored at the end of any turn, including the opponent's."),
      };
    default:
      return { when: `${L('Ronda', 'Round')} ${sc.round}`, why: '' };
  }
}

/** Pantalla que explica cada puntuación: qué carta, cómo, cuándo y por qué en ese momento. */
function ScoreScreen({ list, g, speed, onClose }: { list: Mi.Scored[]; g: Game; speed: Speed; onClose: () => void }) {
  const film = !!g.cfg.film;
  const who = (sd: 'P' | 'E') => (sd === 'P' ? (film ? 'Circe' : L('tu ejército', 'your army')) : film ? L('el Cogitador', 'the Cogitator') : battle().commander.name);
  const side = list[0].side;
  const red = side === 'P';
  const vp = list.reduce((a, x) => a + x.vp, 0);
  const last = list[list.length - 1];
  const total = last.total ?? g.vp;
  const m = scoreMoment(list[0], g, who);
  const ms = (speed === 'cine' ? 6500 : speed === 'rapida' ? 4200 : 2600) + (list.length - 1) * 1200;
  const [leaving, setLeaving] = useOverlayTimer(ms, onClose);
  useEffect(() => {
    sfx.chant();
  }, []);
  return (
    <div className={`fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-6 backdrop-blur-sm ${leaving ? 'rr-leave' : ''}`} onClick={() => setLeaving(true)}>
      <div className={`st-card relative w-full max-w-2xl overflow-hidden rounded-2xl border-2 p-7 shadow-2xl ${red ? 'border-red-500/70 bg-gradient-to-b from-[#2a0b0e] to-[#120607] shadow-red-900/50' : 'border-sky-400/70 bg-gradient-to-b from-[#0b1a2e] to-[#060b14] shadow-sky-900/50'}`}>
        <div className={`st-shine pointer-events-none absolute inset-0 ${red ? 'bg-gradient-to-r from-transparent via-amber-300/15 to-transparent' : 'bg-gradient-to-r from-transparent via-sky-300/15 to-transparent'}`} />
        <div className="relative flex items-start justify-between gap-4">
          <div>
            <div className={`font-display text-sm font-bold uppercase tracking-[0.35em] ${red ? 'text-red-300' : 'text-sky-300'}`}>🏆 {L('Puntúa', 'Scored by')} {who(side)}</div>
            <div className="mt-1 font-display text-2xl font-bold uppercase leading-tight text-white">{m.when}</div>
          </div>
          <div className="st-cost shrink-0 rounded-xl bg-amber-400 px-4 py-3 text-center text-black">
            <div className="font-display text-5xl font-black leading-none">+{vp}</div>
            <div className="text-xs font-bold uppercase">{L('PV', 'VP')}</div>
          </div>
        </div>
        <div className="relative mt-5 space-y-3">
          {list.map((x, i) => {
            const [name, ...rest] = x.text.split(': ');
            return (
              <div key={x.n ?? i} className="st-row rounded-xl border border-white/10 bg-black/30 p-3" style={{ animationDelay: `${0.35 + i * 0.25}s` }}>
                <div className="flex items-baseline justify-between gap-3">
                  <div className="font-display text-xl font-bold uppercase text-white">
                    {name} <span className="text-xs font-normal normal-case text-slate-400">{x.kind === 'prim' ? L('misión primaria', 'primary mission') : L('secundaria', 'secondary')}</span>
                  </div>
                  <div className="font-display text-2xl font-black text-amber-300">+{x.vp}</div>
                </div>
                {rest.length > 0 && (
                  <div className="text-base text-slate-100">
                    <span className="text-[11px] font-bold uppercase tracking-widest text-slate-400">{L('Cómo', 'How')}: </span>
                    {rest.join(': ')}
                  </div>
                )}
                {x.rule && <div className="mt-1 text-sm italic text-slate-400">📜 {x.rule}</div>}
              </div>
            );
          })}
        </div>
        {m.why && (
          <div className="relative mt-3">
            <div className="text-[11px] font-bold uppercase tracking-widest text-slate-400">{L('Por qué ahora', 'Why now')}</div>
            <div className="text-base text-slate-200">{m.why}</div>
          </div>
        )}
        <div className="relative mt-5 flex items-center justify-between text-sm text-slate-300">
          <span>
            {L('Marcador', 'Score')}: <b className={red ? 'text-red-300' : 'text-slate-200'}>{film ? 'Circe' : L('Tú', 'You')} {total.P}</b> – <b className={red ? 'text-slate-200' : 'text-sky-300'}>{total.E} {film ? L('Cogitador', 'Cogitator') : L('rival', 'enemy')}</b>
          </span>
          <button onClick={() => setLeaving(true)} className={`rounded-lg px-4 py-2 font-bold ${red ? 'bg-red-700 text-white hover:bg-red-600' : 'bg-sky-600 text-white hover:bg-sky-500'}`}>
            {L('Entendido', 'Got it')} ▶
          </button>
        </div>
        <div className={`st-timer absolute bottom-0 left-0 h-1 ${red ? 'bg-amber-400' : 'bg-sky-300'}`} style={{ animationDuration: `${ms}ms` }} />
      </div>
    </div>
  );
}

/** Leyenda de las marcas de misión: qué está marcado, por qué carta, quién lo eligió y qué significa. */
function MarksLegend({ list, g }: { list: Mi.MissionMark[]; g: Game }) {
  const [open, setOpen] = useState(false);
  const film = !!g.cfg.film;
  const who = (s: Mi.MissionMark['chosenBy']) => (s === 'mision' ? L('la misión', 'the mission') : s === 'P' ? (film ? 'Circe' : L('tú', 'you')) : film ? L('el Cogitador', 'the Cogitator') : L('el rival', 'the enemy'));
  const name = (m: Mi.MissionMark) => (m.kind === 'unit' ? unitName(m.id) : Mi.objLabel(g, m.id, null));
  return (
    <div className="absolute bottom-2 left-2 z-10 max-w-xs rounded-lg border border-[#39ff14]/50 bg-black/80 text-[11px] shadow-lg shadow-[#39ff14]/10 backdrop-blur-sm" onClick={(e) => e.stopPropagation()}>
      <button onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between gap-3 px-3 py-1.5 font-display font-bold uppercase tracking-widest text-[#39ff14]">
        <span>◆ {L('Marcas de misión', 'Mission marks')} ({list.length}){!open && <span className="ml-2 font-sans text-[10px] font-normal normal-case tracking-normal text-slate-400">{L('clic para ver quién las eligió', 'click to see who chose them')}</span>}</span>
        <span>{open ? '▾' : '▸'}</span>
      </button>
      {open && (
        <div className="max-h-56 space-y-1.5 overflow-y-auto px-3 pb-2">
          {list.map((m, i) => (
            <div key={`${m.kind}${m.id}${m.tag}${i}`} className="border-t border-white/10 pt-1.5">
              <div className="text-slate-100">
                <b className="text-[#39ff14]">{m.tag}</b> · {name(m)}
              </div>
              <div className="text-slate-400">
                {m.card} · {L('eligió', 'chosen by')} <b className="text-slate-200">{who(m.chosenBy)}</b> · {m.why}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** 📊 Qué listas ganan: fichas y destacamentos de las películas con ejércitos del creador (mínimo 2 partidas). */
function EstadisticaListas({ fs }: { fs: FilmRecord[] }) {
  const [abierta, setAbierta] = useState(false);
  const st = useMemo(() => estadisticaListas(fs), [fs]);
  if (!st.peliculas) return null;
  const fila = (x: { k: string; name: string; j: number; g: number; pct: number }) => (
    <div key={x.k} className="flex items-center gap-2">
      <span className="w-48 truncate text-slate-300" title={x.name}>
        {x.name}
      </span>
      <div className="h-1.5 flex-1 overflow-hidden rounded bg-white/10">
        <div className="h-full bg-gradient-to-r from-red-800 to-red-400" style={{ width: `${Math.round(x.pct * 100)}%` }} />
      </div>
      <span className="w-20 text-right font-mono text-slate-400">
        {Math.round(x.pct * 100)}% · {x.g}/{x.j}
      </span>
    </div>
  );
  const fichas = st.fichas.filter((x) => x.j >= 2);
  return (
    <div className="mb-1 rounded-lg border border-white/10 bg-black/20 p-1.5 text-xs">
      <button onClick={() => setAbierta(!abierta)} className="w-full text-left font-bold uppercase tracking-wider text-slate-300 hover:text-white">
        {abierta ? '▾' : '▸'} {L(`📊 Qué listas ganan (${st.peliculas} películas con listas propias)`, `📊 Which lists win (${st.peliculas} films with custom lists)`)}
      </button>
      {abierta && (
        <div className="mt-1 space-y-2">
          <div className="space-y-0.5">
            <div className="text-[10px] uppercase tracking-widest text-slate-500">{L('Destacamentos', 'Detachments')}</div>
            {st.destacamentos.map(fila)}
          </div>
          <div className="space-y-0.5">
            <div className="text-[10px] uppercase tracking-widest text-slate-500">{L('Fichas (al menos 2 partidas)', 'Datasheets (2+ games)')}</div>
            {fichas.length ? fichas.map(fila) : <div className="text-slate-500">{L('Aún pocas partidas por ficha.', 'Too few games per datasheet yet.')}</div>}
          </div>
        </div>
      )}
    </div>
  );
}
