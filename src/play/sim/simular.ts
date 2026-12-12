// ⚔ Partida motor contra motor con dos listas, sin DeepSeek ni red: la usan la batería de equilibrio y el botón
// «Comprobar contra el Cogitador» del creador (este último dentro de un Web Worker, para no tocar el motor global
// de una batalla abierta).
import { DEFAULT_CONFIG } from '../battle';
import { Session } from '../session';
import type { Lista } from '../../data/catalogo/listas';

/** Las mismas reglas que una partida libre nueva (ver loadConfig en PlayMode.tsx). */
export const FLAGS_PARTIDA = { heavyInRuins: true, aiSecondaries: true, scouts: true, rerolls: true, modelRange: true, codex11: true, altDeploy: true, secFill: true, surrender: true, stickyCultists: true, termBolters: true, stratCheck: true, smStrats: true, missionMarks: true, legionHits: true, aiFull: true, tsfFull: true, bloodAny: true, bigGuns: true, chargeWrap: true, freeForm: true, aiSurrender: true, eFallback: true, engage2: true, smKit: true, deployGap: true, voxAgil: true, coverLOS: true, splitLeader: true, mesa90: true };

export interface ResultadoSim {
  seed: number;
  ganador: 'P' | 'E' | null;
  vp: { P: number; E: number };
  ronda: number;
  motivo: string;
  err: string;
}

/** Juega una partida entera: el bando P (Caos) con `listaP`, el E (Marines) con `listaE`. */
export function jugarSim(seed: number, listaP: Lista, listaE: Lista, formato: 1000 | 2000 | 3000): ResultadoSim {
  const cfg = { ...DEFAULT_CONFIG, ...FLAGS_PARTIDA, film: true, brain: 'deepseek', deploy: false, formato, mission: { ...DEFAULT_CONFIG.mission, secMode: 'tactical', primary: 'random', twist: 'none', challenger: false }, listaP, listaE };
  const s = new Session(seed, 'Prueba de lista', 'veterano', cfg as never);
  let err = '';
  for (let i = 0; i < 12000 && !s.done; i++) {
    const st = s.step as { aiAsk?: unknown } | null;
    if (!st) break;
    try {
      s.next(st.aiAsk ? 'motor' : undefined); // modo película: el motor decide por los dos bandos
    } catch (e) {
      err = String(e).slice(0, 160);
      break;
    }
  }
  const g = s.g;
  return { seed, ganador: (g.over?.winner as 'P' | 'E' | undefined) ?? null, vp: g.vp, ronda: g.round, motivo: (g.over?.reason ?? '').slice(0, 90), err };
}
