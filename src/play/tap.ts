// Micrófonos del motor para el Archivo Táctico: avisan de cada jugada (disparo, carga, movimiento, estratagema…).
// Solo escuchan mientras el Archivo analiza una grabación (tap.on); en partida no hacen nada, y nunca tocan
// los dados ni el estado: las repeticiones siguen siendo idénticas.
import type { Game, Side } from './game';

export interface TapEvent {
  k: 'shoot' | 'melee' | 'move' | 'charge' | 'strat' | 'pact' | 'lost' | 'turnEnd' | 'deployed' | 'surrender';
  side: Side; // quién actúa (en 'lost', el bando de la unidad perdida)
  unit?: string;
  target?: string;
  p?: number; // probabilidad (cargas)
  ok?: boolean;
  dmg?: number;
  kills?: number;
  d?: number; // pulgadas movidas
  adv?: boolean;
  fb?: boolean;
  key?: string; // estratagema / pacto
  char?: boolean; // personaje (bajas)
  snap?: { id: string; x: number; y: number; reserve: boolean }[]; // posiciones (fin de turno / despliegue)
  cp?: number;
  held?: number; // objetivos controlados
}

export const tap: { on: ((g: Game, e: TapEvent) => void) | null } = { on: null };

export function emit(g: Game, e: TapEvent) {
  if (tap.on) tap.on(g, e);
}
