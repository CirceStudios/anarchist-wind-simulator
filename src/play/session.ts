// Sesión de partida libre con deshacer, guardado y repetición.
// La partida es determinista: dados con semilla + lista de decisiones del jugador.
// Deshacer = reconstruir la partida desde cero repitiendo todo menos la última decisión.
// Guardar = apuntar semilla + configuración + decisiones. Repetir = volver a jugarlas.
import { BattleConfig, DEFAULT_CONFIG } from './battle';
import { Answer, finale, Flow, gameLoop, runAction, Step, surrenderNow } from './flow';
import { Difficulty, Game, newGame, Side } from './game';

export type Input =
  | { k: 'next'; a?: Answer; cp: boolean } // cp = punto de control (una decisión tuya)
  | { k: 'action'; unit: string; action: string }
  | { k: 'surrender'; side: Side } // rendición (tuya, o en la película la que elijas)
  | { k: 'arm'; on: boolean; key?: string }; // estratagema preparada / retirada desde el menú (sin key: Command Re-roll)

const isCheckpoint = (i: Input) => i.k === 'action' || i.k === 'arm' || (i.k === 'next' && i.cp);

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface SavedGame {
  v: 3;
  seed: number;
  mission: string;
  difficulty: Difficulty;
  cfg: BattleConfig;
  log: Input[];
  savedAt: number;
  summary?: string; // "Victoria 35-20 contra Orks"
  times?: number[]; // cuándo se tomó cada decisión (ms), para el Archivo Táctico; no afecta a la partida
  undos?: number; // veces que se usó Deshacer
}

export class Session {
  readonly g: Game;
  step: Step | null = null;
  done = false;
  readonly log: Input[] = [];
  times: number[] = []; // marca de tiempo de cada entrada del registro (solo informativa)
  undos = 0;
  private replaying = false;
  private main: Flow;
  private mainStep: Step | null = null;
  private action: Flow | null = null;
  private rng: () => number;

  constructor(
    readonly seed: number,
    readonly mission: string,
    readonly difficulty: Difficulty,
    readonly cfg: BattleConfig = DEFAULT_CONFIG
  ) {
    this.rng = mulberry32(seed);
    this.g = this.run(() => newGame(cfg, mission, difficulty));
    this.main = gameLoop(this.g);
    this.run(() => this.advanceFlow(undefined));
  }

  /** Ejecuta código de la partida con los dados de la semilla (y no con los del resto de la página). */
  private run<T>(fn: () => T): T {
    const old = Math.random;
    Math.random = this.rng;
    try {
      return fn();
    } finally {
      Math.random = old;
    }
  }

  get busy() {
    return !!this.action;
  }

  /** Avanza el paso actual. `decision` marca un punto al que se puede volver con Deshacer. */
  next(a?: Answer, decision = false) {
    if (this.done) return;
    this.log.push({ k: 'next', a, cp: decision });
    this.stamp();
    this.run(() => this.advanceFlow(a));
  }

  startAction(unit: string, action: string) {
    if (this.action || this.done) return;
    this.log.push({ k: 'action', unit, action });
    this.stamp();
    this.run(() => {
      this.action = runAction(this.g, unit, action);
      this.advanceFlow(undefined);
    });
  }

  /** Rendición: la partida salta al final como derrota de ese bando (queda en el registro). */
  surrender(side: Side = 'P') {
    if (this.done || this.g.over) return;
    this.log.push({ k: 'surrender', side });
    this.stamp();
    this.run(() => {
      surrenderNow(this.g, side);
      this.action = null;
      this.main = finale(this.g);
      this.advanceFlow(undefined);
    });
  }

  /** Prepara (o retira) el Command Re-roll: se gasta en la próxima tirada fallida que pueda repetir. */
  arm(on: boolean, key?: string) {
    if (this.done) return;
    if (!key || key === 'reroll') {
      this.log.push({ k: 'arm', on });
      this.stamp();
      this.g.cmdArmed = on;
      return;
    }
    this.log.push({ k: 'arm', on, key });
    this.stamp();
    const rest = (this.g.armed ?? []).filter((k) => k !== key);
    this.g.armed = on ? [...rest, key] : rest;
  }

  private stamp() {
    if (!this.replaying) this.times.push(Date.now());
  }

  private advanceFlow(a: Answer) {
    if (this.action) {
      const r = this.action.next(a);
      if (!r.done) {
        this.step = r.value;
        return;
      }
      this.action = null;
      this.step = this.mainStep ? { ...this.mainStep } : null;
      return;
    }
    const r = this.main.next(a);
    if (r.done) {
      this.done = true;
      return;
    }
    this.mainStep = r.value;
    this.step = r.value;
  }

  canUndo(): boolean {
    return !this.g.over && this.log.some(isCheckpoint);
  }

  /** Nueva sesión idéntica pero sin la última decisión (ni los "Siguiente" que vinieron después). */
  undo(): Session {
    let i = this.log.length - 1;
    while (i >= 0 && !isCheckpoint(this.log[i])) i--;
    if (i < 0) return this;
    const out = Session.replay(this.save(), this.log.slice(0, i));
    out.undos = this.undos + 1;
    return out;
  }

  save(): SavedGame {
    return { v: 3, seed: this.seed, mission: this.mission, difficulty: this.difficulty, cfg: this.cfg, log: [...this.log], savedAt: Date.now(), times: this.times.slice(0, this.log.length), undos: this.undos };
  }

  /** Reconstruye una partida guardada (o sus primeras `log` decisiones). */
  static replay(s: SavedGame, log: Input[] = s.log): Session {
    const out = new Session(s.seed, s.mission, s.difficulty, s.cfg);
    out.replaying = true;
    out.times = (s.times ?? []).slice(0, log.length);
    out.undos = s.undos ?? 0;
    for (const inp of log) {
      if (inp.k === 'next') out.next(inp.a, inp.cp);
      else if (inp.k === 'arm') out.arm(inp.on, inp.key);
      else if (inp.k === 'surrender') out.surrender(inp.side);
      else out.startAction(inp.unit, inp.action);
    }
    out.replaying = false;
    return out;
  }
}

// ───────────── guardado en el navegador ─────────────

const CURRENT = 'aw-partida-v3';
const REPLAYS = 'aw-repeticiones-v3';
const MAX_REPLAYS = 8;
type Checkpoint = Pick<BattleConfig, 'crusade' | 'crusadeSlot'>;
const checkpointKey = (cfg?: Checkpoint) => cfg?.crusade ? `${CURRENT}:${cfg.crusadeSlot ?? 'principal'}:${cfg.crusade}` : CURRENT;
const matchesCheckpoint = (s: SavedGame, cfg?: Checkpoint) => s.cfg.crusade === cfg?.crusade &&
  (!s.cfg.crusadeSlot || s.cfg.crusadeSlot === cfg?.crusadeSlot);

export function saveCurrent(s: Session) {
  try {
    if (s.g.over && !s.cfg.crusade) clearCurrent(s.cfg);
    else localStorage.setItem(checkpointKey(s.cfg), JSON.stringify(s.save()));
    return true;
  } catch (error) {
    console.warn('[battle] checkpoint:', error);
    return false;
  }
}

function readCheckpoint(key: string): SavedGame | null {
  try {
    const raw = localStorage.getItem(key);
    const s = raw ? (JSON.parse(raw) as SavedGame) : null;
    return s?.v === 3 && s.cfg && Array.isArray(s.log) ? s : null;
  } catch (error) {
    console.warn('[battle] checkpoint read:', error);
    return null;
  }
}

export function loadCurrent(cfg?: Checkpoint): SavedGame | null {
  const current = readCheckpoint(checkpointKey(cfg)) ?? (cfg?.crusade ? readCheckpoint(CURRENT) : null);
  return current && matchesCheckpoint(current, cfg) ? current : null;
}

export function clearCurrent(cfg?: Checkpoint) {
  try {
    const legacy = readCheckpoint(CURRENT);
    if (legacy && matchesCheckpoint(legacy, cfg)) localStorage.removeItem(CURRENT);
    if (cfg?.crusade) localStorage.removeItem(checkpointKey(cfg));
  } catch (error) {
    console.warn('[battle] checkpoint removal:', error);
  }
}

export function loadReplays(): SavedGame[] {
  try {
    const list = JSON.parse(localStorage.getItem(REPLAYS) ?? '[]') as SavedGame[];
    return list.filter((s) => s.v === 3);
  } catch {
    return [];
  }
}

export function storeReplay(s: Session, summary: string) {
  try {
    const list = [{ ...s.save(), summary }, ...loadReplays()].slice(0, MAX_REPLAYS);
    localStorage.setItem(REPLAYS, JSON.stringify(list));
  } catch {
    /* ignorar */
  }
}
