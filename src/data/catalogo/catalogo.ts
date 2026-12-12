// Catálogo del creador de ejércitos: convierte las fichas leídas de Wahapedia (sm.ts, csm.ts, formato compacto de
// raw.ts) al modelo Ficha. Las rarezas de cada tanda de datos (nombres de arma con o sin perfil, máximos escritos de
// varias formas, vehículos sin peana) se resuelven aquí, en un solo sitio. `revisarCatalogo()` lista lo que no encaja.
import type { DiceExpr, WeaponAbility } from '../../types/warhammer';
import type { RawArma, RawFicha, RawOpcion } from './raw';
import type { WeaponProfile } from '../../types/warhammer';
import type { ArmaFicha, Eleccion, Faccion, Ficha, OpcionEquipo, Reparto, Rol } from './tipos';
import { SM_RAW } from './sm';
import { getLang } from '../../i18n';
import { CSM_RAW } from './csm';

const KNOWN: ReadonlySet<string> = new Set<WeaponAbility>([
  'ASSAULT', 'CLOSE_QUARTERS', 'HEAVY', 'RAPID_FIRE_1', 'RAPID_FIRE_2', 'RAPID_FIRE_6', 'BLAST', 'TORRENT', 'IGNORES_COVER',
  'IGNORES_HIT_MODS', 'INDIRECT_FIRE', 'LETHAL_HITS', 'SUSTAINED_HITS_1', 'DEVASTATING_WOUNDS', 'PRECISION', 'HAZARDOUS',
  'MELTA_2', 'LANCE', 'EXTRA_ATTACKS', 'TWIN_LINKED', 'PSYCHIC', 'ANTI_VEHICLE_2', 'ANTI_VEHICLE_3', 'ANTI_INFANTRY_4',
  'SUSTAINED_HITS_2', 'RAPID_FIRE_4', 'ANTI_FLY_2', 'ONE_SHOT', 'HUNTER_MV', 'LETHAL_HITS_NMV', 'DEVASTATING_WOUNDS_NMV', 'SUSTAINED_HITS_2_NMV',
  'ANTI_PSYKER_2', 'CLEAVE_1',
]);
const DICE: ReadonlySet<string> = new Set(['D3', 'D3+2', 'D3+3', 'D6', 'D6+1', 'D6+2', 'D6+3', 'D6+6', '2D6']);

/** Unidades que ya existían en el simulador (fotos, nombres de crónica y reglas propias del motor). */
const SIM_ID: Record<string, string> = {
  sm_intercessor_squad: 'en_sm_intercessors',
  sm_terminator_squad: 'en_sm_terminators',
  sm_eradicator_squad: 'en_sm_eradicators',
  sm_vanguard_veteran_squad_with_jump_packs: 'en_sm_vanguard',
  sm_gladiator_lancer: 'en_sm_lancer',
  csm_master_of_executions: 'master_of_executions',
  csm_master_of_possession: 'master_of_possession',
  csm_possessed: 'possessed',
  csm_legionaries: 'legionaries',
  csm_lord_discordant_on_helstalker: 'lord_discordant',
  csm_chaos_terminator_squad: 'chaos_terminators',
  csm_havocs: 'havocs',
  csm_obliterators: 'obliterators',
};

/** Vehículos sin peana («usa el modelo»): huella aproximada del casco en mm. */
const HULL: Record<string, [number, number]> = {
  sm_predator_destructor: [130, 80],
  csm_chaos_predator_destructor: [130, 80],
  csm_chaos_rhino: [115, 70],
};

/** Opciones que comparten cupo: entre todas, no más miniaturas que el máximo (barquillas de los Predator, armas
 *  pesadas de los Terminators: «por cada 5, una puede cambiar su bólter por una de…»). */
const GROUPS: Record<string, string[][]> = {
  sm_terminator_squad: [['1 per 5 models: Storm Bolter replaced with 1 Assault Cannon', '1 per 5 models: Storm Bolter replaced with 1 Heavy Flamer', '1 per 5 models: Cyclone']],
  sm_predator_destructor: [['Add 2 Lascannons', 'Add 2 Heavy Bolters']],
  csm_chaos_predator_destructor: [['Add 2 heavy bolters', 'Add 2 lascannons']],
};

/** Opciones que dan varias armas juntas (el resto da una a elegir). */
const ALL_OF: Record<string, string[]> = { sm_aggressor_squad: ['o1'], sm_lieutenant: ['o1'], csm_forgefiend: ['o2'], csm_chaos_lord_in_terminator_armour: [] };

/** Opciones cuyas armas sustituidas son alternativas («cualquier arma pesada»): cada miniatura cambia una sola. */
const ALTERNATIVAS: Record<string, string[]> = { csm_havocs: ['o3'] };
/** Opciones que cambian varias copias de la misma arma por miniatura que las toma («2 Hades → 2 ectoplasma»). */
const COPIAS: Record<string, Record<string, number>> = { csm_forgefiend: { o1: 2 } };

const PROBLEMS: string[] = [];

const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
/** Nombre sin el perfil: «Plasma pistol – supercharge» → «plasma pistol». */
const baseName = (s: string) => s.split(/\s+[–-]\s+/)[0].trim().toLowerCase();

function dice(v: number | string, where: string): DiceExpr {
  if (typeof v === 'number') return v;
  if (/^\d+$/.test(v)) return Number(v);
  if (DICE.has(v)) return v as DiceExpr;
  PROBLEMS.push(`${where}: dado desconocido «${v}», uso 1`);
  return 1;
}

function reparto(v: unknown, where: string): Reparto {
  if (typeof v === 'number') return v;
  if (v && typeof v === 'object' && 'per' in v) return v as Reparto;
  const s = String(v ?? '').replace(/^max:\s*/, '').trim();
  if (s === 'all' || s === 'sgt' || s === 'others') return s;
  if (/^\d+$/.test(s)) return Number(s);
  const m = /^(\d+)\/(\d+)$/.exec(s);
  if (m) return { per: Number(m[2]), n: Number(m[1]) };
  PROBLEMS.push(`${where}: reparto desconocido «${s}», uso 1`);
  return 1;
}

/** Cómo llegan escritas algunas habilidades de 11ª en los datos de Wahapedia → su código en el motor. */
const ALIAS: Record<string, string> = {
  'SUSTAINED HITS 2': 'SUSTAINED_HITS_2',
  'RAPID FIRE 4': 'RAPID_FIRE_4',
  'ANTI-FLY 2+': 'ANTI_FLY_2',
  'ONE SHOT': 'ONE_SHOT',
  'HUNTER: MONSTER/VEHICLE': 'HUNTER_MV',
  'LETHAL HITS: non-MONSTER/VEHICLE': 'LETHAL_HITS_NMV',
  'DEVASTATING WOUNDS: non-MONSTER/VEHICLE': 'DEVASTATING_WOUNDS_NMV',
  'SUSTAINED HITS 2: non-MONSTER/VEHICLE': 'SUSTAINED_HITS_2_NMV',
};

function arma(r: RawArma, fid: string, opt: boolean): ArmaFicha {
  const [name, t, range, a, skill, s, ap, d, abil, count] = r;
  const where = `${fid} · ${name}`;
  const abilities: WeaponAbility[] = [];
  const extra: string[] = [];
  for (const x0 of abil) {
    const x = ALIAS[x0] ?? x0;
    if (KNOWN.has(x)) abilities.push(x as WeaponAbility);
    else if (/^BLAST\b/.test(x)) {
      abilities.push('BLAST');
      if (x !== 'BLAST') extra.push(x);
    } else extra.push(x);
  }
  return {
    id: slug(name),
    name,
    type: t === 'R' ? 'RANGED' : 'MELEE',
    range: t === 'R' ? range : 0,
    attacks: dice(a, where),
    skill,
    strength: s,
    ap: ap > 0 ? -ap : ap,
    damage: dice(d, where),
    abilities,
    ...(extra.length ? { extra } : {}),
    // las armas de opción dicen cuántas copias recibe cada miniatura que la toma (2 barquillas, 2 cortadores…)
    count: opt ? (typeof count === 'number' ? count : 1) : reparto(count, where),
  };
}

/** Los perfiles de una misma arma (frag/krak, normal/supercargado) apuntan al primero. */
function linkProfiles(list: ArmaFicha[]): ArmaFicha[] {
  const first = new Map<string, string>();
  for (const w of list) {
    if (!/\s[–-]\s/.test(w.name)) continue;
    const b = `${w.type}|${baseName(w.name)}`;
    if (first.has(b)) w.profileOf = first.get(b);
    else first.set(b, w.id);
  }
  return list;
}

/** Ids de armas a partir de nombres: el nombre exacto o todos los perfiles de esa arma. */
function idsFor(names: string[], pool: ArmaFicha[]): string[] {
  const out: string[] = [];
  for (const n of names) {
    const exact = pool.filter((w) => w.name.toLowerCase() === n.toLowerCase());
    const byBase = exact.length ? exact : pool.filter((w) => baseName(w.name) === baseName(n));
    for (const w of byBase) if (!out.includes(w.id)) out.push(w.id);
  }
  return out;
}

function opcion(r: RawOpcion, i: number, f: { id: string; weapons: ArmaFicha[]; extra: ArmaFicha[] }): OpcionEquipo {
  const [label, rep, gives, max, pts] = r;
  const repNames = rep === null || rep === 'null' ? [] : Array.isArray(rep) ? rep : rep.split(/\s*[+;]\s*|,\s+(?=[A-Z])/);
  const replaces = idsFor(repNames, f.weapons);
  if (repNames.length && !replaces.length) PROBLEMS.push(`${f.id} · opción «${label}»: no encuentro el arma que sustituye (${repNames.join(', ')})`);
  const giveIds = idsFor(gives, [...f.extra, ...f.weapons]);
  const unknown = gives.filter((g) => !idsFor([g], [...f.extra, ...f.weapons]).length);
  return {
    id: `o${i + 1}`,
    label: unknown.length ? `${label} (${unknown.join(', ')}: equipo sin perfil de arma)` : label,
    ...(replaces.length ? { replaces } : {}),
    ...(ALTERNATIVAS[f.id]?.includes(`o${i + 1}`) ? { alt: true } : {}),
    ...(COPIAS[f.id]?.[`o${i + 1}`] ? { copies: COPIAS[f.id][`o${i + 1}`] } : {}),
    gives: giveIds,
    max: reparto(max, `${f.id} · opción ${i + 1}`),
    ...(pts ? { points: pts } : {}),
  };
}

const ROLES: Record<string, Rol> = { character: 'character', epic: 'epic', battleline: 'battleline', infantry: 'infantry', mounted: 'mounted', vehicle: 'vehicle', monster: 'monster', transport: 'transport' };

function convertir(r: RawFicha, faction: Faccion, byName: Map<string, string>): Ficha {
  const weapons = linkProfiles(r.w.map((x) => arma(x, r.id, false)));
  const extra = linkProfiles((r.ow ?? []).map((x) => arma(x, r.id, true)));
  const choices = (r.opt ?? []).map((o, i) => opcion(o, i, { id: r.id, weapons, extra }));
  for (const c of choices) if (ALL_OF[r.id]?.includes(c.id)) c.pick = 'all';
  for (const g of GROUPS[r.id] ?? []) {
    const key = `g${g[0]}`;
    for (const c of choices) if (g.some((l) => c.label.startsWith(l))) c.group = key;
  }
  const leads = (r.leads ?? []).map((n) => byName.get(n.toLowerCase())).filter((x): x is string => !!x);
  const role = ROLES[r.role] ?? 'infantry';
  const base = typeof r.base === 'number' ? r.base : Array.isArray(r.base) ? Math.max(...r.base) : (HULL[r.id]?.[0] ?? 100);
  const oval = Array.isArray(r.base) ? r.base : r.base === null ? HULL[r.id] : undefined;
  const abilities = [...new Set([...r.abil, ...(r.fnp ? [`FNP_${r.fnp}`] : [])])];
  return {
    id: r.id,
    faction,
    name: r.name,
    role,
    sizes: r.sizes.map(([models, points]) => ({ models, points })),
    baseMm: base,
    ...(oval ? { ovalMm: oval } : {}),
    stats: {
      movement: r.M,
      toughness: r.T,
      save: r.Sv,
      ...(r.inv ? { invuln: r.inv } : {}),
      ...(r.fnp ? { fnp: r.fnp } : {}),
      woundsPerModel: r.W,
      leadership: r.Ld,
      oc: r.OC,
    },
    keywords: r.kw,
    abilities,
    ...(leads.length ? { leads } : {}),
    weapons,
    ...(extra.length || choices.length ? { options: { weapons: extra, choices } } : {}),
    rules: r.rules,
    maxCopies: role === 'battleline' || role === 'transport' ? 6 : 3,
    source: r.url,
    ...(SIM_ID[r.id] ? { simId: SIM_ID[r.id] } : {}),
  };
}

function build(list: RawFicha[], faction: Faccion): Ficha[] {
  const byName = new Map(list.map((r) => [r.name.toLowerCase(), r.id]));
  return list.map((r) => convertir(r, faction, byName));
}

const ALL: Ficha[] = [...build(SM_RAW, 'sm'), ...build(CSM_RAW, 'csm')];

export const CATALOGO: Record<string, Ficha> = Object.fromEntries(ALL.map((f) => [f.id, f]));
export const fichasDe = (faction: Faccion): Ficha[] => ALL.filter((f) => f.faction === faction);
export const FACCION_NOMBRE: Record<Faccion, string> = { sm: 'Space Marines', csm: 'Chaos Space Marines' };

/** Lo que no encaja en el catálogo: sale en las pruebas y conviene revisarlo contra Wahapedia. */
export function revisarCatalogo(): string[] {
  const out = [...PROBLEMS];
  for (const f of ALL) {
    if (!f.weapons.length) out.push(`${f.id}: sin armas`);
    if (!f.sizes.length || f.sizes.some((s) => !s.points)) out.push(`${f.id}: sin puntos`);
    for (const c of f.options?.choices ?? []) if (!c.gives.length && !c.label.includes('sin perfil')) out.push(`${f.id} · ${c.label}: no da ningún arma`);
    for (const w of [...f.weapons, ...(f.options?.weapons ?? [])]) if (w.extra?.length) out.push(`${f.id} · ${w.name}: el motor aún no aplica ${w.extra.join(', ')}`);
    const ids = [...f.weapons, ...(f.options?.weapons ?? [])].map((w) => w.id);
    const dup = ids.filter((x, i) => ids.indexOf(x) !== i && f.weapons.some((w) => w.id === x) && (f.options?.weapons ?? []).some((w) => w.id === x));
    if (dup.length) out.push(`${f.id}: arma repetida entre equipo y opciones (${[...new Set(dup)].join(', ')})`);
  }
  return out;
}

// ───────────── equipar una unidad ─────────────

/** Cuántas miniaturas, de `models`, cubre un reparto. */
export function cuantas(r: Reparto, models: number): number {
  if (r === 'all') return models;
  if (r === 'sgt') return 1;
  if (r === 'others') return Math.max(0, models - 1);
  if (typeof r === 'number') return r;
  return Math.floor(models / r.per) * (r.n ?? 1);
}

/** Las armas (con su perfil alternativo) que forman un arma elegida: el id y los que apuntan a él. */
function conPerfiles(id: string, pool: ArmaFicha[]): ArmaFicha[] {
  const main = pool.find((w) => w.id === id);
  const root = main?.profileOf ?? id;
  return pool.filter((w) => w.id === root || w.profileOf === root);
}

/** Problemas de unas elecciones de equipo (vacío si son válidas). */
/** Cuánto queda de cada arma base tras las sustituciones (una sola cuenta para validar y para materializar). */
function repartirSustituciones(f: Ficha, models: number, picks: Eleccion[]) {
  const left = new Map<string, number>();
  for (const w of f.weapons) left.set(w.id, cuantas(w.count, models));
  const lacking: { c: OpcionEquipo; need: number }[] = [];
  for (const p of picks) {
    const c = f.options?.choices.find((x) => x.id === p.option);
    if (!c) continue;
    const reps = (c.replaces ?? []).filter((r) => !f.weapons.find((x) => x.id === r)?.profileOf);
    const per = c.copies ?? 1;
    let need = p.models * per;
    if (c.alt) {
      for (const r of reps) {
        const take = Math.min(left.get(r) ?? 0, need);
        left.set(r, (left.get(r) ?? 0) - take);
        need -= take;
      }
      if (need > 0) lacking.push({ c, need });
    } else
      for (const r of reps) {
        const have = left.get(r) ?? 0;
        left.set(r, Math.max(0, have - need));
        if (need > have) lacking.push({ c, need: need - have });
      }
  }
  for (const w of f.weapons) if (w.profileOf) left.set(w.id, left.get(w.profileOf) ?? 0); // los perfiles siguen al arma principal
  return { left, lacking };
}

/** Problemas de unas elecciones de equipo (vacío si son válidas). */
export function validarEquipo(f: Ficha, models: number, picks: Eleccion[]): string[] {
  const out: string[] = [];
  const choices = f.options?.choices ?? [];
  const groups = new Map<string, { n: number; max: number }>();
  for (const p of picks) {
    const c = choices.find((x) => x.id === p.option);
    if (!c) {
      out.push(`${f.name}: opción desconocida (${p.option})`);
      continue;
    }
    const max = cuantas(c.max, models);
    if (p.models < 1 || p.models > max) out.push(`${f.name}: «${c.label}» admite como mucho ${max} miniatura(s) con ${models}`);
    if ((c.pick ?? 'one') === 'one' && (!p.weapon || !c.gives.includes(p.weapon))) out.push(`${f.name}: «${c.label}» necesita elegir un arma`);
    if (c.group) {
      const g = groups.get(c.group) ?? { n: 0, max };
      g.n += p.models;
      groups.set(c.group, g);
      if (g.n > g.max) out.push(`${f.name}: «${c.label}» comparte cupo con otras opciones y ya está lleno (${g.max} con ${models} miniaturas)`);
    }
  }
  for (const { c } of repartirSustituciones(f, models, picks).lacking) out.push(`${f.name}: más cambios de «${c.label}» que armas que la llevan`);
  return out;
}

/** Las armas de la unidad, listas para el motor, con su tamaño y elecciones de equipo. */
/** 🛡 El equipo sin perfil de arma también cuenta: el escudo reliquia (+1 W) y el escudo tormenta (+1 W o InSv 4+,
 *  según diga la ficha) cambian las características si la lista los lleva. Las +1 W de una escuadra solo se aplican
 *  si TODAS sus miniaturas llevan el escudo (el motor usa una W por miniatura). */
export function estadisticas(f: Ficha, models: number, picks: Eleccion[] = []): Ficha['stats'] {
  const s = { ...f.stats };
  const tomado = (re: RegExp) =>
    picks.filter((p) => re.test(f.options?.choices.find((c) => c.id === p.option)?.label ?? '')).reduce((n, p) => n + p.models, 0);
  for (const [name, txt] of f.rules) {
    const shield = /^(Relic|Storm) Shield$/i.test(name) ? new RegExp(name, 'i') : null;
    if (!shield) continue;
    const n = tomado(shield);
    if (!n) continue;
    const t = String(txt);
    if (/\+1 W/.test(t) && n >= models) s.woundsPerModel += 1;
    const inv = /InSv (\d)\+/.exec(t);
    if (inv) s.invuln = Math.min(s.invuln ?? 7, Number(inv[1]));
  }
  return s;
}

export function equipar(f: Ficha, models: number, picks: Eleccion[] = []): WeaponProfile[] {
  const pool = [...f.weapons, ...(f.options?.weapons ?? [])];
  const count = new Map<string, number>(repartirSustituciones(f, models, picks).left);
  for (const p of picks) {
    const c = f.options?.choices.find((x) => x.id === p.option);
    if (!c) continue;
    const gives = (c.pick ?? 'one') === 'all' ? c.gives : p.weapon ? [p.weapon] : [];
    const done = new Set<string>();
    for (const g of gives)
      for (const w of conPerfiles(g, pool)) {
        if (done.has(w.id)) continue;
        done.add(w.id);
        const copies = f.options?.weapons.includes(w) && typeof w.count === 'number' ? w.count : 1;
        count.set(w.id, (count.get(w.id) ?? 0) + p.models * copies);
      }
  }
  return pool
    .filter((w) => (count.get(w.id) ?? 0) > 0)
    .map((w) => ({
      id: `${f.id}_${w.id}`,
      name: w.name,
      type: w.type,
      rangeInches: w.range,
      attacks: w.attacks,
      skill: w.skill,
      strength: w.strength,
      ap: w.ap,
      damage: w.damage,
      countInUnit: count.get(w.id)!,
      abilities: w.abilities,
      ...(w.profileOf ? { optionGroup: `${f.id}_${w.profileOf}` } : w.profileOf === undefined && pool.some((x) => x.profileOf === w.id) ? { optionGroup: `${f.id}_${w.id}` } : {}),
      ...(w.extra?.length ? { notes: w.extra.join(', ') } : {}),
    }));
}

/** Coste de una unidad: su tamaño más el equipo con puntos. */
export function costeUnidad(f: Ficha, models: number, picks: Eleccion[] = []): number {
  const size = f.sizes.find((s) => s.models === models) ?? f.sizes[0];
  const extra = picks.reduce((s, p) => s + (f.options?.choices.find((c) => c.id === p.option)?.points ?? 0) * p.models, 0);
  return size.points + extra;
}

/** Las etiquetas de equipo vienen en inglés de Wahapedia: se traduce todo salvo los nombres de las armas. */
export function etiquetaES(label: string): string {
  if (getLang() === 'en') return label; // en inglés, tal cual vienen
  return label
    .replace(/^Any number:/, 'Las que quieras:')
    .replace(/^All models:/, 'Todas las miniaturas:')
    .replace(/^Any ([\w-]+):/, 'Cualquier $1:')
    .replace(/^Per (\d+) models, up to (\d+):/, 'Hasta $2 de cada $1:')
    .replace(/^Per (\d+) models, 1:/, '1 de cada $1:')
    .replace(/^(\d+) per (\d+) models:/, '$1 de cada $2:')
    .replace(/^Up to (\d+) per (\d+) models:/, 'Hasta $1 de cada $2:')
    .replace(/^Per Helbrute fist:/, 'Por cada puño de Helbrute:')
    .replace(/^Up to (\d+):/, 'Hasta $1:')
    .replace(/^One ([\w-]+):/, 'Un $1:')
    .replace(/^Aspiring Champion:/, 'Campeón aspirante:')
    .replace(/^Cultist Champion:/, 'Campeón cultista:')
    .replace(/^Champion:/, 'Campeón:')
    .replace(/^Sergeant:/, 'Sargento:')
    .replace(/^Add (\d+) /, 'Añade $1 ')
    .replace(/^Both /, 'Los dos ')
    .replace(/ instead of /g, ' en vez de ')
    .replace(/ replaced with /g, ' → ')
    .replace(/ to (?=[A-Z])/g, ' → ')
    .replace(/\(only with ([^)]+)\)/g, '(solo con $1)')
    .replace(/\(\+(\d+) pts each\)/g, '(+$1 pts cada uno)')
    .replace(/\(no duplicates\)/g, '(sin repetir)')
    .replace(/ or /g, ' o ')
    .replace(/ and /g, ' y ');
}
