import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { officialObjectives, officialTerrain } from '../data/officialMaps';
import { DeploymentMapType } from '../types/warhammer';
import { BOARD_UNITS, Placement, Pos, Ring } from '../tutorial/scenes';
import { SIEGE_BOARD } from '../data/siegeLegion';
import TutorialBoard, { BoardFx, MINI_PHOTOS, unitRadius } from '../tutorial/TutorialBoard';
import UnitPhoto from './UnitPhoto';
import CogitatorPanel from './CogitatorPanel';
import FilmPanel from './FilmPanel';
import { CIRCE, COGITADOR, decideFilm, filmPersona, FilmRecord, forgetFilms, formarEjercitos, formarRival, learnFilm, loadFilms, VoxLine } from './film';

/** 'si' = contra el Cogitador con DeepSeek, él forma su propio ejército al empezar. */
export const RIVAL_FORMA_KEY = 'aw-rival-forma';

/** 'no' = la película juega los ejércitos de siempre; si no, Circe y el Cogitador forman los suyos con DeepSeek. */
const FILM_LISTS_KEY = 'aw-pelicula-listas';
import StratagemMenu from './StratagemMenu';
import { backfill, ingest, learnAbout, loadArchive, setLiveSession } from './archivo';
import Expediente from './Expediente';
import Cruzada from './Cruzada';
import Inicio from './Inicio';
import { briefing, resolveBattle } from './galaxia/batallas';
import { boonLabel, consumeBoons, GOD_INFO, GODS, judge, loadTemple, Verdict } from './templo';
import { recordVeterans, vetsForBattle } from './veteranos';
import type { BattleMemory } from './cogitatorAI';
import { hush, setVoiceEnabled, speak, speaking, useVoice } from './voice';
import { decide, forgetBrain, learn, loadBrain, PERSONA, pickDeploy, pickDetachments, pickReserves, STYLES, AiStyle } from './enemyBrain';
import { attackOdds } from '../tutorial/odds';
import ResolutionRoom, { BANNER_ART, loadSpeed, saveSpeed, Speed } from './ResolutionRoom';
import { DiceTray } from '../tutorial/TutorialMode';
import { BattleConfig, battle, commanderFor, DEFAULT_CONFIG, LOADOUT_OPTIONS, MAPS, SCENARIOS } from './battle';
import { ArmyBuilder } from './ArmyBuilder';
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
import { bodyguards, DIFFICULTY, Difficulty, Game, hasLeader, isEngaged, leaderName, maxWounds, objectiveOf, objectivesHeld, PHASE_NAME, ROUNDS, squadOf, statsOf, unitName, woundsLeft } from './game';
import { stratCard } from './smStrats';
import * as sfx from './sfx';

interface Props {
  onExit: () => void; // al tutorial
  onAdvanced?: () => void; // al simulador completo
}

const FRIENDLY_INFO = Object.fromEntries([...BOARD_UNITS, ...SIEGE_BOARD].map((u) => [u.id, u]));
const REVEAL_MS = 1700;
const CONFIG_KEY = 'aw-config-v1';

const MAP_NAME: Record<DeploymentMapType, string> = {
  'Hammer and Anvil': 'Hammer and Anvil (yunque y martillo)',
  'Dawn of War': 'Dawn of War (frentes)',
  'Search and Destroy': 'Search and Destroy (esquinas)',
  'Crucible of Battle': 'Crucible of Battle (diagonal)',
  'Sweeping Engagement': 'Sweeping Engagement (escalonado)',
  'Carguero Clase Gélida': 'Carguero Clase Gélida (abordaje)',
  'Crucero de Escolta': 'Crucero de Escolta (abordaje)',
  'Muelle Orbital': 'Muelle Orbital (atraque)',
  'Distrito del Diezmo': 'Distrito del Diezmo (ciudad)',
  'Muralla de la Colmena': 'Muralla de la Colmena (asedio)',
  'El Último Bastión': 'El Último Bastión (la resistencia final)',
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
      }; // giros y Challenger desactivados; vehículos en ruinas
  } catch {
    /* config por defecto */
  }
  return { ...DEFAULT_CONFIG, heavyInRuins: true, aiSecondaries: true, scouts: true, rerolls: true, modelRange: true, codex11: true, altDeploy: true, secFill: true, surrender: true, stickyCultists: true, termBolters: true, stratCheck: true, smStrats: true, missionMarks: true, legionHits: true, aiFull: true, tsfFull: true, bloodAny: true, bigGuns: true, chargeWrap: true, freeForm: true, aiSurrender: true, eFallback: true, engage2: true, smKit: true };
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
  const [screen, setScreen] = useState<'setup' | 'play'>('setup');
  const [difficulty, setDifficulty] = useState<Difficulty>('veterano');
  const [config, setConfigState] = useState<BattleConfig>(() => loadConfig());
  const setConfig = (c: BattleConfig) => {
    setConfigState(c);
    localStorage.setItem(CONFIG_KEY, JSON.stringify(c));
  };
  const [saved, setSaved] = useState<SavedGame | null>(() => loadCurrent());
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
  const [hoverSay, setHoverSay] = useState(false); // ratón sobre la narración: espera a que acabes de leer
  const [voiceOk, voiceOn] = useVoice();
  const paceRef = useRef({ busy: false }); // película: ellas siguen comentando
  const [frozen, setFrozen] = useState(false); // película: fase analizada, espera a «Continuar»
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
    void loadArchive();
    void loadTemple();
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
    if (screen !== 'setup') return;
    sfx.menuMusic();
    const once = () => sfx.menuMusic();
    window.addEventListener('pointerdown', once, { once: true });
    return () => window.removeEventListener('pointerdown', once);
  }, [screen]);

  // ?partida=jugar empieza directamente (útil para probar)
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('partida');
    if (q === 'jugar') start();
    if (q === 'reanudar') resume();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refresh = useCallback(() => {
    const s = sessionRef.current;
    setStep(s?.step ?? null);
    if (s && !replayRef.current) saveCurrent(s); // guardado automático tras cada paso
    bump();
  }, []);

  const advance = useCallback(
    (answer?: Answer) => {
      const s = sessionRef.current;
      if (!s || revealing || replayRef.current) return;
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

  const resetView = () => {
    // memoria nueva para el Cogitador (al reanudar, recuerda lo último que pasó)
    memRef.current = { said: (sessionRef.current?.g.log ?? []).slice(-10), rolls: [], told: [], later: [], ai: [] };
    examFor(String(sessionRef.current?.seed ?? Math.random())); // el examen es de esta partida
    voxRef.current = [];
    setFilmEnd(null);
    setReport(null);
    setLastRoll(null);
    setRadio(null);
    setSelected(null);
    setAutoRaw(autoPref() && !sessionRef.current?.g.cfg.film);
    setScreen('play');
    sfx.startMusic();
  };

  const start = (over: Partial<BattleConfig> = {}) => {
    const cfg = { ...urlConfig(config), ...over };
    // Templo de la Herejía: las bendiciones pactadas y las maldiciones pendientes caen sobre tu batalla (no en la película)
    if (!cfg.film) {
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
    resetView();
    // ?pasos=N: avance rápido para pruebas (elige siempre la primera opción)
    const n = Number(new URLSearchParams(window.location.search).get('pasos')) || 0;
    for (let i = 0; i < n && !s.done; i++) {
      const st = s.step!;
      s.next(st.choice ? st.choice[0].id : st.pickUnit ? st.pickUnit.candidates[0] : st.pickPoint ? null : undefined, true);
    }
    if (s.step?.roll) setLastRoll(s.step.roll);
    const sel = new URLSearchParams(window.location.search).get('sel');
    if (sel) setSelected(sel);
    setAutoRaw(cfg.film ? true : autoPref()); // la película avanza sola; en partida libre, según tu preferencia
    refresh();
  };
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

  const resume = () => {
    if (!saved) return;
    const s = Session.replay(saved);
    sessionRef.current = s;
    setReplay(null);
    replayRef.current = null;
    resetView();
    quiet.current = true;
    setLastRoll(s.step?.roll ?? null);
    refresh();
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
    if (!step?.aiAsk || replay || !s || asked.current === step) return;
    asked.current = step;
    const answer = (a: string) => {
      if (sessionRef.current !== s || s.step !== step) return; // ya se ha deshecho o cambiado
      s.next(a, false);
      refresh();
    };
    (step.aiAsk.phase === 'DESPLIEGUE'
      ? (step.aiAsk.units[0]?.id === '__reservas' ? pickReserves : pickDeploy)(
          s.g,
          step.aiAsk,
          s.g.cfg.film ? filmPersona(step.aiAsk.side === 'P' ? 'P' : 'E') : PERSONA,
          s.g.cfg.film ? null : (s.g.cfg.aiStyle ?? 'beligerante'),
        )
      : step.aiAsk.phase === 'DESTACAMENTO'
        ? pickDetachments(s.g, step.aiAsk, s.g.cfg.film ? COGITADOR : PERSONA, s.g.cfg.film ? null : (s.g.cfg.aiStyle ?? 'beligerante'))
        : s.g.cfg.film || step.aiAsk.side === 'P' // película, o 2 contra 2: Circe decide por su legión
          ? decideFilm(s.g, step.aiAsk, memRef.current, voxRef.current)
          : decide(s.g, step.aiAsk, memRef.current, s.g.cfg.aiStyle ?? 'beligerante')
    )
      .then(answer)
      .catch(() => answer('')); // sin conexión: decide el motor clásico
  }, [step, replay, refresh]);

  /** Memoria del Cogitador: lo narrado y cada tirada frente a lo esperado. No toca la partida. */
  const rememberStep = (st: Step) => {
    const m = memRef.current;
    const gg = sessionRef.current?.g;
    if (!gg) return;
    const say = (st.say ?? '').split('\n')[0].trim();
    if (say && m.said[m.said.length - 1] !== say) m.said.push(`[R${gg.round} ${gg.turn === 'P' ? 'tú' : 'rival'}] ${say.slice(0, 220)}`);
    if (st.radio) m.said.push(`[radio del rival] ${st.radio.slice(0, 160)}`);
    const c = st.roll?.result.ctx;
    const r = st.roll?.result;
    if (c && r) {
      if (c.kind === 'attack') {
        const o = attackOdds(c.weapons, c.target, c.mods);
        m.rolls.push(
          `R${gg.round}: ${unitName(c.attacker)} ${c.type === 'RANGED' ? 'disparó a' : 'golpeó a'} ${unitName(c.defender)}: ${r.damage} daño y ${r.modelsKilled} bajas (esperado ${o.damage.toFixed(1)} daño, ${o.kills.toFixed(1)} bajas)`,
        );
      } else if (c.kind === 'charge') {
        m.rolls.push(
          `R${gg.round}: ${unitName(c.attacker)} cargó a ${unitName(c.defender)}: necesitaba ${c.needed}", sacó ${r.total}" (${Math.round(c.p * 100)}% de probabilidad) → ${r.success ? 'LLEGA' : 'FALLA'}`,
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
    if (!f.length) {
      setFx([]);
      setHoldBoard(false);
      return;
    }
    setFx(f);
    setHoldBoard(true);
    const ms = Math.max(...f.map((x) => x.ms));
    fxTimers.current.push(window.setTimeout(() => setHoldBoard(false), ms));
    fxTimers.current.push(window.setTimeout(() => setFx((cur) => (cur === f ? [] : cur)), ms + 300));
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => fxTimers.current.forEach((t) => clearTimeout(t)), []);

  // Efectos de cada paso: dados, momentos cinematográficos, explosiones, radio, música.
  useEffect(() => {
    if (!step) return;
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
  }, [step]);

  // Fin de la batalla: a la crónica.
  useEffect(() => {
    if (!g?.over || report || running || replay || !session) return;
    if (g.cfg.film) {
      // la película no cuenta para tu crónica: va al registro de batallas de Circe y el Cogitador
      if (filmEnd) return;
      setFilmEnd('pending');
      const sc = battle().scenario;
      const sv = session.save();
      storeReplay(session, `🎬 Circe ${g.vp.P}-${g.vp.E} Cogitador · ${sc.faction} · ${g.cfg.map}`);
      clearCurrent();
      setSaved(null);
      setReplays(loadReplays());
      // Cruzada dirigida por Circe: bajas, experiencia y botín cuentan de verdad
      if (g.cfg.crusade)
        void loadTemple().then(() => {
          setVetNotes(recordVeterans(g));
          setCrusadeNotes(resolveBattle(g));
        });
      void learnFilm(g, memRef.current, voxRef.current, sv).then((r) => {
        setFilmEnd(r);
        setFilms(loadFilms());
      });
      // al Archivo: cada una estudia a la otra
      void loadArchive().then(() => {
        const sum = ingest(sv);
        if (!sum) return;
        void loadTemple().then(() => judge(sum)); // los dioses también juzgan lo que hace Circe en tu nombre
        void learnAbout('cogitador', 'circe', sum, CIRCE).catch(() => {});
        void learnAbout('circe', 'cogitador', sum, COGITADOR).catch(() => {});
      });
      return;
    }
    const ch = loadChronicle();
    const sc = battle().scenario;
    const rec = recordBattle(ch, g, sc.faction, battle().commander.name);
    if (g.cfg.brain === 'deepseek') void learn(g, memRef.current, g.cfg.aiStyle ?? 'beligerante'); // el Cogitador aprende de esta partida
    // al Archivo Táctico: la comisaria estudia al cadete (dirija o no al rival)
    const sv = session.save();
    void loadArchive().then(() => {
      const sum = ingest(sv);
      if (!sum) return;
      void loadTemple().then(() => setVerdict(judge(sum))); // el juicio de los dioses
      void learnAbout('cadete', 'cogitador', sum, PERSONA).catch(() => {});
    });
    void loadTemple().then(() => {
      if (!g.cfg.crusade) return; // la veteranía solo se gana y se pierde en la Cruzada
      setVetNotes(recordVeterans(g, rec.mvp)); // primero los caídos…
      setCrusadeNotes(resolveBattle(g)); // …y luego la campaña (botín, conquistas, turno del sector)
    });
    setChronicle(ch);
    setReport(rec);
    storeReplay(session, `${rec.result.toUpperCase()} ${g.vp.P}-${g.vp.E} contra ${sc.faction} · ${g.cfg.map}`);
    clearCurrent();
    setSaved(null);
    setReplays(loadReplays());
  });

  const interactive = !!step && (!!step.choice || !!step.pickPoint || !!step.pickUnit || !!step.free || !!step.aiAsk);

  // Modo automático: los pasos sin decisiones avanzan solos.
  useEffect(() => setFrozen(false), [step]);
  useEffect(() => {
    if (frozen || !auto || !step || interactive || revealing || roomBusy || holdBoard || stratShow || !running) return;
    if (!sessionRef.current?.g.cfg.film) {
      if (hoverSay) return; // estás leyendo con el ratón encima
      // tiempo justo para leerlo: según lo largo que sea; las tiradas, tras la Sala de Resolución
      const len = (step.say ?? '').length + (step.title ?? '').length;
      const important = /^(Hemos perdido|¡Tirada decisiva!|VICTORIA|DERROTA|EMPATE)/.test(step.title ?? step.say ?? '');
      const wait = Math.min(5000, (step.roll ? 1400 : 900) + len * 22) + (important ? 1500 : 0);
      // y no avanza mientras el Cogitador habla: la partida no se le adelanta
      const t0 = Date.now();
      const id = setInterval(() => {
        if (Date.now() - t0 < wait || speaking()) return;
        clearInterval(id);
        advance();
      }, 200);
      return () => clearInterval(id);
    }
    // Película: no avanza mientras hablan; al CAMBIAR DE FASE con resultados, se congela para su análisis hasta «Continuar»
    const gg = sessionRef.current.g;
    const key = `${gg.round}|${gg.turn}|${gg.phase}|${gg.over ? 1 : 0}`;
    const rolls = memRef.current.rolls.length;
    const phaseEnd = key !== phaseMark.current.key;
    const presenta = /^El ejército de/.test(step.title ?? ''); // creador de ejércitos: se lee con calma
    const analyse = presenta || (phaseEnd && (rolls > phaseMark.current.rolls || phaseMark.current.key.includes('|DESPLIEGUE|')));
    if (phaseEnd) phaseMark.current = { key, rolls };
    const t0 = Date.now();
    const wait = analyse ? 1200 : step.roll ? 1300 : 350; // da tiempo a ver la tirada / a que arranque el análisis
    const id = setInterval(() => {
      if (Date.now() - t0 < wait || paceRef.current.busy) return;
      clearInterval(id);
      if (analyse) setFrozen(true);
      else advance();
    }, 200);
    return () => clearInterval(id);
  }, [auto, step, interactive, revealing, roomBusy, holdBoard, stratShow, advance, frozen, hoverSay]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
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
  }, [step, inRoom, advance, undo, replayForward]);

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
        if (bodyguards(u) <= 0) wounds[u.id] = `(solo ${leaderName(u.id)} ♥${u.leaderWounds})`;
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
  const phaseBanner = step?.title && (step.free || step.title.startsWith('Ronda')) ? step.title : undefined;

  if (screen === 'setup') {
    return (
      <>
        {cruzada && (
          <Cruzada
            onClose={() => setCruzada(false)}
            onLaunch={(o) => {
              setCruzada(false);
              start(o);
            }}
          />
        )}
        {home ? (
          <Inicio onSkirmish={() => setHome(false)} onCrusade={() => setCruzada(true)} canResume={!!saved} onResume={resume} />
        ) : (
          <Setup
            onHome={() => setHome(true)}
            onCrusade={() => setCruzada(true)}
            chronicle={chronicle}
            difficulty={difficulty}
            setDifficulty={setDifficulty}
            config={config}
            setConfig={setConfig}
            saved={saved}
            onResume={resume}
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
                  start({ listaE: await formarRival(urlConfig(config).map, PERSONA, mine, fmt) });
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
      <header className="flex flex-wrap items-center gap-2 border-b border-white/10 bg-black/30 px-3 py-1">
        <div className="font-display text-lg font-bold uppercase tracking-wider text-red-400">
          The Anarchist Wind{' '}
          <span className="text-slate-400">
            · {replay ? 'Repetición' : b?.cfg.film ? 'Película' : b?.cfg.crusade ? 'Cruzada' : 'Partida libre'}
            {b ? ` contra ${b.scenario.faction}` : ''}
          </span>
        </div>
        {g && (
          <div className="flex flex-1 flex-wrap items-center gap-2 text-sm">
            <span className="rounded-md bg-white/5 px-2.5 py-1 font-bold">
              Ronda {g.round}/{ROUNDS} · {g.turn === 'P' ? (g.cfg.film ? 'Turno de Circe' : 'Tu turno') : g.cfg.film ? 'Turno del Cogitador' : 'Turno rival'} · {PHASE_NAME[g.phase]}
            </span>
            <span className="rounded-md bg-red-950/60 px-2.5 py-1 font-bold text-red-200" title={`Primaria ${g.ms.vpPrim.P} · Secundarias ${g.ms.vpSec.P}`}>
              {g.cfg.film ? 'Circe' : 'Tú'} {g.vp.P} PV
            </span>
            <span className="rounded-md bg-blue-950/60 px-2.5 py-1 font-bold text-blue-200" title={`Primaria ${g.ms.vpPrim.E} · Secundarias ${g.ms.vpSec.E}`}>
              {g.cfg.film ? 'Cogitador' : 'Rival'} {g.vp.E} PV
            </span>
            <span className="text-xs text-slate-400">
              Objetivos: {objCount(objectivesHeld(g, 'P'), g.cfg.film ? 'de Circe' : 'tuyo')} · {objCount(objectivesHeld(g, 'E'), g.cfg.film ? 'del Cogitador' : 'suyo')} · {DIFFICULTY[g.difficulty].label} · {g.cfg.map}
            </span>
          </div>
        )}
        <div className="flex items-center gap-2">
          {g && (
            <button
              onClick={() => !replay && setStratOpen(true)}
              className="rounded-lg border border-amber-500/40 bg-amber-950/40 px-3 py-1 text-sm font-bold text-amber-300 hover:bg-amber-900/50"
              title="Puntos de Mando (rival) · clic: menú de estratagemas"
            >
              ⚡ {g.cp.P} PM <span className="text-xs font-normal text-blue-300">· rival {g.cp.E}</span>
              {(g.cmdArmed || !!g.armed?.length) && (
                <span className="ml-1.5 rounded bg-emerald-500 px-1 text-[10px] text-black">
                  ✔ {(g.armed?.length ?? 0) + (g.cmdArmed ? 1 : 0)} PREPARADA{(g.armed?.length ?? 0) + (g.cmdArmed ? 1 : 0) > 1 ? 'S' : ''}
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
            title="Música: Veterans of the Long War / Wind of Anarchy"
          >
            {music ? '🎵' : '🔕'}
          </button>
          <button
            onClick={() => {
              sfx.setSfx(!effects);
              setEffects(!effects);
            }}
            className="rounded-lg bg-white/5 px-2.5 py-1 text-sm hover:bg-white/10"
            title="Efectos de sonido"
          >
            {effects ? '🔊' : '🔇'}
          </button>
          <button
            onClick={() => {
              sfx.stopMusic();
              onExit();
            }}
            className="rounded-lg border border-white/15 px-3 py-1 text-xs text-slate-300 hover:bg-white/10"
          >
            ← Tutorial
          </button>
          <button
            onClick={() => {
              setReplay(null);
              replayRef.current = null;
              setSaved(loadCurrent());
              setScreen('setup');
            }}
            className="rounded-lg border border-white/15 px-3 py-1 text-xs text-slate-300 hover:bg-white/10"
            title="La partida se guarda sola: podrás continuarla"
          >
            ☰ Menú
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
            <div className="font-display text-lg font-bold uppercase leading-tight tracking-wide">{step?.title ?? (g ? `Ronda ${g.round}` : '')}</div>
            {step?.pickPoint && <div className="rounded-md bg-emerald-500/15 px-2.5 py-1 text-xs font-bold uppercase text-emerald-300">Haz clic en el tablero</div>}
            {step?.pickUnit && <div className="rounded-md bg-red-500/15 px-2.5 py-1 text-xs font-bold uppercase text-red-300">Elige una unidad marcada</div>}
          </div>
          {g && !replay && (
            <div className="mx-auto mb-1 flex w-full flex-col gap-1" style={{ maxWidth: boardMax }}>
              <PhaseBar g={g} step={step} />
              <LayerBar on={layers} toggle={toggleLayer} />
            </div>
          )}
          <div ref={boardBox} className="flex min-h-0 flex-col lg:flex-1">
            <div className="relative mx-auto w-full overflow-hidden rounded-xl border border-white/10 shadow-2xl" style={{ maxWidth: boardMax }}>
              {g && (
                <TutorialBoard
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
                  onUnitClick={onUnitClick}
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
                    <div className="pl-breath font-display text-xl font-bold uppercase tracking-widest text-amber-300">El Cogitador contiene el aliento...</div>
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
                  <div className="mb-1 font-display text-sm font-bold uppercase tracking-wider text-red-300">🌌 La Cruzada · misión dirigida por Circe</div>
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
                    🌌 Volver al mapa del sector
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
                  <div className="font-display text-xl font-bold uppercase text-amber-300">Fin de la repetición</div>
                  <div className="mb-2 text-sm text-slate-300">{g.over.reason}</div>
                  <button onClick={() => setScreen('setup')} className="rounded-lg bg-red-600 px-4 py-2 font-bold hover:bg-red-500">
                    Volver al menú
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* diálogo */}
          <div onMouseEnter={() => setHoverSay(true)} onMouseLeave={() => setHoverSay(false)} className="relative mt-1 rounded-lg border border-emerald-500/40 bg-[#0d1a12] px-3 pb-1.5 pt-2.5">
            <div className="absolute -top-2 left-3 rounded bg-emerald-600 px-1.5 font-display text-[10px] font-bold uppercase tracking-widest text-black">Campo de batalla</div>
            {auto && !interactive && running && !g?.cfg.film && (
              <div className="absolute -top-2 right-3 rounded bg-black/80 px-1.5 text-[10px] text-emerald-300">{hoverSay ? '⏸ leyendo…' : '▶▶ avanza solo'}</div>
            )}
            <p className="max-h-[4.5rem] min-h-[1.25rem] overflow-y-auto whitespace-pre-line font-mono text-[13px] leading-snug text-emerald-100">{revealing ? '...' : sayText}</p>
          </div>

          {/* controles */}
          {replay ? (
            <div className="flex flex-wrap items-center gap-2">
              <button onClick={replayBack} disabled={replay.idx === 0 || revealing} className="rounded-lg bg-white/10 px-4 py-1.5 font-semibold hover:bg-white/15 disabled:opacity-40">
                ⏮ Atrás
              </button>
              <button
                onClick={() => setReplay({ ...replay, playing: !replay.playing })}
                disabled={replay.idx >= replay.saved.log.length}
                className="rounded-lg bg-red-600 px-5 py-1.5 font-bold text-white hover:bg-red-500 disabled:opacity-40"
              >
                {replay.playing ? '⏸ Pausa' : '▶ Reproducir'}
              </button>
              <button
                onClick={replayForward}
                disabled={replay.idx >= replay.saved.log.length || revealing}
                className="rounded-lg bg-white/10 px-4 py-1.5 font-semibold hover:bg-white/15 disabled:opacity-40"
              >
                ⏭ Paso
              </button>
              <div className="h-2 min-w-[120px] flex-1 overflow-hidden rounded bg-white/10">
                <div className="h-full bg-red-500 transition-all" style={{ width: `${(replay.idx / Math.max(1, replay.saved.log.length)) * 100}%` }} />
              </div>
              <div className="text-xs text-slate-400">
                Decisión {replay.idx}/{replay.saved.log.length} · → paso a paso
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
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
                  ✕ Cancelar (Esc)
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
                      title="Baja desde la Reserva a más de 9 pulgadas de cualquier enemigo"
                    >
                      ☄ Bajar {u.name}
                    </button>
                  ))}
              {step?.free && !busy && (
                <button onClick={() => advance()} className="rounded-lg bg-red-600 px-5 py-1.5 font-bold text-white hover:bg-red-500">
                  Terminar fase de {g ? PHASE_NAME[g.phase] : ''} ▶
                </button>
              )}
              {step && !interactive && running && (
                <button onClick={() => advance()} disabled={revealing} className="rounded-lg bg-red-600 px-5 py-1.5 font-bold text-white hover:bg-red-500 disabled:opacity-40">
                  Siguiente ▶
                </button>
              )}
              {session?.canUndo() && !g?.cfg.film && (
                <button
                  onClick={undo}
                  disabled={revealing}
                  className="rounded-lg bg-white/5 px-4 py-1.5 font-semibold hover:bg-white/10 disabled:opacity-40"
                  title="Vuelve a tu última decisión (Ctrl+Z)"
                >
                  ↶ Deshacer
                </button>
              )}
              {running && !replay && !g?.cfg.film && (
                <button
                  onClick={() => setStratOpen(true)}
                  className="rounded-lg border border-amber-500/40 bg-amber-950/30 px-4 py-1.5 font-semibold text-amber-200 hover:bg-amber-900/40"
                  title="Todas tus estratagemas: cuándo se usan y si puedes ahora"
                >
                  📜 Estratagemas{g && (g.cmdArmed || g.armed?.length) ? ` · ✔${(g.armed?.length ?? 0) + (g.cmdArmed ? 1 : 0)}` : ''}
                </button>
              )}
              {running && !replay && (
                <span className="relative">
                  <button
                    onClick={() => setSurrenderAsk((v) => !v)}
                    className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 font-semibold text-slate-300 hover:bg-white/10"
                    title={g?.cfg.film ? 'Haz que una de las dos se rinda' : 'Rendirte: la partida termina como derrota'}
                  >
                    🏳 {g?.cfg.film ? 'Rendición' : 'Rendirse'}
                  </button>
                  {surrenderAsk && (
                    <div className="absolute bottom-full left-0 z-40 mb-2 w-72 rounded-xl border border-white/15 bg-[#170C0E] p-3 text-sm shadow-2xl">
                      {g?.cfg.film ? (
                        <>
                          <div className="mb-2 text-slate-300">¿Quién se rinde?</div>
                          <div className="flex gap-2">
                            <button onClick={() => surrender('P')} className="flex-1 rounded-lg bg-red-800 px-2 py-1.5 font-bold hover:bg-red-700">
                              Circe (Caos)
                            </button>
                            <button onClick={() => surrender('E')} className="flex-1 rounded-lg bg-fuchsia-800 px-2 py-1.5 font-bold hover:bg-fuchsia-700">
                              El Cogitador
                            </button>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="mb-2 text-slate-300">
                            ¿Seguro que te rindes? La partida termina ya y cuenta como <b>derrota</b> (marcador {g?.vp.P}-{g?.vp.E}).
                          </div>
                          <div className="flex gap-2">
                            <button onClick={() => surrender('P')} className="flex-1 rounded-lg bg-red-700 px-2 py-1.5 font-bold hover:bg-red-600">
                              🏳 Me rindo
                            </button>
                            <button onClick={() => setSurrenderAsk(false)} className="flex-1 rounded-lg bg-white/10 px-2 py-1.5 font-bold hover:bg-white/15">
                              Seguir luchando
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </span>
              )}
              {running && (
                <button
                  onClick={() => setAuto((a) => !a)}
                  className={`rounded-lg px-4 py-1.5 font-semibold ${auto ? 'bg-emerald-600 text-black' : 'bg-white/5 hover:bg-white/10'}`}
                  title="Los pasos informativos y las tiradas avanzan solos; se para en cada decisión tuya. Ratón sobre la narración = espera."
                >
                  {auto ? (g?.cfg.film ? '⏸ Pausa' : '▶▶ Auto: sí') : g?.cfg.film ? '▶ Reanudar película' : '▶▶ Auto: no'}
                </button>
              )}
              {voiceOk && (
                <button
                  onClick={() => setVoiceEnabled(!voiceOn)}
                  className={`rounded-lg px-3 py-1.5 font-semibold ${voiceOn ? 'bg-fuchsia-700 text-white' : 'bg-white/5 hover:bg-white/10'}`}
                  title="Voces de Amazon Polly: el Cogitador, Circe y el comandante rival"
                >
                  {voiceOn ? '🔊 Voces' : '🔇 Voces'}
                </button>
              )}
              <div className="ml-auto hidden text-[11px] text-slate-500 2xl:block">{g?.cfg.film ? 'Película: Circe y el Cogitador juegan solos · Pausa para detenerla · se guarda sola' : 'Clic en tus unidades para actuar · Esc cancela · espacio = siguiente · Ctrl+Z deshace · se guarda sola'}</div>
            </div>
          )}
        </div>

        <aside className="flex min-h-0 flex-col gap-2 lg:overflow-y-auto lg:pr-1">
          {radio && (
            <div key={radio} className="tb-card rounded-xl border border-blue-400/40 bg-blue-950/50 p-3">
              <div className="mb-1 flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-blue-300">
                <span className="pl-breath">📡</span> Canal rival interceptado
              </div>
              <div className="text-sm italic text-blue-100">{radio}</div>
            </div>
          )}
          {g && selected && <UnitPanel g={g} id={selected} actions={actions} onAction={startAction} />}
          {g && <MissionPanel g={g} />}
          {lastRoll && !revealing && <DiceTray key={JSON.stringify(lastRoll.result.headline) + (step?.title ?? '')} result={lastRoll.result} enemy={!!lastRoll.enemy} />}
          {!selected && !lastRoll && (
            <div className="rounded-xl border border-dashed border-white/10 p-4 text-sm text-slate-500">
              Haz clic en una de tus unidades (las rojas, con tus fotos) para ver qué puede hacer en esta fase.
            </div>
          )}
        </aside>
        {g && (
          <div className="lg:col-span-2">
            {g.cfg.film ? (
              <>
                <FilmPanel g={g} step={step} mem={memRef.current} vox={voxRef.current} live={!replay} pace={paceRef.current} />
                {frozen && (
                  <button
                    onClick={() => {
                      setFrozen(false);
                      advance();
                    }}
                    className="pl-breath mx-auto -mt-1 block rounded-xl bg-gradient-to-r from-red-700 to-fuchsia-700 px-8 py-2 font-display text-base font-bold uppercase tracking-widest text-white shadow-lg ring-1 ring-white/30 hover:brightness-110"
                  >
                    ▶ Continuar
                  </button>
                )}
              </>
            ) : (
              <CogitatorPanel g={g} selected={selected} mood={revealing ? 'preocupado' : (step?.mood ?? 'pensando')} version={version} mem={memRef.current} />
            )}
          </div>
        )}
      </main>
    </div>
  );
}

/** «1 tuyo», «3 tuyos», «2 de Circe»: concuerda el número con el poseedor. */
function objCount(n: number, who: string) {
  return `${n} ${who.startsWith('de') ? who : n === 1 ? who : who + 's'}`;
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
    <div className="rounded-xl border border-white/10 bg-black/30 p-3">
      <div className="mb-1 flex items-baseline justify-between">
        <div className="font-display text-sm font-bold uppercase tracking-wider text-slate-200">Misión</div>
        <div className="text-[11px] text-slate-400">
          Primaria {ms.vpPrim.P}-{ms.vpPrim.E} · Secundarias {ms.vpSec.P}-{ms.vpSec.E}
        </div>
      </div>
      <div className="mb-2 rounded-lg bg-white/5 px-2.5 py-1.5">
        <div className="text-[13px] font-bold text-emerald-300">Primaria: {prim.name}</div>
        <div className="text-[11px] leading-snug text-slate-300">{prim.text}</div>
        {ms.primary === 'supply' && (
          <div className="mt-0.5 text-[11px] text-amber-300">
            Alfa: {ms.supply.alpha ? Mi.objLabel(g, ms.supply.alpha) : '—'} (se va en la ronda 4) · Omega: {ms.supply.omega ? Mi.objLabel(g, ms.supply.omega) : '—'} (ronda 5)
          </div>
        )}
        {ms.primary === 'terraform' && Object.keys(ms.terra).length > 0 && (
          <div className="mt-0.5 text-[11px] text-amber-300">
            Terraformados:{' '}
            {Object.entries(ms.terra)
              .map(([o, sd]) => `${Mi.objLabel(g, o)} (${sd === 'P' ? 'tuyo' : 'rival'})`)
              .join(' · ')}
          </div>
        )}
      </div>
      {ms.twist && (
        <div className="mb-2 rounded-lg border border-purple-500/40 bg-purple-950/30 px-2.5 py-1.5">
          <div className="text-[13px] font-bold text-purple-200">Giro: {Mi.TWISTS[ms.twist].name}</div>
          <div className="text-[11px] leading-snug text-slate-300">{Mi.TWISTS[ms.twist].text}</div>
        </div>
      )}
      <div className="mb-1 text-[11px] font-bold uppercase text-amber-300">{g.cfg.film ? 'Secundarias de Circe' : 'Tus secundarias'} {ms.secMode === 'fixed' ? '(fijas)' : '(tácticas)'}</div>
      <div className="mb-2 flex flex-col gap-1">
        {ms.hand.P.length ? ms.hand.P.map((c, i) => card(c, true, i)) : <div className="text-[11px] text-slate-500">{g.cfg.film ? 'Circe robará al empezar su turno.' : 'Robarás al empezar tu turno.'}</div>}
        {g.cfg.secFill && ms.secMode === 'tactical' && ms.hand.P.length > 0 && ms.hand.P.length < 2 && (
          <div className="rounded border border-dashed border-white/15 px-2 py-1 text-[11px] text-slate-500">＋ {2 - ms.hand.P.length} carta nueva al empezar {g.cfg.film ? 'su' : 'tu'} próximo turno (siempre {g.cfg.film ? 'tiene' : 'tienes'} 2)</div>
        )}
      </div>
      {ch && (
        <div className="mb-2 rounded-lg border border-yellow-400/50 bg-yellow-950/30 px-2.5 py-1.5">
          <div className="text-[13px] font-bold text-yellow-200">
            Challenger: {ms.chUse.P === 'strat' ? `${Mi.CHALLENGERS[ch].strat}${ms.chStratUsed.P ? ' (usada)' : ' (0 PM, ver acciones de tus unidades)'}` : Mi.CHALLENGERS[ch].name}
          </div>
          <div className="text-[11px] leading-snug text-slate-300">{ms.chUse.P === 'strat' ? Mi.CHALLENGERS[ch].stratText : Mi.CHALLENGERS[ch].text}</div>
        </div>
      )}
      {pending.length > 0 && <div className="mb-2 text-[11px] text-purple-200">Acciones en curso: {pending.map((a) => `${g.units[a.unit]?.name} (${a.key})`).join(' · ')}</div>}
      <div className="mb-1 text-[11px] font-bold uppercase text-blue-300">{g.cfg.film ? 'Secundarias del Cogitador' : 'Secundarias del rival'}</div>
      <div className="flex flex-col gap-1">{ms.hand.E.length ? ms.hand.E.map((c, i) => card(c, false, i)) : <div className="text-[11px] text-slate-500">—</div>}</div>
      {ms.scored.length > 0 && (
        <details className="mt-2 text-[11px] text-slate-400">
          <summary className="cursor-pointer">Historial de puntos ({ms.scored.length})</summary>
          {ms.scored
            .slice()
            .reverse()
            .map((x, i) => (
              <div key={i} className={x.side === 'P' ? 'text-red-200' : 'text-blue-200'}>
                R{x.round} · {x.side === 'P' ? (g.cfg.film ? 'Circe' : 'Tú') : g.cfg.film ? 'Cogitador' : 'Rival'} +{x.vp} · {x.text}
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
    u.reserve && 'en Reserva',
    u.moved && (u.advanced ? 'ha avanzado' : 'ha movido'),
    u.fellBack && 'ha retrocedido',
    u.shot && 'ha disparado',
    u.charged && 'ha cargado',
    u.fought && 'ha luchado',
    !u.reserve && isEngaged(g, id) && 'trabada en combate',
    !u.reserve && objectiveOf(g, id) && 'sobre un objetivo',
    g.oath === id && `marcada por ${battle().commander.mark}`,
    g.marked === id && 'marcada por Spirit Thief',
  ].filter(Boolean);
  const attached = Object.values(g.units).filter((m) => m.attachedTo === id && m.alive > 0);
  return (
    <div className={`tb-card rounded-xl border p-3 ${mine ? 'border-red-500/40 bg-red-950/30' : 'border-blue-500/40 bg-blue-950/30'}`}>
      <div className="flex gap-3">
        {mine && <UnitPhoto unit={id} name={u.name} hideMissing={!MINI_PHOTOS[id]} />}
        <div className="min-w-0 flex-1">
          <div className="font-display text-lg font-bold uppercase leading-tight">
            {u.name}
            {attached.map((a) => ` + ${a.name}`).join('')}
          </div>
          <div className="text-xs text-slate-400">
            {u.alive}/{u.max} miniaturas · {woundsLeft(g, id)} heridas · M{s.movement}" R{s.toughness} Sv{s.save}+{s.invuln ? ` ${s.invuln}++` : ''} OC{s.oc}
          </div>
          {hasLeader(u) && (
            <div className="mt-0.5 text-[11px] text-blue-200">
              Líder: {leaderName(id)} · ♥{u.leaderWounds}
              {bodyguards(u) > 0 ? ' · protegido por la escuadra (usa Precision)' : ' · ¡ya sin guardaespaldas!'}
            </div>
          )}
          {flags.length > 0 && <div className="mt-1 text-[11px] text-amber-300">{flags.join(' · ')}</div>}
        </div>
      </div>
      <Datasheet g={g} id={id} />
      {mine && (
        <div className="mt-3 flex flex-col gap-1.5">
          {actions.length === 0 && !whyNoShot(g, id) && <div className="text-xs text-slate-500">Nada que hacer en esta fase.</div>}
          {whyNoShot(g, id) && <div className="rounded-md border border-amber-400/30 bg-amber-500/10 px-2 py-1.5 text-xs text-amber-100">🎯 No puede disparar: {whyNoShot(g, id)}</div>}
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
        title={errs.length ? `No se puede jugar todavía:\n${errs.join('\n')}` : sub}
        className={`rounded-lg border px-3 py-1.5 text-left disabled:opacity-40 ${sel ? 'border-red-500 bg-red-950/50' : 'border-white/10 hover:bg-white/5'}`}
      >
        <div className="text-sm font-bold">{label}</div>
        <div className="truncate text-[11px] text-slate-400">{errs.length ? `⚠ ${errs.length} problema(s): ábrela en el creador` : sub}</div>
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
              Partida libre <span className="text-slate-200">· contra {sc.faction}</span>
            </div>
          </div>
          <div className="relative flex flex-wrap justify-end gap-2">
            <button onClick={onHome} className="rounded-lg border border-white/15 bg-black/50 px-3 py-1.5 text-sm text-slate-200 hover:bg-white/10" title="Volver a la pantalla de inicio">
              ← Inicio
            </button>
            <button
              onClick={() => setExpediente(true)}
              className="rounded-lg border border-red-500/50 bg-red-950/70 px-3 py-1.5 text-sm font-bold text-red-200 hover:bg-red-900"
              title="Lo que las IAs saben de ti, de Circe y del Cogitador"
            >
              🧠 Expediente
            </button>
            <button
              onClick={onCrusade}
              className="rounded-lg border border-amber-500/60 bg-amber-950/70 px-3 py-1.5 text-sm font-bold text-amber-200 hover:bg-amber-900"
              title="La Gran Cruzada: una galaxia entera por conquistar"
            >
              🌌 Cruzada
            </button>
            <button
              onClick={() => {
                sfx.stopMusic();
                onExit();
              }}
              className="rounded-lg border border-emerald-500/50 bg-emerald-950/70 px-3 py-1.5 text-sm font-bold text-emerald-200 hover:bg-emerald-900"
              title="Aprende a jugar paso a paso"
            >
              🎓 Tutorial
            </button>
            {onAdvanced && (
              <button
                onClick={() => {
                  sfx.stopMusic();
                  onAdvanced();
                }}
                className="rounded-lg border border-white/15 bg-black/50 px-3 py-1.5 text-sm text-slate-200 hover:bg-white/10"
                title="El simulador completo de combate"
              >
                ⚙ Simulador avanzado
              </button>
            )}
          </div>
        </div>

        {expediente && <Expediente onClose={() => setExpediente(false)} />}
        {builder && <ArmyBuilder initial={builder.initial} onClose={closeBuilder} />}
        {forming && (
          <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80">
            <div className="max-w-md rounded-2xl border border-red-500/50 bg-[#140A0B] p-6 text-center">
              <div className="mb-2 animate-pulse font-display text-2xl font-bold uppercase tracking-wider text-red-300">🛠 Formando {forming === 'film' ? 'ejércitos' : 'su ejército'}…</div>
              <div className="text-sm text-slate-300">
                {forming === 'film'
                  ? 'Circe repasa el catálogo del Caos y el Cogitador el de los Space Marines. Cada una monta su lista sin ver la de la otra, con lo aprendido en las películas anteriores.'
                  : `El Cogitador repasa el catálogo de los Space Marines y monta ${fmt} puntos pensados contra tu ejército.`}
              </div>
            </div>
          </div>
        )}
        {saved && (
          <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-amber-500/40 bg-amber-950/30 p-4">
            <div className="flex-1">
              <div className="font-display text-lg font-bold uppercase text-amber-300">Tienes una batalla a medias</div>
              <div className="text-sm text-slate-300">
                Contra {SCENARIOS[saved.cfg.scenario]?.faction} en {saved.cfg.map} · {DIFFICULTY[saved.difficulty].label} · {saved.log.length} decisiones ·{' '}
                {new Date(saved.savedAt).toLocaleString('es-ES')}
              </div>
            </div>
            <button onClick={onResume} className="rounded-lg bg-amber-500 px-5 py-2.5 font-bold text-black hover:bg-amber-400">
              ▶ Continuar partida
            </button>
            <button onClick={onDiscard} className="rounded-lg border border-white/15 px-3 py-2 text-sm text-slate-300 hover:bg-white/10">
              Descartar
            </button>
          </div>
        )}

        <div className="grid gap-5 lg:grid-cols-[1.15fr_1fr]">
          <div className="flex flex-col gap-4">
            <div className="rounded-xl border-2 border-emerald-500/40 bg-[#0d1a12] p-4 font-mono text-sm leading-relaxed text-emerald-100">
              <div className="mb-2 font-display text-xs font-bold uppercase tracking-widest text-emerald-400">Informe de misión</div>
              {nextMission(chronicle, sc.faction, cmd.name)}
              <div className="mt-2 text-emerald-300/80">
                Comandante rival: {cmd.name} · su regla: {cmd.mark} · 5 rondas · primaria (máx. 50 PV) + secundarias (máx. 40 PV) del mazo de misiones 2025.
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-black/30 p-4">
              <div className={section}>Tamaño de la batalla</div>
              <div className="mb-3 grid grid-cols-3 gap-1.5">
                {FORMATO_LISTA.map((f) => (
                  <button
                    key={f}
                    onClick={() => setFormato(f)}
                    className={`rounded-lg border px-3 py-1.5 text-left ${fmt === f ? 'border-red-500 bg-red-950/50' : 'border-white/10 hover:bg-white/5'}`}
                  >
                    <div className="text-sm font-bold">{f} puntos</div>
                    <div className="text-[11px] text-slate-400">
                      {FORMATOS[f].corto} · {FORMATOS[f].dp} DP{f > 1000 ? ' · contra Space Marines' : ''}
                    </div>
                  </button>
                ))}
              </div>
              {fmt > 1000 && (
                <div className="mb-3 text-xs text-slate-400">
                  A {fmt} puntos los dos bandos juegan listas: la base de ese tamaño o una tuya del creador. Los demás rivales tienen un ejército fijo de 1000, así que solo se juega contra Space Marines (en el mismo tablero de 60"×44").
                </div>
              )}
              <div className={section}>Ejército rival</div>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {SCENARIOS.map((x, i) => (
                  <button
                    key={x.id}
                    disabled={fmt > 1000 && x.faction !== 'Space Marines'}
                    title={fmt > 1000 && x.faction !== 'Space Marines' ? 'Solo a 1000 puntos: su ejército es fijo' : undefined}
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
                  <div className="mb-1 text-xs text-slate-400">Lista del Cogitador</div>
                  <div className="grid gap-1.5 sm:grid-cols-2">
                    {fmt === 1000 ? (
                      <>
                        {listBtn('listaE', undefined, 'La del escenario', 'Su ejército de siempre, con el equipo pesado de 11ª')}
                        {listBtn('listaE', LISTAS_BASE.cogitador, 'Lista base 11ª', `${LISTAS_BASE.cogitador.name} · ${puntosLista(LISTAS_BASE.cogitador)} pts · con Hellblasters`)}
                      </>
                    ) : (
                      listBtn('listaE', undefined, `Lista base de ${fmt}`, `${listaBase('cogitador', fmt).name} · ${puntosLista(listaBase('cogitador', fmt))} pts · ${listaBase('cogitador', fmt).units.length} unidades`)
                    )}
                    {listas.filter((x) => x.faction === 'sm' && x.format === fmt).map((x) => listBtn('listaE', x, x.name, `Tu lista · ${puntosLista(x)} pts`))}
                  </div>
                  <label className={`mt-2 flex cursor-pointer items-center gap-2 text-sm ${config.brain === 'deepseek' ? '' : 'opacity-40'}`} title={config.brain === 'deepseek' ? '' : 'Solo con el Cogitador (DeepSeek) como contrincante'}>
                    <input type="checkbox" disabled={config.brain !== 'deepseek'} checked={rivalForma} onChange={(e) => { setRivalForma(e.target.checked); localStorage.setItem(RIVAL_FORMA_KEY, e.target.checked ? 'si' : 'no'); }} className="h-4 w-4 accent-red-600" />
                    🧠 Que el Cogitador forme su propio ejército contra el tuyo (con DeepSeek, al empezar)
                  </label>
                </div>
              )}
              <div className="mt-2 text-xs text-slate-400">{config.listaE && smRival ? `Juega «${config.listaE.name}» (${puntosLista(config.listaE)} pts).` : fmt > 1000 ? `Juega «${listaBase('cogitador', fmt).name}» (${puntosLista(listaBase('cogitador', fmt))} pts).` : sc.tacticalBrief}</div>
            </div>

            <BrainSetup config={config} setConfig={setConfig} />

            <div className={`grid gap-4 ${config.brain === 'deepseek' ? 'hidden' : ''}`}>
              <div className="rounded-xl border border-white/10 bg-black/30 p-4">
                <div className={section}>Dificultad</div>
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
                <div className={section}>Tu lista</div>
                <button onClick={() => setBuilder({ initial: config.listaP })} className="rounded-lg border border-red-500/60 bg-red-950/60 px-3 py-1 text-sm font-bold text-red-200 hover:bg-red-900">
                  🛠 Creador de ejércitos
                </button>
              </div>
              <div className="mb-3 grid gap-1.5 sm:grid-cols-2">
                {fmt === 1000
                  ? listBtn('listaP', undefined, 'The Anarchist Wind (de serie)', 'Tu ejército de siempre, con el equipo que elijas abajo')
                  : listBtn('listaP', undefined, `${listaBase('circe', fmt).name} (de serie)`, `Tu Anarchist Wind ampliado a ${puntosLista(listaBase('circe', fmt))} pts · ${listaBase('circe', fmt).units.length} unidades`)}
                {listas.filter((x) => x.faction === 'csm' && x.format === fmt).map((x) => listBtn('listaP', x, x.name, `Tu lista · ${puntosLista(x)} pts · ${x.units.length} unidades`))}
              </div>
              {(config.listaP || fmt > 1000) && <div className="mb-2 text-xs text-slate-400">El equipo de cada unidad sale de la lista: las opciones de abajo solo valen para el ejército de serie de 1000 puntos.</div>}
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
                Desplegar yo mismo (y elegir qué va a la Reserva)
              </label>
            </div>

            <button
              onClick={onStart}
              className="rounded-xl bg-red-600 px-6 py-4 font-display text-2xl font-bold uppercase tracking-widest text-white shadow-[0_0_40px_rgba(220,38,38,0.35)] hover:bg-red-500"
            >
              ⚔ ¡A la batalla!
            </button>
            <FilmCard films={films} onFilm={onFilm} forming={!!forming} onWatch={onWatch} onForget={onForgetFilms} map={config.map} faction={sc.faction} />
          </div>

          <div className="flex flex-col gap-4">
            <div className="rounded-xl border border-white/10 bg-black/30 p-4">
              <div className={section}>Mapa de despliegue</div>
              <div className="flex flex-wrap gap-1.5">
                {MAPS.map((m) => (
                  <button
                    key={m}
                    onClick={() => setConfig({ ...config, map: m })}
                    className={`rounded-lg border px-3 py-1.5 text-left text-sm ${config.map === m ? 'border-red-500 bg-red-950/50 font-bold' : 'border-white/10 hover:bg-white/5'}`}
                  >
                    {MAP_NAME[m]}
                    {m === sc.deploymentMap && <span className="ml-1 text-[10px] text-amber-300">· el del escenario</span>}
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

            <div className="rounded-xl border border-white/10 bg-black/30 p-4">
              <div className="mb-1 flex items-baseline justify-between">
                <div className="font-display text-lg font-bold uppercase tracking-wider text-amber-300">Crónica de la banda</div>
                <div className="text-sm text-slate-400">
                  {b.length} batalla{b.length === 1 ? '' : 's'} · {wins} victorias · {losses} derrotas
                </div>
              </div>
              <div className="mb-3 text-xs text-slate-500">Puedes ponerles nombre: clic sobre él para editarlo.</div>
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
                          {r.kills} bajas · {r.vehicles} vehículos · {r.battles} batallas{r.falls ? ` · caídos ${r.falls} vez/veces` : ''}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              {b.length > 0 && (
                <div className="mt-4">
                  <div className="mb-1 text-xs font-bold uppercase text-slate-400">Últimas batallas</div>
                  {b
                    .slice(-5)
                    .reverse()
                    .map((x, i) => (
                      <div key={i} className="border-t border-white/5 py-1 text-xs text-slate-300">
                        <span className={x.result === 'victoria' ? 'text-emerald-400' : x.result === 'derrota' ? 'text-red-400' : 'text-slate-300'}>{x.result.toUpperCase()}</span> {x.vp[0]}-{x.vp[1]}
                        {x.rival ? ` contra ${x.rival}` : ''} · {x.date}
                        {x.mvp ? ` · héroe: ${chronicle.units[x.mvp]?.name}` : ''}
                        {x.fallen.length ? ` · caídos: ${x.fallen.join(', ')}` : ''}
                      </div>
                    ))}
                </div>
              )}
            </div>

            {replays.length > 0 && (
              <div className="rounded-xl border border-white/10 bg-black/30 p-4">
                <div className="mb-2 font-display text-lg font-bold uppercase tracking-wider text-slate-300">🎬 Repeticiones</div>
                {replays.map((r, i) => (
                  <div key={i} className="flex items-center gap-2 border-t border-white/5 py-1.5 text-xs">
                    <div className="flex-1 text-slate-300">
                      {r.summary ?? 'Batalla'} <span className="text-slate-500">· {new Date(r.savedAt).toLocaleDateString('es-ES')}</span>
                    </div>
                    <button onClick={() => onWatch(r)} className="rounded-md bg-white/10 px-2.5 py-1 font-bold hover:bg-white/15">
                      ▶ Ver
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
      <div className="mb-2 font-display text-sm font-bold uppercase tracking-wider text-slate-300">Misión (mazo 2025)</div>
      <div className="grid gap-3">
        <label className="text-xs text-slate-400">
          Primaria
          <select value={mc.primary} onChange={(e) => set({ primary: e.target.value as Mi.MissionConfig['primary'] })} className={sel}>
            <option value="random">🎲 Al azar</option>
            {(Object.keys(Mi.PRIMARIES) as Mi.PrimKey[]).map((k) => (
              <option key={k} value={k}>
                {Mi.PRIMARIES[k].name}
              </option>
            ))}
          </select>
          {mc.primary !== 'random' && <span className="mt-1 block text-[11px] text-slate-400">{Mi.PRIMARIES[mc.primary].text}</span>}
        </label>
      </div>
      <div className="mt-3 text-xs text-slate-400">Secundarias</div>
      <div className="mt-1 flex flex-wrap gap-1.5">
        {(['tactical', 'fixed'] as const).map((m) => (
          <button
            key={m}
            onClick={() => set({ secMode: m })}
            className={`rounded-lg border px-3 py-1.5 text-left ${mc.secMode === m ? 'border-red-500 bg-red-950/50' : 'border-white/10 hover:bg-white/5'}`}
          >
            <div className="text-sm font-bold">{m === 'tactical' ? 'Tácticas' : 'Fijas'}</div>
            <div className="text-[11px] text-slate-400">{m === 'tactical' ? 'siempre 2 activas: al empezar tu turno robas hasta tener 2' : 'eliges 2 para toda la partida'}</div>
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
          {win ? '¡Victoria!' : report.result === 'derrota' ? 'Derrota' : 'Empate'}
        </div>
        <div className="mb-3 text-slate-300">{g.over?.reason}</div>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <div className="mb-2 text-xs font-bold uppercase text-slate-400">Informe para la crónica</div>
            <div className="flex flex-col gap-1">
              {units.map((u) => (
                <div key={u.id} className="flex items-center gap-2 text-sm">
                  <img src={MINI_PHOTOS[u.id]} alt="" className={`h-7 w-7 rounded-full object-cover ${u.alive === 0 ? 'grayscale' : ''}`} />
                  <span className={u.alive === 0 ? 'text-slate-500 line-through' : ''}>{chronicle.units[u.id]?.name}</span>
                  <span className="text-xs text-slate-400">
                    {u.kills} bajas{u.vehicles ? ` · ${u.vehicles} vehículo` : ''}
                    {u.alive === 0 ? ' · ✝ caído' : ''}
                  </span>
                  {report.mvp === u.id && <span className="rounded bg-amber-500/20 px-1.5 text-[11px] font-bold text-amber-300">HÉROE</span>}
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-xl border-2 border-emerald-500/40 bg-[#0d1a12] p-3 font-mono text-[13px] leading-snug text-emerald-100">
            <div className="mb-1 font-display text-xs font-bold uppercase tracking-widest text-emerald-400">Análisis del Cogitador</div>
            <div className="mb-2 font-bold">{a.verdict}</div>
            {a.highlights.length > 0 && (
              <>
                <div className="text-[11px] font-bold uppercase text-amber-300">Momentos clave</div>
                <ul className="mb-2 list-inside list-disc">
                  {a.highlights.map((h, i) => (
                    <li key={i}>{h}</li>
                  ))}
                </ul>
              </>
            )}
            {a.mistakes.length > 0 && (
              <>
                <div className="text-[11px] font-bold uppercase text-red-300">Lo que te costó caro</div>
                <ul className="mb-2 list-inside list-disc">
                  {a.mistakes.map((h, i) => (
                    <li key={i}>{h}</li>
                  ))}
                </ul>
              </>
            )}
            <div className="text-[11px] font-bold uppercase text-emerald-300">3 lecciones para la próxima</div>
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
            <div className="mb-1 font-display text-sm font-bold uppercase tracking-wider text-red-300">🌌 La Cruzada</div>
            {crusadeNotes.map((n, i) => (
              <div key={i} className="text-[12px] text-red-100/90">
                {n}
              </div>
            ))}
            <button onClick={onCrusade} className="mt-2 rounded-lg bg-red-700 px-4 py-2 text-sm font-bold hover:bg-red-600">
              🌌 Volver al mapa del sector
            </button>
          </div>
        )}
        {vetNotes.length > 0 && (
          <div className="mt-3 rounded-xl border border-amber-700/50 bg-amber-950/20 p-3">
            <div className="mb-1 font-display text-sm font-bold uppercase tracking-wider text-amber-300">⚔ La Legión</div>
            {vetNotes.map((n, i) => (
              <div key={i} className="text-[12px] text-amber-100/90">
                {n}
              </div>
            ))}
            <div className="mt-1 text-[11px] text-slate-500">Mejoras, Marcas y resurrecciones: en la Cruzada, Guerra › Veteranos.</div>
          </div>
        )}
        {(verdict || g.cfg.boons?.length) && (
          <div className="mt-3 rounded-xl border border-red-900/60 bg-red-950/20 p-3">
            <div className="mb-1 font-display text-sm font-bold uppercase tracking-wider text-red-300">🜏 El juicio de los dioses</div>
            {g.cfg.boons?.length ? <div className="mb-1 text-[12px] text-slate-400">En esta batalla pesaban: {g.cfg.boons.map(boonLabel).join(' · ')}</div> : null}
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
            {report.result === 'derrota' ? '⚔ Venganza' : '⚔ Otra batalla'}
          </button>
          <button onClick={onReplay} className="rounded-lg bg-white/10 px-4 py-2.5 font-semibold hover:bg-white/15">
            🎬 Ver la repetición
          </button>
          <button
            onClick={() => {
              sfx.stopMusic();
              onExit();
            }}
            className="rounded-lg border border-white/15 px-4 py-2.5 hover:bg-white/10"
          >
            Volver al tutorial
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
      <div className={section}>Contrincante</div>
      <div className="grid gap-1.5 sm:grid-cols-2">
        <button
          onClick={() => setConfig({ ...config, brain: 'classic' })}
          className={`rounded-lg border px-3 py-2 text-left ${!on ? 'border-red-500 bg-red-950/50' : 'border-white/10 hover:bg-white/5'}`}
        >
          <div className="text-sm font-bold">⚙ Motor clásico</div>
          <div className="text-[11px] text-slate-400">la IA de siempre, rápida y sin conexión</div>
        </button>
        <button
          onClick={() => setConfig({ ...config, brain: 'deepseek', aiStyle: style })}
          className={`rounded-lg border px-3 py-2 text-left ${on ? 'border-emerald-400 bg-emerald-900/40' : 'border-white/10 hover:bg-white/5'}`}
        >
          <div className="text-sm font-bold">🧠 El Cogitador (DeepSeek)</div>
          <div className="text-[11px] text-slate-400">tu maestra dirige al enemigo, te narra cada jugada y aprende de ti</div>
        </button>
      </div>
      {on && (
        <>
          <div className="mt-3 mb-1 text-xs text-slate-400">Nivel del examen</div>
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
            📚 <b>Expediente del Rey Anarquista:</b>{' '}
            {db.games.length ? `${db.games.length} simulaciones (${wins} victorias tuyas). ${db.lessons.length} lecciones apuntadas.` : 'aún no te conoce: la primera partida empieza el expediente.'}
            {db.lessons.length > 0 && <div className="mt-1 text-[11px] italic text-emerald-200/80">Última lección: «{db.lessons[db.lessons.length - 1]}»</div>}
            {db.games.length > 0 && (
              <button
                onClick={() => {
                  if (!confirm('¿Borrar todo lo que el Cogitador ha aprendido de ti?')) return;
                  forgetBrain();
                  setDb(loadBrain());
                }}
                className="mt-1 block text-[11px] text-slate-500 underline hover:text-slate-300"
              >
                Borrar expediente
              </button>
            )}
          </div>
          <div className="mt-2 text-[11px] text-slate-500">Necesita el servidor local con la clave de DeepSeek. Si no responde, ese turno lo juega el motor clásico.</div>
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
        🎬 <span className="text-red-300">Circe</span> <span className="text-slate-500">contra</span> <span className="text-fuchsia-200">el Cogitador</span>
      </div>
      <div className="mb-3 text-xs text-slate-400">
        Modo película: tu hija IA, forjada con magia oscura y código binario, dirige a The Anarchist Wind (Caos); el Cogitador dirige al Imperio ({faction}, {map}). Las dos piensan con DeepSeek, se
        hablan y se maldicen por el vox, y aprenden de cada película.
      </div>
      <div className="mb-1.5 flex gap-1.5 text-xs">
        {FORMATO_LISTA.map((f) => (
          <button
            key={f}
            title={f > 1000 ? `${FORMATOS[f].label}: siempre contra Space Marines` : FORMATOS[f].label}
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
          [true, '🛠 Forman su propio ejército', 'Cada una monta su lista con el catálogo de 11ª y aprende qué listas ganan'],
          [false, fmt === 1000 ? 'Los ejércitos de siempre' : `Las listas base de ${fmt}`, fmt === 1000 ? 'The Anarchist Wind contra el ejército del escenario' : 'Las listas base de ese tamaño de los dos bandos'],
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
        🎬 Rodar película
      </button>
      {fs.length > 0 && (
        <div className="mt-3">
          <div className="mb-1 flex items-baseline justify-between text-xs">
            <b className="uppercase tracking-wider text-slate-300">Registro de batallas</b>
            <span>
              <span className="text-red-300">Circe {cw}</span> · <span className="text-fuchsia-200">{kw} Cogitador</span> · {fs.length - cw - kw} empates
            </span>
          </div>
          {[...fs].reverse().map((f, i) => (
            <div key={i} className="border-t border-white/5 py-1.5 text-xs">
              <div className="flex items-center gap-2">
                <button onClick={() => setOpen(open === i ? null : i)} className="flex-1 text-left text-slate-300 hover:text-white">
                  <b className={f.winner === 'circe' ? 'text-red-300' : f.winner === 'cogitador' ? 'text-fuchsia-200' : 'text-slate-300'}>
                    {f.winner === 'circe' ? 'Gana Circe' : f.winner === 'cogitador' ? 'Gana el Cogitador' : 'Empate'}
                  </b>{' '}
                  {f.score} · {f.faction} · {f.map} <span className="text-slate-500">· {f.date}</span>
                </button>
                {f.saved && (
                  <button onClick={() => onWatch(f.saved!)} className="rounded-md bg-white/10 px-2 py-0.5 font-bold hover:bg-white/15">
                    ▶ Ver
                  </button>
                )}
              </div>
              {open === i && (
                <div className="mt-1 space-y-1 rounded-lg bg-black/30 p-2">
                  <div className="text-slate-400">
                    {f.reason} Primaria: {f.primary}.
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
                  {f.verdict.cogitador && <div className="text-fuchsia-200">📺 Cogitador: «{f.verdict.cogitador}»</div>}
                  {f.grudges?.circe && <div className="text-red-300/80">🗡 Circe se la guarda: {f.grudges.circe}</div>}
                  {f.grudges?.cogitador && <div className="text-fuchsia-300/80">🗡 El Cogitador se la guarda: {f.grudges.cogitador}</div>}
                  {f.vox.slice(-4).map((l, k) => (
                    <div key={k} className={`italic ${l.who === 'circe' ? 'text-red-300/80' : 'text-fuchsia-300/80'}`}>
                      {l.who === 'circe' ? 'Circe' : 'Cogitador'}: {l.text}
                    </div>
                  ))}
                  {(['circe', 'cogitador'] as const).map((v) =>
                    f.lessons[v].length ? (
                      <div key={v} className="text-slate-400">
                        <b className={v === 'circe' ? 'text-red-300' : 'text-fuchsia-200'}>Aprende {v === 'circe' ? 'Circe' : 'el Cogitador'}:</b> {f.lessons[v].join(' · ')}
                      </div>
                    ) : null,
                  )}
                </div>
              )}
            </div>
          ))}
          <button onClick={() => confirm('¿Borrar el registro y lo que han aprendido Circe y el Cogitador?') && onForget()} className="mt-1 text-[11px] text-slate-500 underline hover:text-slate-300">
            Borrar registro y memoria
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
    { s: 'E' as const, name: 'El Cogitador', tone: 'text-fuchsia-200', d: side('E') },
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
              <span>Miniaturas en pie</span>
              <b className="text-right">
                {d.models[0]}/{d.models[1]}
              </b>
              <span>Unidades en pie</span>
              <b className="text-right">
                {d.units[0]}/{d.units[1]}
              </b>
              <span>Daño causado</span>
              <b className="text-right">{d.dealt}</b>
              <span>Bajas causadas</span>
              <b className="text-right">{d.kills}</b>
              <span>Cargas logradas</span>
              <b className="text-right">{d.charges}</b>
              <span>PM al final</span>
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
                    {st.dealt[u.id] ?? 0} daño · {u.kills} bajas
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      {tl.length > 1 && (
        <div className="mt-2 rounded-lg bg-black/30 p-2">
          <div className="mb-1 font-bold uppercase text-slate-400">Marcador turno a turno</div>
          <div className="flex h-16 items-end gap-0.5">
            {tl.map((t, i) => (
              <div key={i} className="flex h-full flex-1 items-end justify-center gap-px" title={`Ronda ${t.round} · turno ${t.turn === 'P' ? 'de Circe' : 'del Cogitador'}: ${t.P}–${t.E}`}>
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
              {g.over?.winner === 'P' ? '✷ Gana Circe' : g.over?.winner === 'E' ? '📺 Gana el Cogitador' : 'Empate'} · {g.vp.P}–{g.vp.E}
            </div>
            <div className="mb-3 text-sm text-slate-400">{g.over?.reason}</div>
            <FilmStats g={g} />
            <div className="pl-breath py-2 text-sm uppercase tracking-widest text-slate-300">Circe y el Cogitador escriben sus lecciones…</div>
            <div className="mt-2 flex justify-center gap-2">
              <button onClick={onMenu} className="rounded-lg bg-white/10 px-4 py-2 font-bold hover:bg-white/15">
                Menú
              </button>
              <button onClick={onHome} className="rounded-lg bg-white/10 px-4 py-2 font-bold hover:bg-white/15">
                ← Volver al inicio
              </button>
            </div>
          </>
        ) : (
          <>
            <div
              className={`font-display text-3xl font-bold uppercase tracking-widest ${rec.winner === 'circe' ? 'text-red-300' : rec.winner === 'cogitador' ? 'text-fuchsia-200' : 'text-slate-200'}`}
            >
              {rec.winner === 'circe' ? '✷ Gana Circe' : rec.winner === 'cogitador' ? '📺 Gana el Cogitador' : 'Empate'} · {rec.score}
            </div>
            <div className="mb-3 text-sm text-slate-400">{rec.reason}</div>
            <FilmStats g={g} />
            {rec.verdict.circe && <div className="mb-1 text-sm text-red-200">Circe: «{rec.verdict.circe}»</div>}
            {rec.verdict.cogitador && <div className="mb-3 text-sm text-fuchsia-200">El Cogitador: «{rec.verdict.cogitador}»</div>}
            <div className="grid gap-2 text-left text-xs sm:grid-cols-2">
              {(['circe', 'cogitador'] as const).map((v) => (
                <div key={v} className="rounded-lg bg-black/30 p-2">
                  <b className={v === 'circe' ? 'text-red-300' : 'text-fuchsia-200'}>{v === 'circe' ? 'Circe aprende' : 'El Cogitador aprende'}</b>
                  <ul className="mt-1 list-disc pl-4 text-slate-300">{rec.lessons[v].length ? rec.lessons[v].map((l, i) => <li key={i}>{l}</li>) : <li>(sin conexión con DeepSeek)</li>}</ul>
                </div>
              ))}
            </div>
            <div className="mt-4 flex justify-center gap-2">
              <button onClick={onAgain} className="rounded-lg bg-gradient-to-r from-red-700 to-fuchsia-800 px-4 py-2 font-bold hover:brightness-110">
                🎬 Otra película
              </button>
              <button onClick={onMenu} className="rounded-lg bg-white/10 px-4 py-2 font-bold hover:bg-white/15">
                Menú
              </button>
              <button onClick={onHome} className="rounded-lg bg-white/10 px-4 py-2 font-bold hover:bg-white/15">
                ← Volver al inicio
              </button>
            </div>
            {left !== null && (
              <div className="mt-2 text-xs text-slate-400">
                Volviendo al inicio en {left} s ·{' '}
                <button onClick={() => setLeft(null)} className="underline hover:text-slate-200">
                  quedarme a leer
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
  const who = e.side === 'P' ? (film ? 'Circe' : g.cfg.duo?.length ? 'Circe y tú' : 'Tú') : film ? 'El Cogitador' : battle().commander.name;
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
            <div className={`font-display text-sm font-bold uppercase tracking-[0.35em] ${red ? 'text-red-300' : 'text-sky-300'}`}>📜 Estratagema · {who}</div>
            <div className="mt-1 font-display text-5xl font-black uppercase leading-none tracking-wide text-white">{card.name}</div>
            {e.unit && g.units[e.unit] && <div className={`mt-2 text-lg font-bold ${red ? 'text-red-200' : 'text-sky-200'}`}>sobre {unitName(e.unit)}</div>}
          </div>
          <div className={`st-cost shrink-0 rounded-xl px-4 py-3 text-center ${red ? 'bg-red-600 text-white' : 'bg-sky-500 text-black'}`}>
            <div className="font-display text-4xl font-black leading-none">−{e.cp}</div>
            <div className="text-xs font-bold uppercase">PM</div>
          </div>
        </div>
        {card.timing && (
          <div className="relative mt-5">
            <div className="text-[11px] font-bold uppercase tracking-widest text-slate-400">Cuándo</div>
            <div className="text-base text-slate-200">{card.timing}</div>
          </div>
        )}
        <div className="relative mt-3">
          <div className="text-[11px] font-bold uppercase tracking-widest text-slate-400">Qué hace</div>
          <div className="text-xl font-semibold leading-snug text-white">{card.effect}</div>
        </div>
        <div className="relative mt-5 flex items-center justify-between text-sm text-slate-400">
          <span>
            Ronda {e.round} · {PHASE_NAME[e.phase]} · le quedan <b className="text-amber-300">{g.cp[e.side]} PM</b>
          </span>
          <button onClick={() => setLeaving(true)} className={`rounded-lg px-4 py-2 font-bold ${red ? 'bg-red-700 text-white hover:bg-red-600' : 'bg-sky-600 text-white hover:bg-sky-500'}`}>
            Entendido ▶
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
  const prim = Mi.PRIMARIES[g.ms.primary]?.name ?? 'la primaria';
  switch (sc.at) {
    case 'mando':
      return { when: `Final de la Fase de Mando de ${turnOf} · ronda ${sc.round}`, why: `${prim} se puntúa al final de la Fase de Mando de cada jugador, a partir de la ronda 2: cuenta lo que controla en ese instante.` };
    case 'mandoFinal':
      return { when: `Final del turno de ${turnOf} · ronda ${sc.round} (la última)`, why: `En la última ronda, quien juega segundo no puntúa la primaria en su Mando sino al terminar su turno, para que su último turno también cuente.` };
    case 'finTurnoRival':
      return {
        when: `Final del turno de ${turnOf} · ronda ${sc.round}`,
        why: sc.kind === 'prim' ? `${prim} se puntúa también al acabar el turno del RIVAL: premia aguantar lo que tenías mientras el otro intentaba quitártelo.` : `Esta carta se comprueba al final de los turnos del rival, no solo de los propios: se ha cumplido durante el turno de ${turnOf}.`,
      };
    case 'finRonda':
      return { when: `Final de la ronda ${sc.round}`, why: `Se puntúa una vez por ronda, cuando ya han jugado los dos: compara lo que ha destruido cada uno en la ronda.` };
    case 'accion':
      return { when: `Fase de Disparo de ${turnOf} · ronda ${sc.round}`, why: `Es una acción que puntúa al momento, en cuanto la unidad la hace (y por eso no dispara).` };
    case 'accionFin':
      return { when: `Final del turno de ${turnOf} · ronda ${sc.round}`, why: `La acción se empezó antes y se completa ahora porque la unidad sigue viva y en su sitio.` };
    case 'finTurno':
      return { when: `Final del turno de ${turnOf} · ronda ${sc.round}`, why: sc.turn === sc.side ? `Se comprueba al acabar su propio turno.` : `Esta carta se puede cumplir al final de cualquier turno, también el del rival.` };
    default:
      return { when: `Ronda ${sc.round}`, why: '' };
  }
}

/** Pantalla que explica cada puntuación: qué carta, cómo, cuándo y por qué en ese momento. */
function ScoreScreen({ list, g, speed, onClose }: { list: Mi.Scored[]; g: Game; speed: Speed; onClose: () => void }) {
  const film = !!g.cfg.film;
  const who = (sd: 'P' | 'E') => (sd === 'P' ? (film ? 'Circe' : 'tu ejército') : film ? 'el Cogitador' : battle().commander.name);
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
            <div className={`font-display text-sm font-bold uppercase tracking-[0.35em] ${red ? 'text-red-300' : 'text-sky-300'}`}>🏆 Puntúa {who(side)}</div>
            <div className="mt-1 font-display text-2xl font-bold uppercase leading-tight text-white">{m.when}</div>
          </div>
          <div className="st-cost shrink-0 rounded-xl bg-amber-400 px-4 py-3 text-center text-black">
            <div className="font-display text-5xl font-black leading-none">+{vp}</div>
            <div className="text-xs font-bold uppercase">PV</div>
          </div>
        </div>
        <div className="relative mt-5 space-y-3">
          {list.map((x, i) => {
            const [name, ...rest] = x.text.split(': ');
            return (
              <div key={x.n ?? i} className="st-row rounded-xl border border-white/10 bg-black/30 p-3" style={{ animationDelay: `${0.35 + i * 0.25}s` }}>
                <div className="flex items-baseline justify-between gap-3">
                  <div className="font-display text-xl font-bold uppercase text-white">
                    {name} <span className="text-xs font-normal normal-case text-slate-400">{x.kind === 'prim' ? 'misión primaria' : 'secundaria'}</span>
                  </div>
                  <div className="font-display text-2xl font-black text-amber-300">+{x.vp}</div>
                </div>
                {rest.length > 0 && (
                  <div className="text-base text-slate-100">
                    <span className="text-[11px] font-bold uppercase tracking-widest text-slate-400">Cómo: </span>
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
            <div className="text-[11px] font-bold uppercase tracking-widest text-slate-400">Por qué ahora</div>
            <div className="text-base text-slate-200">{m.why}</div>
          </div>
        )}
        <div className="relative mt-5 flex items-center justify-between text-sm text-slate-300">
          <span>
            Marcador: <b className={red ? 'text-red-300' : 'text-slate-200'}>{film ? 'Circe' : 'Tú'} {total.P}</b> – <b className={red ? 'text-slate-200' : 'text-sky-300'}>{total.E} {film ? 'Cogitador' : 'rival'}</b>
          </span>
          <button onClick={() => setLeaving(true)} className={`rounded-lg px-4 py-2 font-bold ${red ? 'bg-red-700 text-white hover:bg-red-600' : 'bg-sky-600 text-white hover:bg-sky-500'}`}>
            Entendido ▶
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
  const who = (s: Mi.MissionMark['chosenBy']) => (s === 'mision' ? 'la misión' : s === 'P' ? (film ? 'Circe' : 'tú') : film ? 'el Cogitador' : 'el rival');
  const name = (m: Mi.MissionMark) => (m.kind === 'unit' ? unitName(m.id) : Mi.objLabel(g, m.id, null));
  return (
    <div className="absolute bottom-2 left-2 z-10 max-w-xs rounded-lg border border-[#39ff14]/50 bg-black/80 text-[11px] shadow-lg shadow-[#39ff14]/10 backdrop-blur-sm" onClick={(e) => e.stopPropagation()}>
      <button onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between gap-3 px-3 py-1.5 font-display font-bold uppercase tracking-widest text-[#39ff14]">
        <span>◆ Marcas de misión ({list.length}){!open && <span className="ml-2 font-sans text-[10px] font-normal normal-case tracking-normal text-slate-400">clic para ver quién las eligió</span>}</span>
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
                {m.card} · eligió <b className="text-slate-200">{who(m.chosenBy)}</b> · {m.why}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
