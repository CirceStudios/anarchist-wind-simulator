// ⚔ Batallas de la Gran Cruzada: lo que una batalla en el tablero cuenta en la galaxia (BattleConfig.crusade).
// Las misiones con batalla terrestre llegan en la fase E (asaltos, abordajes, defensas); hasta entonces no hay ninguna.
import type { Game } from '../game';
import { gstate } from './estado';

/** Texto de presentación de la batalla de la Cruzada (null: no es de la Cruzada o no hay misión). */
export function briefing(_map: string): string | null {
  return gstate() ? null : null;
}

/** Aplica el resultado de una batalla a la galaxia; devuelve las notas para el jugador. */
export function resolveBattle(_g: Game): string[] {
  return [];
}
