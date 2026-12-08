// Creador de ejércitos, fase E: Circe y el Cogitador forman su propio ejército con DeepSeek antes de cada película.
// La lista acaba en la configuración de la partida (cfg.listaP / cfg.listaE), así que la grabación la conserva y las
// repeticiones salen idénticas. Si DeepSeek no contesta o se equivoca, la lista se repara; si no tiene arreglo, se
// juega la lista base.
import { CATALOGO, cuantas, etiquetaES, fichasDe, validarEquipo } from '../data/catalogo/catalogo';
import { DESTACAMENTOS, destacamento, dpLista, FORMATOS, listaBase, maxCopias, mejoras, puedeLlevar, puntosLista, validarLista, type Formato, type Lista, type UnidadLista } from '../data/catalogo/listas';
import type { ArmaFicha, Eleccion, Faccion, Ficha } from '../data/catalogo/tipos';

export type Autora = 'circe' | 'cogitador';
export const FACCION_DE: Record<Autora, Faccion> = { circe: 'csm', cogitador: 'sm' };

// ───────────── catálogo para la IA ─────────────

const arma = (w: ArmaFicha) =>
  `${w.name} [${w.type === 'MELEE' ? 'CaC' : `${w.range}"`} A${w.attacks} ${w.skill ? `${w.skill}+` : 'auto'} F${w.strength} FP${w.ap} Daño${w.damage}${w.abilities.length || w.extra?.length ? ` ${[...w.abilities, ...(w.extra ?? [])].join(',')}` : ''}]`;
const reparto = (r: ArmaFicha['count']) => (typeof r === 'number' ? `${r}` : typeof r === 'string' ? { all: 'todas', sgt: 'sargento', others: 'todas menos sargento' }[r] : `${r.n ?? 1} por cada ${r.per}`);

/** Lo que DeepSeek necesita de cada ficha, en una línea por concepto. */
function fichaIA(f: Ficha) {
  const s = f.stats;
  const extra = f.options?.weapons ?? [];
  return {
    id: f.id,
    nombre: f.name,
    rol: f.role,
    tamanos: f.sizes.map((x) => `${x.models} minis = ${x.points} pts`),
    perfil: `M${s.movement} R${s.toughness} Sv${s.save}+${s.invuln ? ` Inv${s.invuln}+` : ''}${s.fnp ? ` FNP${s.fnp}+` : ''} H${s.woundsPerModel} CO${s.oc}`,
    claves: [...f.abilities, ...f.keywords.filter((k) => ['CHARACTER', 'VEHICLE', 'MONSTER', 'FLY', 'TERMINATOR', 'PSYKER'].includes(k))].join(','),
    armas: f.weapons.filter((w) => !w.profileOf).map((w) => `${arma(w)} (${reparto(w.count)})`),
    ...(f.options?.choices.length
      ? {
          opciones: f.options.choices.map((c) => ({
            id: c.id,
            que: etiquetaES(c.label),
            max: typeof c.max === 'number' ? c.max : reparto(c.max),
            ...(c.points ? { pts: c.points } : {}),
            armas: c.gives.map((g) => {
              const w = extra.find((x) => x.id === g) ?? f.weapons.find((x) => x.id === g);
              return w ? `${g}: ${arma(w)}` : g;
            }),
            ...((c.pick ?? 'one') === 'all' ? { recibe: 'todas juntas' } : {}),
          })),
        }
      : {}),
    ...(f.leads ? { se_une_a: f.leads, tipo: f.abilities.includes('SUPPORT') ? 'SUPPORT' : 'LEADER' } : {}),
    reglas: f.rules.map(([n, t]) => `${n}: ${t}`),
  };
}

export function catalogoIA(f: Faccion, formato: Formato = 1000) {
  return {
    formato: `${FORMATOS[formato].label}: como mucho ${formato} puntos`,
    destacamentos: DESTACAMENTOS[f].map((id) => {
      const d = destacamento(f, id)!;
      return { id, nombre: d.name, dp: d.dp, regla: `${d.rule[0]}: ${d.rule[1]}`, en_el_simulador: d.engine ?? '' };
    }),
    limite_dp: `Un solo destacamento siempre vale; con varios, la suma de DP no puede pasar de ${FORMATOS[formato].dp}.`,
    mejoras: DESTACAMENTOS[f].flatMap((d) => mejoras(f, [d])).map((m) => `${m.id} (${m.detachment}, ${m.points} pts${m.only ? `, solo ${m.only}` : ''}): ${m.text}`),
    fichas: fichasDe(f).map(fichaIA),
  };
}

// ───────────── respuesta compacta y reparación ─────────────

/** Formato que se pide a DeepSeek (corto, para que conteste en pocos segundos). */
interface Respuesta {
  nombre?: unknown;
  destacamentos?: unknown;
  unidades?: unknown;
  por_que?: unknown;
  arenga?: unknown;
}
interface URaw {
  id?: unknown;
  ficha?: unknown;
  minis?: unknown;
  equipo?: unknown;
  se_une_a?: unknown;
  mejora?: unknown;
  senor?: unknown;
}

const str = (x: unknown, max = 400) => (typeof x === 'string' ? x.trim().slice(0, max) : '');
/** Texto largo (plan, arenga): si pasa del límite, corta en la última frase completa. */
function frases(x: unknown, max: number): string {
  const t = typeof x === 'string' ? x.replace(/\s+/g, ' ').trim() : '';
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '), cut.lastIndexOf('… '));
  return end > max * 0.4 ? cut.slice(0, end + 1) : cut.replace(/\s+\S*$/, '') + '…';
}
const slugUid = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 24);

export interface Formada {
  lista: Lista;
  origen: 'deepseek' | 'respaldo';
  arreglos: string[]; // lo que hubo que corregir de su propuesta
}

/** Convierte la propuesta en una lista válida, corrigiendo lo justo. */
export function repararLista(raw: Respuesta, autora: Autora, formato: Formato = 1000): Formada {
  const faction = FACCION_DE[autora];
  const arreglos: string[] = [];
  const units: UnidadLista[] = [];
  const list = Array.isArray(raw.unidades) ? (raw.unidades as URaw[]) : [];
  const uids = new Set<string>();
  const copies = new Map<string, number>();
  for (const r of list.slice(0, 20)) {
    const id = str(r?.ficha, 80);
    const f = CATALOGO[id] ?? CATALOGO[`${faction}_${id}`];
    if (!f || f.faction !== faction) {
      arreglos.push(`ficha desconocida: ${id || '?'}`);
      continue;
    }
    const n = (copies.get(f.id) ?? 0) + 1;
    if (n > maxCopias(f, formato)) {
      arreglos.push(`${f.name}: demasiadas copias`);
      continue;
    }
    copies.set(f.id, n);
    let models = Number(r.minis);
    if (!f.sizes.some((s) => s.models === models)) {
      if (r.minis !== undefined) arreglos.push(`${f.name}: tamaño ${r.minis} no vale`);
      models = f.sizes[0].models;
    }
    // equipo: [opción, arma, miniaturas]; se quitan elecciones hasta que el equipo sea legal
    const picks: Eleccion[] = [];
    for (const e of Array.isArray(r.equipo) ? (r.equipo as unknown[]).slice(0, 12) : []) {
      const [o, w, m] = Array.isArray(e) ? e : [(e as Record<string, unknown>)?.opcion, (e as Record<string, unknown>)?.arma, (e as Record<string, unknown>)?.minis];
      const c = f.options?.choices.find((x) => x.id === o);
      if (!c) continue;
      const one = (c.pick ?? 'one') === 'one';
      const weapon = one ? (c.gives.includes(String(w)) ? String(w) : c.gives[0]) : undefined;
      const max = cuantas(c.max, models);
      const k = Math.max(1, Math.min(max, Math.round(Number(m) || 1)));
      if (max < 1) continue;
      picks.push({ option: c.id, ...(weapon ? { weapon } : {}), models: k });
    }
    while (picks.length && validarEquipo(f, models, picks).length) {
      picks.pop();
      arreglos.push(`${f.name}: equipo ilegal recortado`);
    }
    let uid = slugUid(str(r.id, 40)) || slugUid(f.id.replace(/^(sm|csm)_/, ''));
    while (uids.has(uid)) uid += '_b';
    uids.add(uid);
    units.push({ uid, ficha: f.id, models, picks, ...(str(r.se_une_a) ? { joins: slugUid(str(r.se_une_a)) } : {}), ...(str(r.mejora) ? { enhancement: str(r.mejora, 60) } : {}), ...(r.senor ? { warlord: true } : {}) });
  }

  // destacamentos legales; con varios, los que quepan en el límite de DP
  let dets = (Array.isArray(raw.destacamentos) ? raw.destacamentos : []).map((d) => str(d, 40)).filter((d, i, a) => DESTACAMENTOS[faction].includes(d) && a.indexOf(d) === i);
  if (dets.length > 1) {
    const keep: string[] = [];
    let dp = 0;
    for (const d of dets) {
      const c = destacamento(faction, d)!.dp;
      if (dp + c <= FORMATOS[formato].dp) {
        keep.push(d);
        dp += c;
      }
    }
    if (keep.length !== dets.length) arreglos.push('destacamentos por encima del límite de DP');
    dets = keep.length ? keep : [dets[0]];
  }
  if (!dets.length) {
    dets = [...listaBase(autora, formato).detachments];
    arreglos.push('sin destacamento válido: el de siempre');
  }

  // personajes unidos: a una unidad de su ficha, uno LEADER y uno SUPPORT por unidad
  const slot = new Set<string>();
  for (const u of units) {
    if (!u.joins) continue;
    const f = CATALOGO[u.ficha];
    const host = units.find((x) => x.uid === u.joins);
    const kind = f.abilities.includes('SUPPORT') ? 'S' : 'L';
    if (!host || host.joins || !f.leads?.includes(host.ficha) || slot.has(host.uid + kind)) {
      arreglos.push(`${f.name}: no puede unirse ahí`);
      delete u.joins;
    } else slot.add(host.uid + kind);
  }

  // mejoras
  const ms = mejoras(faction, dets);
  const seen = new Set<string>();
  for (const u of units) {
    if (!u.enhancement) continue;
    const m = ms.find((x) => x.id === u.enhancement || x.name.toLowerCase() === u.enhancement!.toLowerCase());
    if (!m || !puedeLlevar(CATALOGO[u.ficha], m) || seen.has(m.id) || seen.size >= 3) {
      arreglos.push(`mejora ${u.enhancement} no válida`);
      delete u.enhancement;
    } else {
      u.enhancement = m.id;
      seen.add(m.id);
    }
  }

  // Señor de la Guerra: el primer personaje que marcó; si no, el personaje más caro
  const chars = units.filter((u) => CATALOGO[u.ficha].keywords.includes('CHARACTER'));
  const marked = chars.find((u) => u.warlord);
  const lord = marked ?? [...chars].sort((a, b) => CATALOGO[b.ficha].sizes[0].points - CATALOGO[a.ficha].sizes[0].points)[0];
  for (const u of units) delete u.warlord;
  if (lord) lord.warlord = true;
  if (lord && !marked) arreglos.push(`Señor de la Guerra asignado: ${CATALOGO[lord.ficha].name}`);

  const l: Lista = {
    id: `${autora}_${Date.now().toString(36)}`,
    name: str(raw.nombre, 60) || (autora === 'circe' ? 'La banda de Circe' : 'La fuerza del Cogitador'),
    faction,
    format: formato,
    detachments: dets,
    units,
    author: autora,
    why: frases(raw.por_que, 800),
    savedAt: Date.now(),
  };

  // por encima de los puntos: fuera mejoras y luego las últimas unidades (nunca el Señor de la Guerra)
  while (puntosLista(l) > formato) {
    const e = [...l.units].reverse().find((u) => u.enhancement);
    if (e) {
      delete e.enhancement;
      arreglos.push('mejora quitada por puntos');
      continue;
    }
    const i = l.units.map((u) => !u.warlord).lastIndexOf(true);
    if (i < 0) break;
    const [gone] = l.units.splice(i, 1);
    for (const u of l.units) if (u.joins === gone.uid) delete u.joins;
    arreglos.push(`${CATALOGO[gone.ficha].name} quitada por puntos`);
  }

  const errs = validarLista(l);
  if (errs.length || l.units.length < 3) {
    return { lista: { ...structuredClone(listaBase(autora, formato)), why: `Su propuesta no tenía arreglo (${(errs[0] ?? 'muy pocas unidades').slice(0, 140)}): juega la lista de siempre.` }, origen: 'respaldo', arreglos: [...arreglos, ...errs] };
  }
  return { lista: l, origen: 'deepseek', arreglos };
}

// ───────────── la pregunta ─────────────

export interface Historial {
  lista: string; // resumen
  resultado: string; // 'GANASTE 31-12', 'perdiste'...
}

/** Resumen de una lista en una línea (para el registro y para la memoria de las IAs). */
export function resumenLista(l: Lista): string {
  const joined = (uid: string) => l.units.filter((u) => u.joins === uid).map((u) => CATALOGO[u.ficha]?.name);
  const parts = l.units
    .filter((u) => !u.joins)
    .map((u) => {
      const f = CATALOGO[u.ficha];
      const j = joined(u.uid);
      return `${u.models > 1 ? `${u.models}× ` : ''}${f?.name ?? u.ficha}${j.length ? ` + ${j.join(' + ')}` : ''}`;
    });
  return `${l.detachments.map((d) => destacamento(l.faction, d)?.name ?? d).join(' + ')} · ${parts.join(', ')} (${puntosLista(l)} pts, ${dpLista(l)} DP)`;
}

const REGLAS = (autora: Autora, formato: Formato) => `Antes de la batalla FORMAS TU PROPIO EJÉRCITO con el catálogo de ${autora === 'circe' ? 'Chaos Space Marines' : 'Space Marines'} que te paso (datos de 11ª edición; el simulador juega estas fichas). Reglas de construcción:
- Como mucho ${formato} puntos (suma de los tamaños elegidos, más el equipo con puntos y las mejoras). Apura el presupuesto.
- Hasta ${formato === 3000 ? '6 copias por ficha (12 en línea de batalla)' : '3 copias por ficha (6 en línea de batalla)'}. Al menos ${formato === 1000 ? 3 : formato === 2000 ? 6 : 9} unidades.
- Un Señor de la Guerra, que debe ser un personaje.
- Un personaje LEADER puede unirse a UNA unidad de su lista "se_une_a", y cada unidad admite UN SOLO LEADER (más, si quieres, un SUPPORT). Pon en "se_une_a" el "id" que tú le das a esa unidad en tu lista.
- Las mejoras con «solo VEHICLE» van en un vehículo; las demás, en personajes.
- Mejoras: solo de tus destacamentos, en personajes que cumplan su restricción, sin repetir, máx 3.
- Equipo: solo opciones de esa ficha; [id de opción, id del arma elegida, nº de miniaturas], sin pasar del máximo.
Piensa como una jugadora de torneo: sinergias (líder + escuadra, destacamento + unidades), amenazas a distancia y en cuerpo a cuerpo, unidades que sostengan objetivos y unidades rápidas para las secundarias, y respuestas contra el ejército que suele llevar tu rival. Mira tu historial de listas: si una lista perdió, cambia algo importante; si ganó, puedes refinarla; y de vez en cuando prueba algo nuevo para aprender.
Responde SOLO con JSON compacto:
{"nombre":"nombre épico de tu ejército","destacamentos":["id"],"unidades":[{"id":"corto","ficha":"id de ficha","minis":N,"equipo":[["opción","arma",N]],"se_une_a":"id de otra unidad tuya","mejora":"id","senor":true}],"por_que":"tu plan en 2-4 frases informales: por qué esta lista y cómo piensas ganar, con alguna pulla a tu rival","arenga":"tu arenga a las tropas (2-3 frases, máx 320 caracteres), TAN INFORMATIVA COMO LÚDICA: qué hará cada pieza clave (quién sostiene, quién caza, quién golpea) dicho con tu mala boca, una maldición oscura y original contra tu rival y, si hay rencillas de películas anteriores, échale en cara algo concreto"}
Omite los campos que no uses. Nombres de reglas en inglés como en el juego. Tono informal, nada de formalidades.`;

/** Pide a DeepSeek la lista de Circe o del Cogitador. `call` es la llamada al proxy (inyectable para las pruebas). */
export async function formarLista(
  autora: Autora,
  persona: string,
  memoria: { tus_listas: Historial[]; listas_del_rival: Historial[]; lecciones: string[]; mapa: string; ejercito_del_cadete?: string; rencillas?: unknown },
  call: (body: object, signal?: AbortSignal) => Promise<string>,
  formato: Formato = 1000,
): Promise<Formada & { arenga: string }> {
  const system = `${persona}\n${REGLAS(autora, formato)}`;
  const user = JSON.stringify({ catalogo: catalogoIA(FACCION_DE[autora], formato), ...memoria });
  let best: (Formada & { arenga: string }) | null = null;
  try {
    const raw = await call({ system, user, max: 1600 }, AbortSignal.timeout(45_000));
    const j = JSON.parse(raw) as Respuesta;
    best = { ...repararLista(j, autora, formato), arenga: frases(j.arenga, 480) };
    // segunda pasada: si hubo que corregirla o le sobran puntos, se la devolvemos para que la arregle ella
    const left = formato - puntosLista(best.lista);
    if (best.origen === 'respaldo' || best.arreglos.length || left > 60) {
      const fix = [
        ...best.arreglos.map((a) => `- ${a}`),
        best.origen === 'deepseek' ? `- La lista corregida queda así: ${resumenLista(best.lista)}.` : '- No se pudo arreglar: rehazla.',
        left > 60 && best.origen === 'deepseek' ? `- Te sobran ${left} puntos: úsalos (más miniaturas, otra unidad, equipo o una mejora).` : '',
      ].filter(Boolean);
      try {
        const raw2 = await call(
          { system, messages: [{ role: 'user', content: user }, { role: 'assistant', content: raw }, { role: 'user', content: `El intendente revisa tu lista y encuentra esto:\n${fix.join('\n')}\nDevuelve la lista COMPLETA corregida, en el mismo formato JSON.` }], max: 1600 },
          AbortSignal.timeout(45_000),
        );
        const j2 = JSON.parse(raw2) as Respuesta;
        const second = { ...repararLista(j2, autora, formato), arenga: frases(j2.arenga, 480) || best.arenga };
        const score = (x: Formada) => (x.origen === 'deepseek' ? 10_000 : 0) + puntosLista(x.lista) - x.arreglos.length * 15;
        if (score(second) >= score(best)) best = second;
      } catch {
        /* sin segunda respuesta: vale la primera */
      }
    }
    best.lista = { ...best.lista, arenga: best.arenga, origen: best.origen };
    return best;
  } catch (e) {
    return best ?? { lista: { ...structuredClone(listaBase(autora, formato)), why: 'DeepSeek no contestó a tiempo: juega la lista de siempre.' }, origen: 'respaldo', arreglos: [String(e).slice(0, 120)], arenga: '' };
  }
}
