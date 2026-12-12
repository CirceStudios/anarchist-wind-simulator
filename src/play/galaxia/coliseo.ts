// 🏟 El Coliseo de las Comunas: exhibiciones narradas y pintadas como una película (DeepSeek escribe el guion golpe a golpe).
// · Batalla de gladiadores: penados, orkos cautivos, bestias del disforme y campeones de las comunas.
// · 🍍 El Día de la Piña: un alto cargo imperial (capturado en batalla o comprado en el mercado de esclavos de los piratas)
//   sufre la tradición más grotesca de las comunas ante la multitud.
// · A la grada puede subir cualquier invitado de la corte: reacciona, y su alma lo recuerda.
// Nada aquí toca el orden de las tiradas: los nombres de los cautivos salen de un hash de la jornada.
import { L } from '../../i18n';
import { aplicar } from '../alma/alma';
import { slot, type Quien } from '../alma/red';
import { RETO_PREMIO, saveTemple, temple, type God } from '../templo';
import { askJson, nombreDe, quienEs } from './becquer';
import { eco } from './economia';
import { ECO } from './escala';
import { canPay, galaxy, gstate, log, pay, save, type GRes, type GState } from './estado';
type Bag = Partial<Record<GRes, number>>;
import { apunta, sentables } from './cuento';
import { pol } from './politica';

export type ShowKind = 'gladiadores' | 'pina';
export type Accion = 'entrada' | 'carga' | 'golpe' | 'sangre' | 'muerte' | 'pina' | 'ovacion' | 'abucheo' | 'invitado' | 'perdon';
export interface Golpe {
  t: string; // lo que se narra
  a: Accion;
  quien?: string;
  contra?: string;
}
export interface Cautivo {
  id: string;
  nombre: string;
  rango: string;
  origen: string;
  turn: number;
}
export interface Exhibicion {
  id: string;
  turn: number;
  kind: ShowKind;
  titulo: string;
  luchadores: string[];
  golpes: Golpe[];
  final: string;
  invitados: Quien[];
  cautivo?: string; // nombre y rango
  destino?: 'muere' | 'perdonado';
  efectos: string;
}
interface ColState {
  cautivos: Cautivo[];
  shows: Exhibicion[];
  last?: number;
  n: number;
}
export const col = (g: GState): ColState => ((g as GState & { col?: ColState }).col ??= { cautivos: [], shows: [], n: 0 });

export const COL_ESPERA = 3; // jornadas entre exhibiciones
export const CAUTIVO_PRECIO = 20 * ECO; // 2.000 de oro en el mercado de esclavos de Morvax
export const SHOW_COST: Record<ShowKind, Bag> = { gladiadores: { oro: 8 * ECO, bienes: 4 * ECO }, pina: { oro: 3 * ECO } };
export const SHOW_INFO: Record<ShowKind, { sign: string; name: () => string; text: () => string }> = {
  gladiadores: {
    sign: '⚔',
    name: () => L('Batalla de gladiadores', 'Gladiator battle'),
    text: () => L('Penados, orkos cautivos, bestias del disforme y campeones de las comunas, a muerte. +3 Respeto; a Khorne le encanta.', 'Convicts, captive orks, warp beasts and commune champions, to the death. +3 Respect; Khorne loves it.'),
  },
  pina: {
    sign: '🍍',
    name: () => L('El Día de la Piña', 'Pineapple Day'),
    text: () => L('Un alto cargo imperial cautivo y la tradición más grotesca de las comunas. +4 Respeto, Slaanesh y Khorne encantados; el Imperio se entera (+2 Amenaza).', 'A captive Imperial dignitary and the communes’ most grotesque tradition. +4 Respect, Slaanesh and Khorne delighted; the Imperium hears of it (+2 Threat).'),
  },
};

/** ¿Hay algún coliseo terminado en tus mundos? */
export const coliseos = (g: GState) => Object.entries(eco(g).inst).reduce((a, [, l]) => a + l.filter((i) => i.k === 'coliseo').length, 0);

// ───────── cautivos imperiales ─────────
const RANGOS = () =>
  L(
    'Lord Gobernador planetario|Comisario de regimiento|Inquisidor del Ordo Hereticus|Capitán de la Armada|Coronel de la Guardia Imperial|Ministro del Administratum|Canonesa de la Eclesiarquía|Almirante de flotilla|Archimagos del Mechanicum|Juez del Adeptus Arbites|Recaudador del Diezmo Imperial|Confesor de la Eclesiarquía',
    'Planetary Lord Governor|Regimental Commissar|Inquisitor of the Ordo Hereticus|Navy Captain|Imperial Guard Colonel|Administratum Minister|Ecclesiarchy Canoness|Flotilla Admiral|Mechanicum Archmagos|Adeptus Arbites Judge|Imperial Tithe Collector|Ecclesiarchy Confessor',
  ).split('|');
const NOMBRES = ['Augustin', 'Severus', 'Lucan', 'Ottavia', 'Cassius', 'Varro', 'Helvia', 'Maximilian', 'Drusus', 'Tiberia', 'Gaius', 'Aurelian', 'Bellona', 'Sabinus', 'Fulvia', 'Hadrianus'];
const APELLIDOS = ['Vorhaus', 'Kreel', 'Montague', 'Strael', 'Dravik', 'Oberon', 'Castellan', 'Vane', 'Marrowgate', 'Thorne', 'Halcyon', 'Grimaldus', 'Pell', 'Ravensworth', 'Caul', 'Ashfold'];
const h = (s: string) => {
  let x = 2166136261;
  for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619);
  return x >>> 0;
};
/** Un alto cargo imperial cae en tus manos (nombre y rango por hash: no toca las tiradas). */
export function capturar(g: GState, origen: string, rango?: string): Cautivo {
  const c = col(g);
  const k = `${g.seed}:${g.turn}:${c.n}`;
  const rs = RANGOS();
  const cv: Cautivo = {
    id: `c${c.n++}`,
    nombre: `${NOMBRES[h(k + 'n') % NOMBRES.length]} ${APELLIDOS[h(k + 'a') % APELLIDOS.length]}`,
    rango: rango ?? rs[h(k + 'r') % rs.length],
    origen,
    turn: g.turn,
  };
  c.cautivos = [...c.cautivos, cv].slice(-12);
  log(g, 'sistema', L(`⛓ Cautivo: ${cv.rango} ${cv.nombre} (${origen}). Espera en las mazmorras del Coliseo.`, `⛓ Captive: ${cv.rango} ${cv.nombre} (${origen}). Waiting in the Colosseum dungeons.`));
  return cv;
}
/** Tras vencer al Imperio, a veces cae un oficial (una de cada dos victorias navales; siempre al tomar un mundo). */
export function capturaTrasVictoria(g: GState, fac: string, donde: string, asalto = false): string | null {
  if (fac !== 'imperio') return null;
  if (!asalto && h(`${g.seed}:${g.turn}:${donde}:${col(g).n}`) % 2) return null;
  const cv = capturar(g, asalto ? L(`capturado al tomar ${donde}`, `captured taking ${donde}`) : L(`sacado de un pecio imperial en ${donde}`, `pulled from an Imperial wreck at ${donde}`), asalto ? RANGOS()[0] : undefined);
  return L(`⛓ Entre los restos sacan a ${cv.rango} ${cv.nombre}: va encadenado a las mazmorras del Coliseo.`, `⛓ From the wreckage they drag ${cv.rango} ${cv.nombre}: chained and sent to the Colosseum dungeons.`);
}
export function cautivoBlock(g: GState): string | null {
  return canPay(g, { oro: CAUTIVO_PRECIO }) ? null : L(`Te faltan ${Math.ceil(CAUTIVO_PRECIO - (g.res.oro ?? 0))} de oro.`, `You are ${Math.ceil(CAUTIVO_PRECIO - (g.res.oro ?? 0))} gold short.`);
}
/** ⛓ Compra un alto cargo imperial en el mercado de esclavos de los piratas. */
export function comprarCautivo(): string | null {
  const g = gstate();
  if (!g) return L('No hay cruzada.', 'No active crusade.');
  const why = cautivoBlock(g);
  if (why) return why;
  pay(g, { oro: CAUTIVO_PRECIO });
  capturar(g, L('comprado en el mercado de esclavos de Morvax', 'bought at Morvax’s slave market'));
  save();
  return null;
}

// ───────── exhibiciones ─────────
export function showBlock(g: GState, kind: ShowKind, cautivo?: string): string | null {
  if (!coliseos(g)) return L('Primero levanta un Coliseo en alguno de tus mundos.', 'First build a Colosseum on one of your worlds.');
  const c = col(g);
  if (c.last !== undefined && g.turn - c.last < COL_ESPERA) return L(`La arena aún se limpia de la última: faltan ${COL_ESPERA - (g.turn - c.last)} jornadas.`, `The arena is still being cleaned from the last one: ${COL_ESPERA - (g.turn - c.last)} days left.`);
  if (kind === 'pina' && !c.cautivos.some((x) => x.id === cautivo)) return L('Hace falta un alto cargo imperial cautivo (captúralo en batalla o cómpralo a los piratas).', 'You need a captive Imperial dignitary (capture one in battle or buy one from the pirates).');
  if (!canPay(g, SHOW_COST[kind])) return L('No llegas al coste de la exhibición.', 'You cannot afford the exhibition.');
  return null;
}
const ACCIONES: Accion[] = ['entrada', 'carga', 'golpe', 'sangre', 'muerte', 'pina', 'ovacion', 'abucheo', 'invitado', 'perdon'];
function guionLocal(kind: ShowKind, cv: Cautivo | undefined, inv: string[]): { titulo: string; luchadores: string[]; golpes: Golpe[]; final: string; destino: 'muere' | 'perdonado' } {
  if (kind === 'pina' && cv) {
    const v = `${cv.rango} ${cv.nombre}`;
    return {
      titulo: L(`El Día de la Piña de ${cv.nombre}`, `${cv.nombre}’s Pineapple Day`),
      luchadores: [v, L('el Verdugo de las Comunas', 'the Communes’ Executioner')],
      golpes: [
        { a: 'entrada', quien: v, t: L(`Arrastran a ${v} hasta el centro de la arena, todavía con las medallas puestas.`, `They drag ${v} to the centre of the arena, medals still pinned on.`) },
        { a: 'abucheo', t: L('La grada le escupe siglos de diezmos.', 'The stands spit centuries of tithes at him.') },
        { a: 'entrada', quien: L('el Verdugo de las Comunas', 'the Communes’ Executioner'), t: L('Entra el Verdugo con la piña en alto, como un cáliz.', 'The Executioner enters holding the pineapple high, like a chalice.') },
        { a: 'pina', quien: L('el Verdugo de las Comunas', 'the Communes’ Executioner'), contra: v, t: L('Y la tradición se cumple, con hojas y todo. El alarido se oye hasta en Terra.', 'And tradition is fulfilled, leaves and all. The scream is heard as far as Terra.') },
        { a: 'ovacion', t: L('Roca Negra entera se pone en pie.', 'All of Black Rock rises to its feet.') },
        ...(inv.length ? [{ a: 'invitado' as const, quien: inv[0], t: L(`${inv[0]} no aparta la vista ni un instante.`, `${inv[0]} never looks away for a moment.`) }] : []),
        { a: 'muerte', quien: v, t: L(`${v} se desploma sobre la arena, más humilde que nunca.`, `${v} collapses onto the sand, humbler than ever.`) },
      ],
      final: L('Las comunas cantan hasta el amanecer. Nadie en el Imperio volverá a comer piña.', 'The communes sing until dawn. No one in the Imperium will ever eat pineapple again.'),
      destino: 'muere',
    };
  }
  const a = L('Brakka el Orko', 'Brakka the Ork');
  const b = L('Sera Hierro-Roto, campeona de la comuna de los astilleros', 'Sera Broken-Iron, champion of the shipyard commune');
  return {
    titulo: L('Sangre en la arena de Roca Negra', 'Blood on the sands of Black Rock'),
    luchadores: [a, b],
    golpes: [
      { a: 'entrada', quien: a, t: L(`${a} sale rugiendo, con una hacha más grande que un hombre.`, `${a} charges out roaring, with an axe bigger than a man.`) },
      { a: 'entrada', quien: b, t: L(`${b} le espera con dos cuchillas y una sonrisa.`, `${b} waits with two blades and a smile.`) },
      { a: 'carga', quien: a, contra: b, t: L('El orko carga como un tren de carga.', 'The ork charges like a freight train.') },
      { a: 'golpe', quien: b, contra: a, t: L('Ella se agacha y le abre el costado.', 'She ducks and opens his side.') },
      { a: 'sangre', contra: a, t: L('La sangre verde salpica la primera fila.', 'Green blood splashes the front row.') },
      { a: 'ovacion', t: L('La grada ruge.', 'The stands roar.') },
      { a: 'golpe', quien: a, contra: b, t: L('Un revés del hacha la manda contra la pared.', 'A backhand of the axe slams her into the wall.') },
      { a: 'carga', quien: b, contra: a, t: L('Se levanta escupiendo dientes y salta a su cuello.', 'She gets up spitting teeth and leaps for his neck.') },
      { a: 'muerte', quien: a, t: L('La cabeza del orko rueda hasta los pies del palco.', 'The ork’s head rolls to the foot of the royal box.') },
      { a: 'ovacion', t: L('¡Hierro-Roto! ¡Hierro-Roto!', 'Broken-Iron! Broken-Iron!') },
    ],
    final: L('La campeona alza la cabeza del orko hacia el palco del Rey.', 'The champion raises the ork’s head toward the King’s box.'),
    destino: 'muere',
  };
}
/** Monta la exhibición: cobra, DeepSeek escribe el guion golpe a golpe y se aplican los efectos (Respeto, dioses, invitados). */
export async function montarExhibicion(kind: ShowKind, opts: { cautivo?: string; invitados?: Quien[]; deseo?: string } = {}): Promise<Exhibicion | { err: string }> {
  const g0 = gstate();
  if (!g0) return { err: L('No hay cruzada.', 'No active crusade.') };
  const why = showBlock(g0, kind, opts.cautivo);
  if (why) return { err: why };
  const cv = col(g0).cautivos.find((x) => x.id === opts.cautivo);
  const invs = (opts.invitados ?? []).filter((q) => sentables(g0).includes(q)).slice(0, 4);
  pay(g0, SHOW_COST[kind]);
  col(g0).last = g0.turn;
  save();
  const inv = invs.map((q) => ({ id: q, nombre: nombreDe(g0, q), quien_es: quienEs(g0, q) }));
  const j = await askJson(
    `${L(
      'Escribes el GUION de una exhibición en el Coliseo de las Comunas de Roca Negra (Warhammer 40.000: comunas anarquistas del Caos sublevadas contra el Imperio). Es una película: cada golpe es un plano que se pinta en tiempo real en la arena. Tono grimdark, MUY sangriento y visceral (tajos, vísceras, sangre que salpica la grada, miembros cercenados), con humor negro de taberna; la multitud vive cada golpe. Narrador omnisciente en tercera persona, español de España, frases cortas y potentes.',
      'You write the SCRIPT of an exhibition in the Communes’ Colosseum on Black Rock (Warhammer 40,000: Chaos anarchist communes risen against the Imperium). It is a film: each beat is a shot painted live in the arena. Grimdark tone, VERY bloody and visceral (slashes, guts, blood splashing the stands, severed limbs), with tavern-style black humour; the crowd lives every blow. Omniscient third-person narrator, English, short punchy sentences.',
    )}\n${
      kind === 'pina'
        ? L(
            'Es EL DÍA DE LA PIÑA: la tradición más grotesca de las comunas. El cautivo (un alto cargo imperial) es exhibido y humillado ante el pueblo, y el Verdugo de las Comunas le introduce una piña por el recto, con hojas y todo, entre el delirio de la grada. Humor negro brutal y humillación, pero SIN contenido sexual ni erótico: es castigo y escarnio público. Antes puede haber un combate desigual o una parodia de juicio. Al final la multitud decide: muere o es perdonado (y devuelto al Imperio como mensaje).',
            'It is PINEAPPLE DAY: the communes’ most grotesque tradition. The captive (an Imperial dignitary) is paraded and humiliated before the people, and the Communes’ Executioner shoves a pineapple up his rectum, leaves and all, as the stands go wild. Brutal black humour and humiliation, but NO sexual or erotic content: it is punishment and public scorn. Before it there may be an unequal fight or a mock trial. At the end the crowd decides: he dies or is spared (and sent back to the Imperium as a message).',
          )
        : L(
            'Es una BATALLA DE GLADIADORES: dos a cuatro luchadores con nombre y carácter (penados, orkos cautivos, bestias del disforme, campeones de las comunas, algún mutante), a muerte, con giros y una muerte final memorable.',
            'It is a GLADIATOR BATTLE: two to four named fighters with character (convicts, captive orks, warp beasts, commune champions, some mutant), to the death, with twists and a memorable final kill.',
          )
    }\n${L(
      'Si hay invitados en el palco, cada uno reacciona al menos una vez según su carácter (golpe con "a":"invitado" y "quien" = su nombre). Si el Rey pidió algo en "deseo_del_rey", inclúyelo. 10 a 16 golpes. Cada golpe: "t" (1 o 2 frases), "a" (una de: entrada, carga, golpe, sangre, muerte, pina, ovacion, abucheo, invitado, perdon), "quien" y "contra" (nombres exactos de "luchadores" o de invitados) cuando corresponda; en "muerte", "quien" es quien mata y "contra" quien muere (sin "contra" si muere solo). "pina" solo en el Día de la Piña. Responde SOLO JSON: {"titulo":"…","luchadores":["nombre",…],"golpes":[{"t":"…","a":"…","quien":"…","contra":"…"}],"final":"un párrafo de 2 a 4 frases que cierre la escena","destino":"muere|perdonado","reacciones":[{"id":"id del invitado","texto":"lo que dice al salir, una frase","cambios":{"afecto":0,"respeto":0,"irritacion":0}}]}',
      'If there are guests in the box, each reacts at least once according to their character (beat with "a":"invitado" and "quien" = their name). If the King asked for something in "deseo_del_rey", include it. 10 to 16 beats. Each beat: "t" (1 or 2 sentences), "a" (one of: entrada, carga, golpe, sangre, muerte, pina, ovacion, abucheo, invitado, perdon), "quien" and "contra" (exact names from "luchadores" or guests) where fitting; in "muerte", "quien" is the killer and "contra" the one who dies (no "contra" if they die alone). "pina" only on Pineapple Day. Reply ONLY JSON: {"titulo":"…","luchadores":["name",…],"golpes":[{"t":"…","a":"…","quien":"…","contra":"…"}],"final":"a 2 to 4 sentence paragraph closing the scene","destino":"muere|perdonado","reacciones":[{"id":"guest id","texto":"what they say on leaving, one sentence","cambios":{"afecto":0,"respeto":0,"irritacion":0}}]}',
    )}`,
    {
      tipo: kind,
      cautivo: cv ? { nombre: cv.nombre, rango: cv.rango, de_donde_viene: cv.origen } : null,
      invitados_en_el_palco: inv,
      deseo_del_rey: (opts.deseo ?? '').slice(0, 240),
      coliseos_del_rey: coliseos(g0),
      jornada: g0.turn,
    },
    1600,
  );
  const g = gstate();
  if (!g) return { err: L('No hay cruzada.', 'No active crusade.') };
  const loc = guionLocal(kind, cv, inv.map((x) => x.nombre));
  const golpes: Golpe[] = Array.isArray(j?.golpes)
    ? (j.golpes as Record<string, unknown>[])
        .filter((x) => typeof x?.t === 'string' && x.t.trim())
        .slice(0, 18)
        .map((x) => ({ t: String(x.t).trim().slice(0, 400), a: ACCIONES.includes(x.a as Accion) && !(x.a === 'pina' && kind !== 'pina') ? (x.a as Accion) : 'golpe', quien: typeof x.quien === 'string' ? x.quien.slice(0, 80) : undefined, contra: typeof x.contra === 'string' ? x.contra.slice(0, 80) : undefined }))
    : [];
  const ok = golpes.length >= 4;
  const destino: 'muere' | 'perdonado' = ok ? (j?.destino === 'perdonado' ? 'perdonado' : 'muere') : loc.destino;
  const c = col(g);
  // efectos
  const p = pol(g);
  const resp = kind === 'pina' ? 4 : 3;
  p.respect = Math.min(100, p.respect + resp);
  const t = temple();
  const fav: Partial<Record<God, number>> = kind === 'pina' ? { slaanesh: RETO_PREMIO, khorne: 2 } : { khorne: RETO_PREMIO, slaanesh: 1 };
  for (const [gd, v] of Object.entries(fav) as [God, number][]) t.favor[gd] = Math.max(0, Math.min(100, t.favor[gd] + v));
  saveTemple();
  if (kind === 'pina') g.threat += 2;
  if (cv) c.cautivos = c.cautivos.filter((x) => x.id !== cv.id);
  // los invitados lo recuerdan
  const reacciones = Array.isArray(j?.reacciones) ? (j.reacciones as Record<string, unknown>[]) : [];
  const dijeron: string[] = [];
  for (const q of invs) {
    const r = reacciones.find((x) => x?.id === q) ?? {};
    const s = slot(g, q);
    aplicar(s.ficha, s.alma, { texto: r.texto ?? '', cambios: r.cambios ?? {}, tono: 'euforico' }, g.turn);
    if (typeof r.texto === 'string' && r.texto.trim()) dijeron.push(`${nombreDe(g, q)}: «${r.texto.trim().slice(0, 200)}»`);
  }
  const titulo = ok && typeof j?.titulo === 'string' ? j.titulo.trim().slice(0, 120) : loc.titulo;
  const efectos = L(
    `+${resp} Respeto · ${Object.entries(fav).map(([gd, v]) => `${gd} +${v}`).join(' · ')}${kind === 'pina' ? ' · +2 Amenaza' : ''}`,
    `+${resp} Respect · ${Object.entries(fav).map(([gd, v]) => `${gd} +${v}`).join(' · ')}${kind === 'pina' ? ' · +2 Threat' : ''}`,
  );
  const ex: Exhibicion = {
    id: `x${c.shows.length}_${g.turn}`,
    turn: g.turn,
    kind,
    titulo,
    luchadores: ok && Array.isArray(j?.luchadores) ? (j.luchadores as unknown[]).filter((x) => typeof x === 'string').slice(0, 6).map(String) : loc.luchadores,
    golpes: ok ? golpes : loc.golpes,
    final: ok && typeof j?.final === 'string' ? j.final.trim().slice(0, 900) : loc.final,
    invitados: invs,
    cautivo: cv ? `${cv.rango} ${cv.nombre}` : undefined,
    destino: kind === 'pina' ? destino : undefined,
    efectos: dijeron.length ? `${efectos}\n${dijeron.join('\n')}` : efectos,
  };
  c.shows = [...c.shows, ex].slice(-12);
  const n = L(
    `🏟 ${SHOW_INFO[kind].sign} ${titulo}${cv ? ` (${cv.rango} ${cv.nombre}, ${destino === 'muere' ? 'muere en la arena' : 'perdonado y devuelto al Imperio'})` : ''}${invs.length ? `, con ${invs.map((q) => nombreDe(g, q)).join(', ')} en el palco` : ''}: ${efectos}.`,
    `🏟 ${SHOW_INFO[kind].sign} ${titulo}${cv ? ` (${cv.rango} ${cv.nombre}, ${destino === 'muere' ? 'dies in the arena' : 'spared and sent back to the Imperium'})` : ''}${invs.length ? `, with ${invs.map((q) => nombreDe(g, q)).join(', ')} in the box` : ''}: ${efectos}.`,
  );
  log(g, 'sistema', n);
  g.diario = [...(g.diario ?? []), { turn: g.turn, text: n }].slice(-900);
  apunta(g, { es: `En el Coliseo: ${titulo}${invs.length ? ` (con ${invs.map((q) => nombreDe(g, q)).join(', ')})` : ''}.`, en: `At the Colosseum: ${titulo}${invs.length ? ` (with ${invs.map((q) => nombreDe(g, q)).join(', ')})` : ''}.` });
  save();
  return ex;
}
/** Para el panel: el nombre del mundo con coliseo (el primero). */
export function mundoColiseo(g: GState): string | null {
  const key = Object.entries(eco(g).inst).find(([, l]) => l.some((i) => i.k === 'coliseo'))?.[0];
  return key ? galaxy(g).byId[key.split(':')[0]]?.name ?? null : null;
}
