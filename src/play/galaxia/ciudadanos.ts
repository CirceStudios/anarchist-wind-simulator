// 🏫 LOS CIUDADANOS ILUSTRES: gente que destacó y a la que su escuela impulsó desde pequeña. Se presentan a la
// Asamblea, hablan en ella y se puede charlar con cada uno (DeepSeek en su papel). Todo el mundo tiene sitio en el
// Anarquismo, y aquí se dan los buenos días a todo el que pasa.
import { L } from '../../i18n';
import { galaxy, save, type GState } from './estado';
import { eco } from './economia';
import { askJson } from './becquer';
import { escuelaSt, UMBRAL_TALENTO, type Ciudadano, type Familia } from './escuela';

/** Escuelas de cada sistema: niveles sumados (y el planeta de la mayor). */
export function escuelas(g: GState): { sys: string; cuerpo: string; lvl: number }[] {
  const by: Record<string, { sys: string; cuerpo: string; lvl: number; top: number }> = {};
  for (const [k, list] of Object.entries(eco(g).inst)) {
    const [sys, body] = k.split(':');
    for (const i of list)
      if (i.k === 'escuela') {
        const x = (by[sys] ??= { sys, cuerpo: '', lvl: 0, top: 0 });
        x.lvl += i.lvl;
        if (i.lvl > x.top) ((x.top = i.lvl), (x.cuerpo = galaxy(g).byId[sys]?.bodies.find((b) => b.id === body)?.name ?? body));
      }
  }
  return Object.values(by);
}

/** Cuenta el talento criado desde la última vez (una vez por jornada, al amanecer). Devuelve una línea para el
 *  amanecer si alguien empieza a destacar. Sin azar del juego: el mundo de origen sale de un hash de la jornada. */
export function cosechaTalento(g: GState): string | null {
  const e = escuelaSt(g);
  const es = escuelas(g);
  const total = es.reduce((a, x) => a + x.lvl, 0);
  const dias = Math.max(0, Math.min(10, g.turn - e.turn));
  e.turn = g.turn;
  e.semilla += total * dias;
  if (e.pendiente || e.semilla < UMBRAL_TALENTO || !es.length) return null;
  e.semilla -= UMBRAL_TALENTO;
  // el mundo de origen: más probable donde hay más escuela
  let h = (g.turn * 2654435761) >>> 0;
  h = (h ^ (h >>> 15)) % total;
  const from = es.find((x) => (h -= x.lvl) < 0) ?? es[0];
  e.pendiente = { sys: from.sys, turn: g.turn };
  void naceCiudadano(g);
  return L(
    `En la escuela de ${from.cuerpo} hablan de alguien que destaca desde niño y al que todos han empujado hacia arriba: hoy se presenta a la Asamblea.`,
    `At the school of ${from.cuerpo} they speak of someone who has stood out since childhood, whom everyone pushed upwards: today they present themselves to the Assembly.`,
  );
}

const FAMILIAS: Familia[] = ['arte', 'cuidado', 'oficio', 'ciencia', 'mando'];
const RESERVA = (): { nombre: string; fem: boolean; oficio: string; familia: Familia }[] => [
  { nombre: 'Nadia Corvo', fem: true, oficio: L('cineasta', 'filmmaker'), familia: 'arte' },
  { nombre: 'Tavo Lerma', fem: false, oficio: L('escultor', 'sculptor'), familia: 'arte' },
  { nombre: 'Irati Valdés', fem: true, oficio: L('ingeniera de forjas', 'forge engineer'), familia: 'oficio' },
  { nombre: 'Bruno Achával', fem: false, oficio: L('general de milicias', 'militia general'), familia: 'mando' },
  { nombre: 'Lía Montsant', fem: true, oficio: L('médica de barrio', 'neighbourhood doctor'), familia: 'cuidado' },
  { nombre: 'Ezequiel Rauda', fem: false, oficio: L('astrónomo', 'astronomer'), familia: 'ciencia' },
];

/** El narrador da vida a quien destaca: nombre, oficio, historia, carácter y su manera de dar los buenos días. */
export async function naceCiudadano(g: GState): Promise<Ciudadano | null> {
  const e = escuelaSt(g);
  const p = e.pendiente;
  if (!p) return null;
  const sysName = galaxy(g).byId[p.sys]?.name ?? '?';
  const cuerpo = escuelas(g).find((x) => x.sys === p.sys)?.cuerpo ?? sysName;
  const ya = e.ciudadanos.map((c) => `${c.nombre} (${c.oficio})`);
  const r = await askJson(
    L(
      `Creas personajes para «El Cuento del Rey» (Warhammer 40.000): las comunas anarquistas del Caos del Rey Anarquista, donde nadie posee las empresas (cada taller, mina o forja lo gestiona su asamblea de trabajadores y es de todos), la escuela es libre y a cada niño se le impulsa desde pequeño, todo el mundo tiene sitio y se dan los buenos días a todo el que pasa. Inventa a UNA persona que destacó desde niña en la escuela de ${cuerpo} (${sysName}) y hoy se presenta a la Asamblea. Puede ser de cualquier oficio: artista, cineasta, escultora, poeta, músico, actriz, arquitecta, ingeniero, agrónoma, minera, médica, maestra, cocinero, científica, astrónomo, piloto, almirante, general de milicias… Elige uno DISTINTO de los ya presentes y que sorprenda. Nada de nombres reales de personas. Responde SOLO JSON: {"nombre": "nombre y apellido inventados", "fem": true|false, "oficio": "su oficio en minúsculas", "familia": "arte|cuidado|oficio|ciencia|mando", "bio": "2-3 frases: qué la hizo destacar y cómo la escuela y su barrio la empujaron desde pequeña", "caracter": "3-6 palabras", "saludo": "cómo da los buenos días al Rey al cruzárselo, en una frase con raya de diálogo", "aspecto": "en INGLÉS, 40-70 palabras para pintar su retrato: edad, rasgos, pelo, ropa de trabajo de su oficio, un objeto de su oficio y algún detalle del Caos anarquista (tatuajes, un pañuelo rojo y negro, una runa)"}`,
      `You create characters for “The King’s Tale” (Warhammer 40,000): the Anarchist King’s Chaos anarchist communes, where nobody owns the enterprises (every workshop, mine or forge is run by its workers’ assembly and belongs to all), school is free and every child is encouraged from an early age, everyone has a place and everyone says good morning to whoever passes by. Invent ONE person who stood out as a child at the school of ${cuerpo} (${sysName}) and today presents themselves to the Assembly. Any trade: artist, filmmaker, sculptor, poet, musician, actor, architect, engineer, agronomist, miner, doctor, teacher, cook, scientist, astronomer, pilot, admiral, militia general… Pick one DIFFERENT from those present, and surprising. No real people's names. Reply ONLY JSON: {"nombre": "invented full name", "fem": true|false, "oficio": "their trade, lowercase", "familia": "arte|cuidado|oficio|ciencia|mando", "bio": "2-3 sentences: what made them stand out and how school and neighbourhood pushed them from childhood", "caracter": "3-6 words", "saludo": "how they greet the King in passing, one line of dialogue", "aspecto": "40-70 words to paint their portrait: age, features, hair, work clothes of their trade, an object of their trade and some anarchist-Chaos detail (tattoos, a red-and-black scarf, a rune)"}`,
    ),
    { ya_presentes: ya, mundo: sysName, escuela_en: cuerpo, jornada: g.turn },
    600,
  );
  const fb = RESERVA()[e.ciudadanos.length % RESERVA().length];
  const familia = FAMILIAS.includes(r?.familia as Familia) ? (r!.familia as Familia) : fb.familia;
  const s = (v: unknown, d: string) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 800) : d);
  const c: Ciudadano = {
    id: `c${g.turn}_${e.ciudadanos.length}_${Date.now().toString(36)}`, // único: el retrato se guarda por id
    nombre: s(r?.nombre, fb.nombre).slice(0, 60),
    fem: typeof r?.fem === 'boolean' ? r.fem : fb.fem,
    oficio: s(r?.oficio, fb.oficio).slice(0, 50),
    familia,
    sys: p.sys,
    cuerpo,
    desde: g.turn,
    bio: s(r?.bio, L(`Destacó desde niño en la escuela de ${cuerpo}; su barrio entero le empujó hasta aquí.`, `Stood out as a child at the school of ${cuerpo}; the whole neighbourhood pushed them here.`)),
    caracter: s(r?.caracter, L('curioso, testarudo, generoso', 'curious, stubborn, generous')).slice(0, 80),
    saludo: s(r?.saludo, L('—¡Buenos días, compañero Rey! —y sigue su camino con prisa.', '“Good morning, comrade King!” —and hurries on.')),
    ...(typeof r?.aspecto === 'string' && r.aspecto.trim() ? { aspecto: r.aspecto.trim().slice(0, 600) } : {}),
    chat: [],
  };
  e.ciudadanos = [...e.ciudadanos, c].slice(-40);
  e.pendiente = undefined;
  const { apunta, bi } = await import('./cuento');
  apunta(g, bi(`🏫 ${c.nombre}, ${c.oficio} criad${c.fem ? 'a' : 'o'} en la escuela de ${cuerpo}, se presentó a la Asamblea.`, `🏫 ${c.nombre}, ${c.oficio} raised at the school of ${cuerpo}, came before the Assembly.`));
  save();
  void pintaRetrato(c);
  return c;
}

/** 🎨 Gemini pinta su retrato (una vez: el servidor lo guarda en data/retratos/). Devuelve la URL o null. */
export async function pintaRetrato(c: Ciudadano): Promise<string | null> {
  if (c.retrato) return c.retrato;
  const prompt = `${c.fem ? 'A woman' : 'A man'}, ${c.oficio} (${c.caracter}). ${c.aspecto ?? c.bio}`;
  try {
    const r = await fetch('/api/imagen', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: `ciud_${c.id}`, prompt }), signal: AbortSignal.timeout(150_000) });
    const d = (await r.json().catch(() => null)) as { url?: string } | null;
    if (!r.ok || !d?.url) return null;
    c.retrato = d.url;
    save();
    return d.url;
  } catch {
    return null;
  }
}

export const AYUDA: Record<Familia, () => string> = {
  arte: () => L('+1 de moral en su mundo', '+1 morale on their world'),
  cuidado: () => L('+1 de moral en su mundo', '+1 morale on their world'),
  mando: () => L('+1 de moral en su mundo (orgullo de las milicias)', '+1 morale on their world (militia pride)'),
  oficio: () => L('+4 % de producción en su mundo', '+4% production on their world'),
  ciencia: () => L('+4 % de producción en su mundo', '+4% production on their world'),
};

/** Para el narrador de la Asamblea: quién se sienta hoy entre el público ilustre. */
export const ilustresEnSala = (g: GState) =>
  escuelaSt(g).ciudadanos.slice(-10).map((c) => `${c.nombre}, ${c.oficio} de ${c.cuerpo} (${c.caracter})`);

/** Charlas con un ciudadano ilustre: contesta en su papel, sabiendo lo que pasa en la sala. */
export async function hablarCiudadano(g: GState, id: string, texto: string, sala: unknown): Promise<string> {
  const c = escuelaSt(g).ciudadanos.find((x) => x.id === id);
  if (!c) return '';
  c.chat.push({ who: 'rey', text: texto.slice(0, 800), turn: g.turn });
  const r = await askJson(
    L(
      `Eres ${c.nombre}, ${c.oficio} de las comunas anarquistas del Caos del Rey Anarquista (Warhammer 40.000), criad${c.fem ? 'a' : 'o'} en la escuela libre de ${c.cuerpo}. Tu historia: ${c.bio} Tu carácter: ${c.caracter}. Allí nadie posee las empresas: los talleres, minas y forjas los gestionan sus asambleas y son de todos; tú le debes a tu escuela y a tu barrio lo que eres, y lo dices con orgullo. Hablas con el Rey de tú a tú, como un igual (la voz se la dio el pueblo); nunca le llamas majestad, alteza ni señor: «Rey» o «compañero», con tu oficio en la mirada: opinas, propones, criticas si toca. Saludas siempre con un buenos días si es la primera vez que le ves en la jornada. Español, 1 a 4 frases, tono hablado; los diálogos con raya. Nada de nombres reales. Responde SOLO JSON: {"texto": "…"}`,
      `You are ${c.nombre}, ${c.oficio} of the Anarchist King's Chaos anarchist communes (Warhammer 40,000), raised at the free school of ${c.cuerpo}. Your story: ${c.bio} Your character: ${c.caracter}. There nobody owns the enterprises: workshops, mines and forges are run by their assemblies and belong to all; you owe what you are to your school and neighbourhood, and say so proudly. You speak to the King as an equal (the people gave him his voice); never call him majesty, highness or lord: “King” or “comrade”, with your trade in your eyes: you give opinions, propose, criticise when needed. Always greet him with a good morning if it's the first time you see him that day. English, 1 to 4 sentences, spoken tone. No real names. Reply ONLY JSON: {"texto": "…"}`,
    ),
    { sala, charla: c.chat.slice(-10).map((m) => ({ quien: m.who === 'rey' ? 'el Rey' : 'tú', texto: m.text, jornada: m.turn })), jornada_de_hoy: g.turn },
    500,
  );
  const t = typeof r?.texto === 'string' && r.texto.trim() ? r.texto.trim().slice(0, 900) : L('—Perdona, Rey, se me ha ido el santo al cielo. ¿Qué decías?', '“Sorry, King, my mind wandered. What were you saying?”');
  c.chat.push({ who: 'yo', text: t, turn: g.turn });
  c.chat = c.chat.slice(-30);
  save();
  return t;
}
