// Creador de ejércitos, fase B: reglas para montar una lista (puntos, DP de destacamentos, copias por ficha, Señor de
// la Guerra, personajes unidos a unidades, mejoras y equipo). `validarLista()` devuelve los problemas en español; una
// lista sin problemas se puede jugar. El motor (fase C), la pantalla (fase D) y DeepSeek (fase E) usan lo mismo.
import { CSM_DOC, DP_BUDGET, PLAYABLE_SM, SM_DOC, type DetachmentDoc } from '../codex11';
import { CATALOGO, costeUnidad, validarEquipo } from './catalogo';
import type { Eleccion, Faccion, Ficha } from './tipos';
import { L } from '../../i18n';

export type Formato = 1000 | 2000 | 3000;
/** Tamaños de batalla. Los DP de 2000 y 3000 son del simulador (pendientes de confirmar en el faction pack de 11ª). */
export const FORMATOS: Record<Formato, { label: string; corto: string; dp: number }> = {
  1000: { label: L('Incursión (1000 pts)', 'Incursion (1000 pts)'), corto: L('Incursión', 'Incursion'), dp: DP_BUDGET },
  2000: { label: 'Strike Force (2000 pts)', corto: 'Strike Force', dp: DP_BUDGET + 1 },
  3000: { label: 'Onslaught (3000 pts)', corto: 'Onslaught', dp: DP_BUDGET + 2 },
};
export const FORMATO_LISTA = [1000, 2000, 3000] as const;

/** Copias permitidas de una ficha: las de su ficha (3, o 6 en línea de batalla y transportes), el doble en Onslaught. */
export const maxCopias = (f: Ficha, formato: Formato) => (f.maxCopies ?? 3) * (formato === 3000 ? 2 : 1);

export interface UnidadLista {
  uid: string; // único en la lista
  ficha: string; // id de la Ficha
  models: number;
  picks: Eleccion[];
  joins?: string; // personajes: uid de la unidad a la que se unen
  enhancement?: string; // personajes: id de la mejora
  warlord?: boolean;
}

export interface Lista {
  id: string;
  name: string;
  faction: Faccion;
  format: Formato;
  detachments: string[];
  units: UnidadLista[];
  author?: 'jugador' | 'circe' | 'cogitador';
  why?: string; // por qué la montó así (DeepSeek)
  arenga?: string; // su frase para el ejército (DeepSeek)
  origen?: 'deepseek' | 'respaldo';
  savedAt?: number;
}

// ───────────── destacamentos y mejoras ─────────────

/** Destacamentos que el motor sabe jugar, por facción. */
export const DESTACAMENTOS: Record<Faccion, string[]> = {
  sm: PLAYABLE_SM,
  csm: ['renegade_raiders'],
};
const DOC: Record<Faccion, DetachmentDoc[]> = { sm: SM_DOC.detachments, csm: CSM_DOC.detachments };
export const destacamento = (f: Faccion, id: string) => DOC[f].find((d) => d.id === id);

export interface Mejora {
  id: string;
  name: string;
  points: number;
  only?: string; // restricción («TACTICUS», «Captain», «VEHICLE»…), si la hay
  text: string;
  detachment: string;
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');

/** Mejoras de los destacamentos elegidos: «15 (TACTICUS)» → 15 puntos, solo para TACTICUS. */
export function mejoras(f: Faccion, dets: string[]): Mejora[] {
  return dets.flatMap((d) =>
    (destacamento(f, d)?.enhancements ?? []).map(([name, cost, text]) => {
      const m = /^(\d+)\s*(?:\((.+)\))?/.exec(cost);
      return { id: slug(name), name, points: m ? Number(m[1]) : 0, ...(m?.[2] ? { only: m[2] } : {}), text, detachment: d };
    }),
  );
}

/** ¿Puede este personaje llevar la mejora? La restricción es una palabra clave o parte del nombre de la ficha. */
export function puedeLlevar(fi: Ficha, m: Mejora): boolean {
  if (fi.role === 'epic') return false;
  const want = m.only?.toUpperCase();
  // las mejoras «solo VEHICLE» o «solo MONSTER» las llevan esas unidades aunque no sean personajes
  if (!fi.keywords.includes('CHARACTER')) return !!want && ['VEHICLE', 'MONSTER'].includes(want) && fi.keywords.includes(want);
  if (!want) return true;
  return fi.keywords.some((k) => k.toUpperCase() === want) || fi.name.toUpperCase().includes(want) || fi.role.toUpperCase() === want;
}

// ───────────── puntos y validación ─────────────

export function puntosLista(l: Lista): number {
  const ms = mejoras(l.faction, l.detachments);
  return l.units.reduce((s, u) => {
    const fi = CATALOGO[u.ficha];
    if (!fi) return s;
    return s + costeUnidad(fi, u.models, u.picks) + (ms.find((m) => m.id === u.enhancement)?.points ?? 0);
  }, 0);
}

export const dpLista = (l: Lista) => l.detachments.reduce((s, d) => s + (destacamento(l.faction, d)?.dp ?? 0), 0);

/** Lo que impide jugar la lista (vacío si es válida). */
export function validarLista(l: Lista): string[] {
  const out: string[] = [];
  const fmt = FORMATOS[l.format];
  if (!fmt) return [L('Formato desconocido: elige 1000 o 2000 puntos.', 'Unknown format: pick 1000 or 2000 points.')];
  const pts = puntosLista(l);
  if (pts > l.format) out.push(L(`La lista cuesta ${pts} puntos y el límite es ${l.format}.`, `The list costs ${pts} points and the limit is ${l.format}.`));
  if (!l.units.length) out.push(L('La lista está vacía.', 'The list is empty.'));

  // destacamentos
  if (!l.detachments.length) out.push(L('Elige al menos un destacamento.', 'Pick at least one detachment.'));
  for (const d of l.detachments) {
    if (!destacamento(l.faction, d)) out.push(`Destacamento desconocido: ${d}.`);
    else if (!DESTACAMENTOS[l.faction].includes(d)) out.push(L(`${destacamento(l.faction, d)!.name} todavía no funciona en el motor.`, `${destacamento(l.faction, d)!.name} does not work in the engine yet.`));
  }
  if (new Set(l.detachments).size !== l.detachments.length) out.push(L('Un destacamento está repetido.', 'A detachment is repeated.'));
  // un destacamento solo siempre cabe; con varios, cuentan los DP del formato
  if (l.detachments.length > 1 && dpLista(l) > fmt.dp) out.push(L(`Los destacamentos suman ${dpLista(l)} DP y ${fmt.label} solo admite ${fmt.dp}.`, `The detachments add up to ${dpLista(l)} DP and ${fmt.label} only allows ${fmt.dp}.`));

  // unidades
  const uids = new Set<string>();
  const copies = new Map<string, number>();
  for (const u of l.units) {
    const fi = CATALOGO[u.ficha];
    if (!fi) {
      out.push(`Ficha desconocida: ${u.ficha}.`);
      continue;
    }
    if (uids.has(u.uid)) out.push(L(`Unidad repetida en la lista (${u.uid}).`, `Unit repeated in the list (${u.uid}).`));
    uids.add(u.uid);
    if (fi.faction !== l.faction) out.push(L(`${fi.name} no es de esta facción.`, `${fi.name} is not from this faction.`));
    if (!fi.sizes.some((s) => s.models === u.models)) out.push(L(`${fi.name}: tamaño no permitido (${u.models}); vale ${fi.sizes.map((s) => s.models).join(' o ')}.`, `${fi.name}: size not allowed (${u.models}); valid sizes: ${fi.sizes.map((s) => s.models).join(' or ')}.`));
    copies.set(fi.id, (copies.get(fi.id) ?? 0) + 1);
    out.push(...validarEquipo(fi, u.models, u.picks));
  }
  for (const [id, n] of copies) {
    const fi = CATALOGO[id];
    const max = maxCopias(fi, l.format);
    if (n > max) out.push(L(`${fi.name}: ${n} copias y el máximo en ${fmt.corto} es ${max}.`, `${fi.name}: ${n} copies and the maximum in ${fmt.corto} is ${max}.`));
  }

  // Señor de la Guerra
  const lords = l.units.filter((u) => u.warlord);
  if (lords.length !== 1) out.push(lords.length ? L('Solo puede haber un Señor de la Guerra.', 'There can only be one Warlord.') : L('Elige un Señor de la Guerra (un personaje).', 'Pick a Warlord (a character).'));
  for (const u of lords) if (!CATALOGO[u.ficha]?.keywords.includes('CHARACTER')) out.push(L(`${CATALOGO[u.ficha]?.name ?? u.ficha} no es un personaje: no puede ser Señor de la Guerra.`, `${CATALOGO[u.ficha]?.name ?? u.ficha} is not a character: it cannot be the Warlord.`));

  // personajes unidos: a una unidad que su ficha permita, un LEADER y un SUPPORT como mucho por unidad
  const slots = new Map<string, { leader?: string; support?: string }>();
  for (const u of l.units) {
    if (!u.joins) continue;
    const fi = CATALOGO[u.ficha];
    const host = l.units.find((x) => x.uid === u.joins);
    if (!fi || !host) {
      out.push(L(`${fi?.name ?? u.ficha}: se une a una unidad que no está en la lista.`, `${fi?.name ?? u.ficha}: joins a unit that is not in the list.`));
      continue;
    }
    const kind = fi.abilities.includes('LEADER') ? 'leader' : fi.abilities.includes('SUPPORT') ? 'support' : null;
    if (!kind || !fi.leads?.includes(host.ficha)) {
      out.push(L(`${fi.name} no puede unirse a ${CATALOGO[host.ficha]?.name ?? host.ficha}.`, `${fi.name} cannot join ${CATALOGO[host.ficha]?.name ?? host.ficha}.`));
      continue;
    }
    if (host.joins) out.push(L(`${fi.name}: no puede unirse a otro personaje.`, `${fi.name}: cannot join another character.`));
    const s = slots.get(host.uid) ?? {};
    if (s[kind]) out.push(L(`${CATALOGO[host.ficha].name} ya lleva un personaje ${kind === 'leader' ? 'líder' : 'de apoyo'}.`, `${CATALOGO[host.ficha].name} already has a ${kind === 'leader' ? 'leader' : 'support'} character.`));
    s[kind] = u.uid;
    slots.set(host.uid, s);
  }

  // mejoras: de los destacamentos elegidos, en personajes que cumplan la restricción, sin repetir, como mucho 3
  const ms = mejoras(l.faction, l.detachments);
  const taken = l.units.filter((u) => u.enhancement);
  if (taken.length > 3) out.push(L(`Hay ${taken.length} mejoras y el máximo es 3.`, `There are ${taken.length} enhancements and the maximum is 3.`));
  const seen = new Set<string>();
  for (const u of taken) {
    const m = ms.find((x) => x.id === u.enhancement);
    const fi = CATALOGO[u.ficha];
    if (!m) out.push(L(`${fi?.name ?? u.ficha}: la mejora no es de los destacamentos elegidos.`, `${fi?.name ?? u.ficha}: the enhancement is not from the chosen detachments.`));
    else if (fi && !puedeLlevar(fi, m)) out.push(L(`${fi.name} no puede llevar ${m.name}${m.only ? ` (solo ${m.only})` : ''}.`, `${fi.name} cannot take ${m.name}${m.only ? ` (only ${m.only})` : ''}.`));
    if (u.enhancement && seen.has(u.enhancement)) out.push(L(`La mejora ${m?.name ?? u.enhancement} está repetida.`, `Enhancement ${m?.name ?? u.enhancement} is repeated.`));
    if (u.enhancement) seen.add(u.enhancement);
  }
  return out;
}

// ───────────── listas por defecto (respaldo del motor si DeepSeek no contesta) ─────────────

const U = (uid: string, ficha: string, models: number, extra: Partial<UnidadLista> = {}): UnidadLista => ({ uid, ficha, models, picks: [], ...extra });

/** Las listas de siempre, al día con los puntos de 11ª. */
export const LISTAS_BASE: Record<'cogitador' | 'circe', Lista> = {
  cogitador: {
    id: 'base_cogitador',
    name: L('Fuerza de Choque Ultramarines', 'Ultramarines Strike Force'),
    faction: 'sm',
    format: 1000,
    detachments: ['devastator_b', 'terminator_sf'],
    author: 'cogitador',
    units: [
      U('capitan', 'sm_captain', 1, { joins: 'intercessors', warlord: true }),
      U('intercessors', 'sm_intercessor_squad', 10, { picks: [{ option: 'o3', weapon: 'grenade_launcher_krak', models: 2 }] }),
      U('terminators', 'sm_terminator_squad', 5, { picks: [{ option: 'o5', weapon: 'cyclone_missile_launcher_krak', models: 1 }] }),
      U('eradicators', 'sm_eradicator_squad', 3, { picks: [{ option: 'o1', weapon: 'multi_melta', models: 1 }] }),
      U('vanguard', 'sm_vanguard_veteran_squad_with_jump_packs', 5),
      U('lancer', 'sm_gladiator_lancer', 1),
      U('hellblasters', 'sm_hellblaster_squad', 5),
      U('scouts', 'sm_scout_squad', 5), // 1000 justos: en la batería de equilibrio sube del 10 % al 35 % de victorias contra Circe
    ],
  },
  circe: {
    id: 'base_circe',
    name: 'The Anarchist Wind',
    faction: 'csm',
    format: 1000,
    detachments: ['renegade_raiders'],
    author: 'circe',
    units: [
      U('lord_discordant', 'csm_lord_discordant_on_helstalker', 1, { warlord: true }),
      U('master_of_executions', 'csm_master_of_executions', 1, { joins: 'legionaries' }),
      U('master_of_possession', 'csm_master_of_possession', 1, { joins: 'possessed' }),
      U('legionaries', 'csm_legionaries', 5),
      U('possessed', 'csm_possessed', 5),
      U('chaos_terminators', 'csm_chaos_terminator_squad', 5),
      U('havocs', 'csm_havocs', 5),
      U('obliterators', 'csm_obliterators', 2),
    ],
  },
};

// ───────────── listas base de 2000 y 3000 puntos ─────────────

const crece = (l: Lista, id: string, name: string, format: Formato, detachments: string[], extra: UnidadLista[], tweak: (u: UnidadLista) => UnidadLista = (u) => u): Lista => ({
  ...l,
  id,
  name,
  format,
  detachments,
  units: [...l.units.map((u) => tweak({ ...u })), ...extra],
});

const CIRCE_2000 = crece(LISTAS_BASE.circe, 'base_circe_2000', 'The Anarchist Wind · Hueste de la Tormenta', 2000, ['renegade_raiders'], [
  U('chaos_lord', 'csm_chaos_lord', 1, { joins: 'chosen', enhancement: 'dread_reaver' }),
  U('chosen', 'csm_chosen', 10),
  U('cultists', 'csm_cultist_mob', 20),
  U('forgefiend', 'csm_forgefiend', 1),
  U('raptors', 'csm_raptors', 5),
  U('helbrute', 'csm_helbrute', 1),
  U('venomcrawler', 'csm_venomcrawler', 1),
]);
const COG_2000 = crece(LISTAS_BASE.cogitador, 'base_cogitador_2000', L('Fuerza de Choque Ultramarines · Strike Force', 'Ultramarines Strike Force · Strike Force'), 2000, ['devastator_b', 'terminator_sf', 'ironstorm'], [
  U('redemptor', 'sm_redemptor_dreadnought', 1),
  U('chaplain', 'sm_chaplain', 1, { joins: 'bladeguard' }),
  U('bladeguard', 'sm_bladeguard_veteran_squad', 6),
  U('ballistus', 'sm_ballistus_dreadnought', 1),
  U('infernus', 'sm_infernus_squad', 5),
  U('inceptors', 'sm_inceptor_squad', 3),
  U('predator', 'sm_predator_destructor', 1),
  U('librarian', 'sm_librarian', 1, { joins: 'hellblasters' }),
]);

/** Listas base por tamaño: respaldo cuando DeepSeek no contesta y ejército «de serie» a 2000 y 3000. */
export const LISTAS_BASE_FORMATO: Record<Formato, Record<'cogitador' | 'circe', Lista>> = {
  1000: LISTAS_BASE,
  2000: { circe: CIRCE_2000, cogitador: COG_2000 },
  3000: {
    circe: crece(CIRCE_2000, 'base_circe_3000', 'The Anarchist Wind · Cruzada Negra', 3000, ['renegade_raiders'], [
      U('defiler', 'csm_defiler', 1),
      U('warp_talons', 'csm_warp_talons', 5),
      U('possessed2', 'csm_possessed', 5),
      U('sorcerer', 'csm_sorcerer', 1, { joins: 'legionaries2' }),
      U('legionaries2', 'csm_legionaries', 10),
      U('bikers', 'csm_chaos_bikers', 3),
      U('accursed', 'csm_accursed_cultists', 8),
    ], (u) => (u.uid === 'master_of_executions' ? { ...u, enhancement: 'mark_of_the_hound' } : u)),
    cogitador: crece(COG_2000, 'base_cogitador_3000', L('Fuerza de Choque Ultramarines · Onslaught', 'Ultramarines Strike Force · Onslaught'), 3000, ['devastator_b', 'terminator_sf', 'ironstorm', 'tactical_b'], [
      U('captain_terminator', 'sm_captain_in_terminator_armour', 1, { joins: 'assault_terminators' }),
      U('assault_terminators', 'sm_terminator_assault_squad', 5),
      U('lancer2', 'sm_gladiator_lancer', 1),
      U('sternguard', 'sm_sternguard_veteran_squad', 5),
      U('aggressors', 'sm_aggressor_squad', 3),
      U('heavy_intercessors', 'sm_heavy_intercessor_squad', 5),
      U('outriders', 'sm_outrider_squad', 3),
      U('assault_intercessors', 'sm_assault_intercessor_squad', 5),
      U('eradicators2', 'sm_eradicator_squad', 3),
    ]),
  },
};
export const listaBase = (autora: 'cogitador' | 'circe', formato: Formato = 1000): Lista => LISTAS_BASE_FORMATO[formato]?.[autora] ?? LISTAS_BASE[autora];
