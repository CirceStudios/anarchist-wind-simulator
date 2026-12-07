// Registro de fuentes de efectos para el árbol tecnológico (sin importaciones: siempre está listo, rompa el ciclo quien lo rompa).
import type { GState } from './estado';
import type { Ctx, Efecto, Stat } from './tecnologia';

export const EFFECT_SOURCES: ((g: GState, stat: Stat, ctx: Ctx) => Efecto[])[] = [];
