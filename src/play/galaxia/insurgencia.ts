// ✊🏴 INSURGENCIA (Turbotecnología):
//  · 🏴 Guerrilla (Piedra Angular Doctrina Guerrillera, Guerra II): un mundo tuyo que cae en manos de un rival no se
//    rinde. Cada turno la resistencia desgasta la guarnición invasora (−1) y puede alzarse y echarlos (más fácil cuanto
//    menos guarnición quede). La llama se apaga a los 25 turnos.
//  · ✊ Revolución (Anarquía Galáctica, Gobierno III): cada 5 turnos, los sistemas libres sin piratas que lindan con
//    un sector tuyo de moral alta pueden unirse solos a la Anarquía.
// Azar propio por semilla, turno y sistema: no toca el de las flotas ni el de las batallas.
import { L } from '../../i18n';
import { galaxy, garrisonOf, log, ownerOf, refreshFog, type GState } from './estado';
import { moralOf } from './economia';
import { RIVALS, dip, type Rival } from './diplomacia';
import { unlocked } from './tecnologia';

export const GUERRILLA_TURNS = 25;
export const REVOLUTION_MORAL = 4; // moral del sector vecino para que el ejemplo cunda
interface Ins {
  prev: string[]; // tus sistemas al acabar el turno anterior
  lost: Record<string, number>; // sistema → turno en que cayó
}
const ins = (g: GState): Ins => ((g as GState & { ins?: Ins }).ins ??= { prev: [], lost: {} });
const roll = (g: GState, tag: string) => {
  let h = (g.seed ^ Math.imul(g.turn, 40503)) >>> 0;
  for (let i = 0; i < tag.length; i++) h = Math.imul(h ^ tag.charCodeAt(i), 2654435761) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
};
const other = (l: { a: string; b: string }, id: string) => (l.a === id ? l.b : l.a);
const isRival = (f: string): f is Rival => (RIVALS as string[]).includes(f);

/** Mundos tuyos ocupados por un rival donde la guerrilla sigue viva (para la interfaz). */
export const guerrillaOf = (g: GState) =>
  Object.entries(ins(g).lost)
    .filter(([sys, t]) => isRival(ownerOf(g, sys)) && g.turn - t < GUERRILLA_TURNS)
    .map(([sys]) => sys);

export function insurgenciaTurn(g: GState): string[] {
  const notes: string[] = [];
  const gal = galaxy(g);
  const s = ins(g);
  const mine = gal.systems.filter((x) => ownerOf(g, x.id) === 'anarquia').map((x) => x.id);
  // ¿qué mundos tuyos ha tomado un rival desde el turno pasado?
  for (const sys of s.prev) if (!mine.includes(sys) && isRival(ownerOf(g, sys))) s.lost[sys] = g.turn;
  for (const [sys, t] of Object.entries(s.lost)) if (!isRival(ownerOf(g, sys)) || g.turn - t >= GUERRILLA_TURNS) delete s.lost[sys];
  // 🏴 guerrilla
  if (unlocked(g, 'nuevo:guerrilla'))
    for (const sys of Object.keys(s.lost)) {
      const fac = ownerOf(g, sys) as Rival;
      const name = gal.byId[sys].name;
      const gar = garrisonOf(g, sys);
      if (roll(g, 'guer' + sys) < 0.35 / Math.max(1, gar)) {
        g.owner[sys] = 'anarquia';
        g.garrison[sys] = 0;
        delete s.lost[sys];
        mine.push(sys);
        refreshFog(g);
        dip(g).rel[fac].att = Math.max(-100, dip(g).rel[fac].att - 4);
        notes.push(L(`🏴 ¡La guerrilla de ${name} se alza y echa a los invasores! El sistema vuelve a la Anarquía.`, `🏴 ${name}'s guerrillas rise up and drive out the invaders! The system returns to the Anarchy.`));
        log(g, 'sistema', L(`🏴 La guerrilla libera ${name}.`, `🏴 Guerrillas liberate ${name}.`));
      } else if (gar > 1) {
        g.garrison[sys] = gar - 1;
        notes.push(L(`🏴 La guerrilla de ${name} desgasta a los ocupantes: guarnición ${gar} → ${gar - 1}.`, `🏴 ${name}'s guerrillas wear down the occupiers: garrison ${gar} → ${gar - 1}.`));
      }
    }
  // ✊ revolución
  if (unlocked(g, 'nuevo:revolucion') && g.turn % 5 === 0)
    for (const x of gal.systems) {
      if (ownerOf(g, x.id) !== 'libre' || garrisonOf(g, x.id) > 0) continue;
      const hero = gal.adj[x.id].map((l) => other(l, x.id)).find((n) => ownerOf(g, n) === 'anarquia' && moralOf(g, n) >= REVOLUTION_MORAL);
      if (!hero || roll(g, 'rev' + x.id) >= 0.3) continue;
      g.owner[x.id] = 'anarquia';
      mine.push(x.id);
      refreshFog(g);
      notes.push(L(`✊ Revolución en ${x.name}: el ejemplo de ${gal.byId[hero].name} cunde y el sistema se une solo a la Anarquía.`, `✊ Revolution in ${x.name}: ${gal.byId[hero].name}'s example spreads and the system joins the Anarchy of its own accord.`));
      log(g, 'sistema', L(`✊ ${x.name} se une a la Anarquía por revolución.`, `✊ ${x.name} joins the Anarchy through revolution.`));
    }
  s.prev = mine;
  return notes;
}
