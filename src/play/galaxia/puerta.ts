// 🌌 PUERTA DISFORME (Turbotecnología, Empíreo III): una flota parada en un sistema tuyo con centro de investigación
// disforme salta al instante a otro sistema tuyo que también lo tenga. La puerta se recarga en 5 turnos.
import { L } from '../../i18n';
import { galaxy, gstate, log, ownerOf, save, type GState } from './estado';
import { eco } from './economia';
import { fleetById, type Fleet } from './flotas';
import { lockReason } from './tecnologia';

export const GATE_COOLDOWN = 5;
const gate = (g: GState) => ((g as GState & { puerta?: { last?: number } }).puerta ??= {});
/** ¿Hay un laboratorio (centro de investigación disforme) en ese sistema? */
export const hasLab = (g: GState, sys: string) => Object.entries(eco(g).inst).some(([k, l]) => k.startsWith(`${sys}:`) && l.some((i) => i.k === 'laboratorio'));
/** Turnos que le faltan a la puerta para recargarse (0: lista). */
export const gateWait = (g: GState) => Math.max(0, (gate(g).last ?? -99) + GATE_COOLDOWN - g.turn);
/** Sistemas tuyos con laboratorio a los que se puede saltar desde aquí. */
export const gateTargets = (g: GState, from: string) => galaxy(g).systems.filter((s) => s.id !== from && ownerOf(g, s.id) === 'anarquia' && hasLab(g, s.id)).map((s) => s.id);

export function gateBlock(g: GState, f: Fleet, to?: string): string | null {
  const lock = lockReason(g, 'nuevo:puerta_disforme');
  if (lock) return lock;
  if (f.prog) return L('Está en mitad de una ruta.', 'It is mid-lane.');
  if (ownerOf(g, f.at) !== 'anarquia' || !hasLab(g, f.at)) return L('La flota tiene que estar en un sistema tuyo con centro de investigación disforme.', 'The fleet must be in one of your systems with a warp research hub.');
  const w = gateWait(g);
  if (w) return L(`La puerta se está recargando: ${w} turno${w > 1 ? 's' : ''}.`, `The gate is recharging: ${w} turn${w > 1 ? 's' : ''}.`);
  if (!gateTargets(g, f.at).length) return L('No hay otro sistema tuyo con centro de investigación disforme al que saltar.', 'No other system of yours has a warp research hub to jump to.');
  if (to !== undefined && !gateTargets(g, f.at).includes(to)) return L('El destino tiene que ser otro sistema tuyo con centro de investigación disforme.', 'The destination must be another of your systems with a warp research hub.');
  return null;
}
export function warpJump(id: string, to: string): string | null {
  const g = gstate();
  const f = g && fleetById(g, id);
  if (!g || !f) return L('Esa flota ya no existe.', 'That fleet no longer exists.');
  const why = gateBlock(g, f, to);
  if (why) return why;
  const from = f.at;
  f.at = to;
  f.path = [];
  f.prog = 0;
  f.wait = undefined;
  f.convoy = undefined;
  gate(g).last = g.turn;
  const gal = galaxy(g);
  log(g, 'flota', L(`🌌 ${f.name} cruza la Puerta Disforme: de ${gal.byId[from].name} a ${gal.byId[to].name} en un instante.`, `🌌 ${f.name} passes through the Warp Gate: from ${gal.byId[from].name} to ${gal.byId[to].name} in an instant.`));
  save();
  return null;
}
