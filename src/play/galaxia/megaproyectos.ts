// 🏗 Fase 6: megaproyectos y terraformación (cumbres del árbol del Tratado), y el sondeo automático de las naves científicas.
// Todo se paga turno a turno con el almacén del sector: si los convoyes no llegan, la obra se para.
import { bagText, galaxy, gstate, log, ownerOf, save, type GRes, type GState } from './estado';
import { x100 } from './escala';
import { buildersAt, eco, habitable, inhospito, isSurveyed } from './economia';
import { armada, findPath, fl, fleetById, SAFE_DANGER, type Fleet } from './flotas';
import { DEF_MAX, gu } from './guerra';
import { EFFECT_SOURCES } from './efectos';
import type { Efecto, Stat } from './tecnologia';
import type { Body } from './gen';

type Bag = Partial<Record<GRes, number>>;
const techs = (g: GState) => (g as GState & { emp?: { techs: string[] } }).emp?.techs ?? [];
const hasTech = (g: GState, id: string) => techs(g).includes(id);

// ───────── estado ─────────
export interface MegaState {
  dyson?: { sys: string; stage: number; prog: number; stalled?: string };
  relays: Record<string, { left: number }>; // left 0 = construido
  jumps: Record<string, string>; // flota → relé de destino (se resuelve al final del turno)
  terra: Record<string, { kind: TerraKind; prog: number; stalled?: string }>; // «sys:cuerpo» en curso
  done: Record<string, TerraKind[]>; // procesos terminados por cuerpo
  body: Record<string, { habit?: number; minerals?: number; water?: number }>; // cambios acumulados en cada cuerpo
  auto: string[]; // flotas científicas con sondeo automático
}
export function mega(g: GState): MegaState {
  const e = g as GState & { mega?: MegaState };
  e.mega ??= { relays: {}, jumps: {}, terra: {}, done: {}, body: {}, auto: [] };
  return e.mega;
}
const key = (sys: string, body: string) => `${sys}:${body}`;
const share = (b: Bag, n: number): Bag => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, Math.ceil((v ?? 0) / n)]));
/** Consumo de un turno de obra desde el almacén del sector (el oro, del tesoro). Devuelve lo que falta o null. */
function drawTurn(g: GState, sys: string, b: Bag): string | null {
  const st = sys === galaxy(g).home ? g.res : (eco(g).stock[sys] ??= {});
  const miss = Object.entries(b).filter(([k, v]) => ((k === 'oro' ? g.res : st)[k as GRes] ?? 0) < (v ?? 0));
  if (miss.length) return bagText(Object.fromEntries(miss.map(([k, v]) => [k, (v ?? 0) - ((k === 'oro' ? g.res : st)[k as GRes] ?? 0)])));
  for (const [k, v] of Object.entries(b)) {
    const bag = k === 'oro' ? g.res : st;
    bag[k as GRes] = (bag[k as GRes] ?? 0) - (v ?? 0);
  }
  return null;
}

// ───────── Esfera de Dyson Oscura ─────────
export const DYSON_STAGES: { name: string; cost: Bag; turns: number }[] = [
  { name: 'Colectores negros', cost: x100({ ceramita: 80, adamantium: 20 }), turns: 5 },
  { name: 'Anillos de captura', cost: x100({ ceramita: 100, adamantium: 30, diamantes: 5 }), turns: 6 },
  { name: 'Captadores de radiación', cost: x100({ adamantium: 40, diamantes: 10, materia: 10 }), turns: 6 },
  { name: 'Cierre de la esfera', cost: x100({ adamantium: 50, materia: 20, explosivos: 20 }), turns: 8 },
];
/** Lo que da la esfera según las etapas terminadas (los saltos grandes que el Tratado reserva a las obras únicas). */
export const dysonFx = (stage: number) => ({ sector: { industria: 10 * stage, extraccion: 5 * stage }, global: { conocimiento: 4 * stage, casco: 2 * stage, industria: stage >= 4 ? 10 : 0 } });
export function dysonBlock(g: GState, sys: string): string | null {
  if (!hasTech(g, 'proyecto_dyson_oscura')) return 'Investiga el Proyecto de la Esfera de Dyson Oscura (Megaproyectos, tier V).';
  if (mega(g).dyson) return 'Solo hay una esfera: ya está iniciada.';
  if (ownerOf(g, sys) !== 'anarquia') return 'Solo alrededor de la estrella de un sector tuyo.';
  return null;
}
export function startDyson(sys: string): string | null {
  const g = gstate();
  if (!g) return 'No hay cruzada.';
  const why = dysonBlock(g, sys);
  if (why) return why;
  mega(g).dyson = { sys, stage: 0, prog: 0 };
  log(g, 'sistema', `🏗 Se inicia la Esfera de Dyson Oscura alrededor de la estrella de ${galaxy(g).byId[sys].name}.`);
  save();
  return null;
}

// ───────── Relés de transporte ─────────
export const RELAY_COST: Bag = x100({ ceramita: 40, adamantium: 15, materia: 10 });
export const RELAY_TURNS = 4;
export const RELAY_MAX = 6;
export const JUMP_COST: Bag = x100({ materia: 2 });
export const relayReady = (g: GState, sys: string) => mega(g).relays[sys]?.left === 0 && ownerOf(g, sys) === 'anarquia';
export const readyRelays = (g: GState) => Object.keys(mega(g).relays).filter((s) => relayReady(g, s));
export function relayBlock(g: GState, sys: string): string | null {
  if (!hasTech(g, 'reles_transporte')) return 'Investiga los Relés de Transporte Interplanetarios (Megaproyectos, tier V).';
  if (ownerOf(g, sys) !== 'anarquia') return 'Solo en sectores tuyos.';
  if (mega(g).relays[sys]) return 'Ya hay un relé aquí.';
  if (Object.keys(mega(g).relays).length >= RELAY_MAX) return `Como mucho ${RELAY_MAX} relés.`;
  return null;
}
/** Se paga turno a turno desde el almacén del sector, con una nave de construcción en órbita. */
export function buildRelay(sys: string): string | null {
  const g = gstate();
  if (!g) return 'No hay cruzada.';
  const why = relayBlock(g, sys);
  if (why) return why;
  mega(g).relays[sys] = { left: RELAY_TURNS };
  log(g, 'sistema', `🏗 Obras de un relé de transporte en ${galaxy(g).byId[sys].name}.`);
  save();
  return null;
}
export function jumpBlock(g: GState, f: Fleet, to: string): string | null {
  if (f.prog || f.path.length) return 'La flota tiene que estar parada.';
  if (!relayReady(g, f.at)) return 'No está en un relé terminado.';
  if (!relayReady(g, to) || to === f.at) return 'El destino tiene que ser otro relé tuyo terminado.';
  const st = f.at === galaxy(g).home ? g.res : (eco(g).stock[f.at] ?? {});
  if ((st.materia ?? 0) < (JUMP_COST.materia ?? 0)) return `El salto quema ${bagText(JUMP_COST)} del almacén de este sector.`;
  return null;
}
export function relayJump(fleetId: string, to: string): string | null {
  const g = gstate();
  const f = g && fleetById(g, fleetId);
  if (!g || !f) return 'Esa flota ya no existe.';
  const why = jumpBlock(g, f, to);
  if (why) return why;
  drawTurn(g, f.at, JUMP_COST);
  mega(g).jumps[f.id] = to;
  save();
  return null;
}

// ───────── Terraformación ─────────
export type TerraKind = 'respirabilidad' | 'tectonica' | 'siembra' | 'bastion';
export const TERRA: Record<
  TerraKind,
  {
    name: string;
    sign: string;
    tech: string;
    text: string;
    cost: Bag;
    turns: number;
    gain: { habit?: number; minerals?: number; water?: number };
    fx: Partial<Record<Stat, number>>;
    ok: (b: Body) => string | null;
  }
> = {
  respirabilidad: {
    name: 'Respirabilidad atmosférica',
    sign: '🌬',
    tech: 'respirabilidad_basica',
    text: 'Filtra y sella la atmósfera: +30 de habitabilidad poco a poco. Un mundo inhóspito puede volverse habitable (y colonizable).',
    cost: x100({ agua: 40, ceramita: 30, materia: 5 }),
    turns: 8,
    gain: { habit: 30 },
    fx: {},
    ok: (b) => (inhospito(b) ? null : 'Solo en mundos inhóspitos.'),
  },
  tectonica: {
    name: 'Estabilización tectónica',
    sign: '🪨',
    tech: 'estabilizacion_tectonica',
    text: 'Calma la corteza: +20 de minerales en el planeta y +10 % de construcción en el sector al terminar.',
    cost: x100({ ceramita: 50, explosivos: 20, adamantium: 10 }),
    turns: 6,
    gain: { minerals: 20 },
    fx: { construccion: 10 },
    ok: (b) => (b.kind === 'planeta' ? null : 'Solo en planetas.'),
  },
  siembra: {
    name: 'Siembra biológica',
    sign: '🌿',
    tech: 'siembra_biologica',
    text: 'Ciclos de agua y biomasa: +15 de habitabilidad, +25 de agua y +15 % de cosechas en el sector al terminar.',
    cost: x100({ alimentos: 40, agua: 40, bienes: 10 }),
    turns: 6,
    gain: { habit: 15, water: 25 },
    fx: { agro: 15 },
    ok: (b) => (habitable(b) ? null : 'Solo en mundos habitables (respíralo antes).'),
  },
  bastion: {
    name: 'Mundo bastión',
    sign: '🏰',
    tech: 'bastion_fronterizo',
    text: 'Ciudades enterradas y graneros blindados: +20 % de estabilidad en el sector y un nivel más de búnkeres al terminar.',
    cost: x100({ ceramita: 60, armas: 20, explosivos: 20 }),
    turns: 6,
    gain: {},
    fx: { estabilidad: 20 },
    ok: (b) => (b.kind === 'planeta' ? null : 'Solo en planetas.'),
  },
};
export const TERRA_ORDER = Object.keys(TERRA) as TerraKind[];
export function terraBlock(g: GState, sys: string, b: Body, k: TerraKind): string | null {
  const d = TERRA[k];
  if (!hasTech(g, d.tech)) return 'Falta la tecnología (rama de Terraformación).';
  if (ownerOf(g, sys) !== 'anarquia') return 'Solo en sectores tuyos.';
  if (!isSurveyed(g, sys)) return 'Prospecta antes el sistema.';
  const m = mega(g);
  if (m.terra[key(sys, b.id)]) return 'Ya hay una terraformación en marcha en este mundo.';
  if ((m.done[key(sys, b.id)] ?? []).includes(k)) return 'Ya se hizo aquí.';
  return d.ok(b);
}
export function startTerra(sys: string, bodyId: string, k: TerraKind): string | null {
  const g = gstate();
  if (!g) return 'No hay cruzada.';
  const b = galaxy(g).byId[sys].bodies.find((x) => x.id === bodyId);
  if (!b) return 'No existe.';
  const why = terraBlock(g, sys, b, k);
  if (why) return why;
  mega(g).terra[key(sys, bodyId)] = { kind: k, prog: 0 };
  log(g, 'sistema', `🌱 ${TERRA[k].name}: comienza en ${b.name}.`);
  save();
  return null;
}

// ───────── sondeo automático ─────────
export const autoOk = (g: GState) => hasTech(g, 'sondeo_automatico');
export function toggleAuto(fleetId: string): string | null {
  const g = gstate();
  const f = g && fleetById(g, fleetId);
  if (!g || !f) return 'Esa flota ya no existe.';
  if (!autoOk(g)) return 'Investiga Espíritus Cartógrafos (Empíreo, tier IV, desde el turno 30).';
  if (!f.ships.cientifica) return 'Hace falta una nave científica.';
  const m = mega(g);
  m.auto = m.auto.includes(f.id) ? m.auto.filter((x) => x !== f.id) : [...m.auto, f.id];
  save();
  return null;
}
/** Antes de mover: cada flota científica automática ociosa toma rumbo al sistema sin prospectar más cercano. */
export function megaPreTurn(g: GState): string[] {
  const m = mega(g);
  if (!m.auto.length || !autoOk(g)) return [];
  const notes: string[] = [];
  const gal = galaxy(g);
  const taken = new Set<string>();
  for (const id of [...m.auto]) {
    const f = fleetById(g, id);
    if (!f || !f.ships.cientifica) {
      m.auto = m.auto.filter((x) => x !== id);
      continue;
    }
    if (f.prog || f.path.length) {
      if (f.path.length) taken.add(f.path[f.path.length - 1]);
      continue;
    }
    if (!isSurveyed(g, f.at)) continue; // se queda sondeando
    // búsqueda en anchura por rutas que su escolta (o la regla de convoy) aguanta
    const maxD = Math.max(SAFE_DANGER, armada(f));
    const seen = new Set([f.at]);
    let frontier = [f.at];
    let target: string | null = null;
    for (let depth = 0; depth < 8 && !target && frontier.length; depth++) {
      const next: string[] = [];
      for (const s of frontier)
        for (const l of gal.adj[s]) {
          if (l.kind === 'salto' || l.danger > maxD) continue;
          const o = l.a === s ? l.b : l.a;
          if (seen.has(o)) continue;
          seen.add(o);
          const own = ownerOf(g, o);
          if (!isSurveyed(g, o) && !taken.has(o) && (own === 'libre' || own === 'anarquia')) {
            target = o;
            break;
          }
          next.push(o);
        }
      frontier = next;
    }
    if (!target) continue;
    const path = findPath(g, f.at, target, f.mode, maxD);
    if (!path) continue;
    f.path = path;
    taken.add(target);
    notes.push(`🛰 La nave científica de ${f.name} pone rumbo sola a ${gal.byId[target].name} para sondearlo.`);
  }
  return notes;
}

// ───────── fin de turno ─────────
export function megaTurn(g: GState): string[] {
  const notes: string[] = [];
  const m = mega(g);
  const gal = galaxy(g);
  // saltos de relé
  for (const [id, to] of Object.entries(m.jumps)) {
    const f = fleetById(g, id);
    if (f && relayReady(g, to) && relayReady(g, f.at) && !f.prog) {
      notes.push(`⚡ La flota ${f.name} salta por los relés de ${gal.byId[f.at].name} a ${gal.byId[to].name}.`);
      f.at = to;
      f.path = [];
    }
  }
  m.jumps = {};
  // relés en obras (una nave de construcción en órbita, recursos del sector)
  for (const [sys, r] of Object.entries(m.relays)) {
    if (r.left <= 0) continue;
    if (ownerOf(g, sys) !== 'anarquia') {
      delete m.relays[sys];
      continue;
    }
    if (!buildersAt(g, sys)) continue;
    const miss = drawTurn(g, sys, share(RELAY_COST, RELAY_TURNS));
    if (miss) {
      notes.push(`🏗 El relé de ${gal.byId[sys].name} se para: faltan ${miss} en el almacén del sector.`);
      continue;
    }
    if (--r.left === 0) notes.push(`⚡ Relé de transporte terminado en ${gal.byId[sys].name}.`);
  }
  // esfera de Dyson
  const d = m.dyson;
  if (d && d.stage < DYSON_STAGES.length && ownerOf(g, d.sys) === 'anarquia') {
    const st = DYSON_STAGES[d.stage];
    if (!buildersAt(g, d.sys)) d.stalled = 'sin nave de construcción en órbita';
    else {
      const miss = drawTurn(g, d.sys, share(st.cost, st.turns));
      if (miss) {
        if (!d.stalled || d.stalled.startsWith('sin nave')) notes.push(`☀ La Esfera de Dyson se para: faltan ${miss} en el almacén de ${gal.byId[d.sys].name}. Llévalo con convoyes.`);
        d.stalled = miss;
      } else {
        d.stalled = undefined;
        if (++d.prog >= st.turns) {
          d.stage += 1;
          d.prog = 0;
          notes.push(`☀ Esfera de Dyson Oscura: etapa ${d.stage}/${DYSON_STAGES.length} (${st.name}) terminada en ${gal.byId[d.sys].name}.`);
          log(g, 'sistema', `☀ Esfera de Dyson: ${st.name} terminada.`);
        }
      }
    }
  }
  // terraformación: cambio gradual del mundo mientras dura
  for (const [k, t] of Object.entries(m.terra)) {
    const [sys, bid] = k.split(':');
    const def = TERRA[t.kind];
    if (ownerOf(g, sys) !== 'anarquia') {
      delete m.terra[k];
      continue;
    }
    const miss = drawTurn(g, sys, share(def.cost, def.turns));
    const b = gal.byId[sys].bodies.find((x) => x.id === bid);
    if (miss) {
      if (!t.stalled) notes.push(`🌱 ${def.name} en ${b?.name ?? sys} se para: faltan ${miss} en el almacén del sector.`);
      t.stalled = miss;
      continue;
    }
    t.stalled = undefined;
    t.prog += 1;
    const bd = (m.body[k] ??= {});
    for (const [f, v] of Object.entries(def.gain) as ['habit' | 'minerals' | 'water', number][]) bd[f] = (bd[f] ?? 0) + v / def.turns;
    if (t.prog >= def.turns) {
      delete m.terra[k];
      (m.done[k] ??= []).push(t.kind);
      if (t.kind === 'bastion') {
        const dd = (gu(g).def[sys] ??= {});
        dd.bunker = Math.min(DEF_MAX, (dd.bunker ?? 0) + 1);
      }
      notes.push(`🌱 ${def.name} completada en ${b?.name ?? sys}.${t.kind === 'respirabilidad' && b && habitable(b) ? ' ¡El mundo ya es habitable!' : ''}`);
      log(g, 'sistema', `🌱 ${def.name} completada en ${b?.name}.`);
    }
  }
  return notes;
}

// ───────── efectos sobre las estadísticas del árbol ─────────
EFFECT_SOURCES.push((g, stat, ctx) => {
  const m = (g as GState & { mega?: MegaState }).mega;
  if (!m) return [];
  const out: Efecto[] = [];
  const add = (v: number | undefined) => v && out.push({ stat, valor: v, modo: 'aditivo' });
  if (m.dyson && m.dyson.stage > 0 && ownerOf(g, m.dyson.sys) === 'anarquia') {
    const fx = dysonFx(m.dyson.stage);
    add((fx.global as Partial<Record<Stat, number>>)[stat]);
    if (ctx.sys === m.dyson.sys) add((fx.sector as Partial<Record<Stat, number>>)[stat]);
  }
  if (ctx.sys) for (const [k, list] of Object.entries(m.done)) if (k.startsWith(`${ctx.sys}:`)) for (const t of list) add(TERRA[t].fx[stat]);
  return out;
});

/** Para la Cogitadora y el informe. */
export function megaSnapshot(g: GState) {
  const m = mega(g);
  const gal = galaxy(g);
  return {
    esfera_dyson: m.dyson ? `${gal.byId[m.dyson.sys].name}: etapa ${m.dyson.stage}/${DYSON_STAGES.length}${m.dyson.stalled ? ` (parada: ${m.dyson.stalled})` : ''}` : null,
    reles: Object.entries(m.relays).map(([s, r]) => `${gal.byId[s].name}${r.left ? ` (obras ${r.left})` : ''}`),
    terraformacion: Object.entries(m.terra).map(([k, t]) => `${TERRA[t.kind].name} en ${gal.byId[k.split(':')[0]].name}`),
  };
}
