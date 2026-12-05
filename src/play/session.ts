// Sesión de partida libre con deshacer.
// La partida es determinista: dados con semilla + lista de decisiones del jugador.
// Deshacer = reconstruir la partida desde cero repitiendo todo menos la última decisión.
import { Answer, Flow, gameLoop, runAction, Step } from './flow';
import { Difficulty, Game, newGame } from './game';

export type Input =
  | { k: 'next'; a?: Answer; cp: boolean } // cp = punto de control (una decisión tuya)
  | { k: 'action'; unit: string; action: string };

const isCheckpoint = (i: Input) => i.k === 'action' || i.cp;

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

export class Session {
  readonly g: Game;
  step: Step | null = null;
  done = false;
  readonly log: Input[] = [];
  private main: Flow;
  private mainStep: Step | null = null;
  private action: Flow | null = null;
  private rng: () => number;

  constructor(
    readonly seed: number,
    readonly mission: string,
    readonly difficulty: Difficulty
  ) {
    this.rng = mulberry32(seed);
    this.g = this.run(() => newGame(mission, difficulty));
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
    this.run(() => this.advanceFlow(a));
  }

  startAction(unit: string, action: string) {
    if (this.action || this.done) return;
    this.log.push({ k: 'action', unit, action });
    this.run(() => {
      this.action = runAction(this.g, unit, action);
      this.advanceFlow(undefined);
    });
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
    return Session.replay(this.seed, this.mission, this.difficulty, this.log.slice(0, i));
  }

  static replay(seed: number, mission: string, difficulty: Difficulty, log: Input[]): Session {
    const s = new Session(seed, mission, difficulty);
    for (const inp of log) {
      if (inp.k === 'next') s.next(inp.a, inp.cp);
      else s.startAction(inp.unit, inp.action);
    }
    return s;
  }

}
