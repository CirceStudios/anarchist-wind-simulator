// 📻 Voces de los capitanes en el radar naval: en los momentos clave de la batalla (la orden de apertura, escudos que
// caen, lanchas de abordaje, capturas, naves que estallan) un capitán grita por el vox. DeepSeek escribe las frases
// de cada batalla a partir de lo que pasa en ella (si no responde, hay frases de reserva) y se leen con la voz
// propia: tu capitán con la voz «capitan» y los enemigos con la de su facción (Brandt, Austral, Grakkuz, Vhorska).
import { L } from '../i18n';
import type { Ent, NavalEv, NavalRecord, Orden } from './galaxia/naval';
import type { VoiceRole } from './voice';

export interface Grito {
  t: number; // segundo de la batalla
  side: 'P' | 'E';
  text: string;
  role: VoiceRole;
}
type Mom = { t: number; side: 'P' | 'E'; kind: string; ship?: string; foe?: string };

export const enemyVoice = (fac: string): VoiceRole => (fac === 'tau' ? 'austral' : fac === 'orkos' ? 'grakkuz' : fac === 'piratas' || fac === 'libre' ? 'vhorska' : 'brandt');
const FAC_DESC: Record<string, string> = {
  imperio: 'la Armada Imperial',
  tau: "la Flota Aérea t'au",
  orkos: 'los chatarreroz orkoz',
  piratas: 'piratas del vacío',
  libre: 'piratas del vacío',
  defensa: 'las defensas orbitales imperiales',
};

/** Los momentos de la batalla que merecen un grito (espaciados para que no se pisen). */
export function moments(rec: NavalRecord, evs: NavalEv[], ents: Ent[]): Mom[] {
  const name = (id?: number) => (id === undefined ? undefined : ents[id]?.name);
  const out: Mom[] = [{ t: 0.6, side: 'P', kind: `inicio_${rec.ours.orden ?? 'avance'}` }, { t: 4.6, side: 'E', kind: 'inicio' }];
  const big = (id: number) => !ents[id]?.fighter && !ents[id]?.boat;
  for (const e of evs) {
    if (!big(e.id)) continue;
    const ours = ents[e.id]?.orig === 'P';
    if (e.k === 'shDown' && e.t > 4) out.push({ t: e.t, side: ours ? 'P' : 'E', kind: 'escudos_caidos', ship: name(e.id) });
    else if (e.k === 'launch') out.push({ t: e.t, side: ents[e.id]?.side === 'P' ? 'P' : 'E', kind: 'lanchas', ship: name(e.id), foe: name(e.by) });
    else if (e.k === 'board') out.push({ t: e.t, side: ours ? 'P' : 'E', kind: 'intrusos', ship: name(e.id) });
    else if (e.k === 'capture') out.push({ t: e.t, side: e.side === 'P' ? 'P' : 'E', kind: 'captura', ship: name(e.id) });
    else if (e.k === 'repel') out.push({ t: e.t, side: ours ? 'P' : 'E', kind: 'rechazo', ship: name(e.id) });
    else if (e.k === 'boom') out.push({ t: e.t, side: ours ? 'P' : 'E', kind: 'perdida', ship: name(e.id) });
    else if (e.k === 'abandon') out.push({ t: e.t, side: ents[e.id]?.side === 'P' ? 'P' : 'E', kind: 'abandonar', ship: name(e.id) });
    else if (e.k === 'asalto') out.push({ t: e.t, side: ours ? 'E' : 'P', kind: 'asalto', ship: name(e.id) });
    else if (e.k === 'jumpStart') out.push({ t: e.t, side: ours ? 'P' : 'E', kind: 'salto', ship: name(e.id) });
  }
  // prioridad: capturas y pérdidas antes que escudos; como mucho uno cada 3 s
  const pri = (k: string) => (k.startsWith('inicio') ? 0 : k === 'abandonar' || k === 'captura' || k === 'asalto' ? 1 : k === 'perdida' ? 1.5 : k === 'lanchas' || k === 'intrusos' ? 2 : 3);
  const pick: Mom[] = [];
  for (const m of [...out].sort((a, b) => pri(a.kind) - pri(b.kind) || a.t - b.t)) {
    if (pick.length >= 10) break;
    if (pick.some((p) => Math.abs(p.t - m.t) < 3)) continue;
    pick.push(m);
  }
  return pick.sort((a, b) => a.t - b.t);
}

// ───────── frases de reserva ─────────
const INICIO: Record<Orden, () => string> = {
  avance: () => L('¡Todas las naves, a por ellos! Atrapadlos por el flanco y despedazadlos en fuego cruzado.', 'All ships, at them! Catch them on the flank and tear them apart in crossfire.'),
  distancia: () => L('Mantened la distancia. Que vengan ellos a morir bajo nuestras baterías.', 'Keep your distance. Let them come and die under our batteries.'),
  quemarropa: () => L('¡Avante a toda máquina! Quiero verles el blanco de los ojos antes de abrir fuego.', 'Full speed ahead! I want to see the whites of their eyes before we fire.'),
  abordar: () => L('¡Preparad las cápsulas de abordaje! ¡Que la infantería de choque se gane el botín!', 'Ready the boarding pods! Let the shock troops earn their plunder!'),
  escolta: () => L('Cerrad filas alrededor de los civiles. Ni un disparo llega a los cargueros.', 'Close ranks around the civilians. Not one shot reaches the freighters.'),
  concentrar: () => L('Todas las baterías sobre el blanco marcado. Fuego concentrado, ¡ya!', 'All batteries on the marked target. Concentrated fire, now!'),
  pantalla: () => L('Corbetas, cerrad la pantalla. Ni un caza ni una lancha toca a las naves grandes.', 'Corvettes, close the screen. Not one fighter or boat touches the capital ships.'),
  escudos: () => L('¡Toda la energía a los escudos principales! Aguantamos y luego mordemos.', 'All power to the main shields! We hold, then we bite.'),
};
const FOE_INICIO: Record<string, () => string> = {
  imperio: () => L('En nombre del Emperador: destruid a los herejes. Sin piedad.', 'In the Emperor’s name: destroy the heretics. No mercy.'),
  defensa: () => L('Baterías orbitales, objetivos fijados. Abrid fuego.', 'Orbital batteries, targets locked. Open fire.'),
  tau: () => L('Por el Bien Supremo. Mantengan la formación y disparen desde lejos.', 'For the Greater Good. Hold formation and fire from range.'),
  orkos: () => L('¡WAAAGH! ¡A por loz rojoz, chicoz! ¡Embeztidlez!', 'WAAAGH! Get da red ’uns, boyz! Ram ’em!'),
  piratas: () => L('¡Al abordaje, perros! ¡Todo lo que brille es nuestro!', 'Board them, dogs! Everything that shines is ours!'),
};
function reserva(m: Mom, fac: string): string {
  const s = m.ship ?? L('la nave', 'the ship');
  const P = m.side === 'P';
  switch (m.kind.startsWith('inicio_') ? 'inicio_p' : m.kind) {
    case 'inicio_p':
      return (INICIO[m.kind.slice(7) as Orden] ?? INICIO.avance)();
    case 'inicio':
      return (FOE_INICIO[fac] ?? FOE_INICIO.imperio)();
    case 'escudos_caidos':
      return P ? L('¡Capitán, han caído nuestros escudos! ¡No aguantaremos mucho más!', 'Captain, our shields are down! We can’t hold much longer!') : L(`¡Escudos caídos en la ${s}! ¡Desviad energía, rápido!`, `Shields down on the ${s}! Divert power, quickly!`);
    case 'lanchas':
      return P ? L('¡Lanchas fuera! ¡Clavadlas en su casco y tomad el puente!', 'Craft away! Drive them into their hull and take the bridge!') : L('¡Lanzad las lanchas! ¡Que prueben nuestro acero en sus pasillos!', 'Launch the craft! Let them taste our steel in their corridors!');
    case 'intrusos':
      return P ? L(`¡Intrusos a bordo de la ${s}! ¡Sellad las compuertas y repeled el abordaje!`, `Intruders aboard the ${s}! Seal the hatches and repel boarders!`) : L(`¡Están dentro de la ${s}! ¡Defended el puente a toda costa!`, `They’re inside the ${s}! Defend the bridge at all costs!`);
    case 'captura':
      return P ? L(`¡El puente de la ${s} es nuestro! ¡Izad la bandera negra!`, `The bridge of the ${s} is ours! Raise the black flag!`) : L(`¡La ${s} es nuestra! ¡Que no quede uno de esos piratas vivo!`, `The ${s} is ours! Leave none of those pirates alive!`);
    case 'rechazo':
      return P ? L(`Abordaje rechazado en la ${s}. Limpiad los pasillos.`, `Boarding repelled on the ${s}. Clear the corridors.`) : L('¡Nos han echado a patadas! ¡Reagrupad las escuadras!', 'They’ve kicked us out! Regroup the squads!');
    case 'asalto':
      return P
        ? L(`¡Masa crítica a bordo de la ${s}! ¡Al puente, sin piedad!`, `Critical mass aboard the ${s}! To the bridge, no mercy!`)
        : L(`¡Están por todas partes en la ${s}! ¡Defended el puente!`, `They’re everywhere aboard the ${s}! Defend the bridge!`);
    case 'salto':
      return P
        ? L(`Aquí la ${s}: no aguantamos más. ¡Cargando el salto, cubridnos!`, `This is the ${s}: we can’t hold. Charging the jump, cover us!`)
        : L(`¡La ${s} intenta huir al hiperespacio! ¡Que no escape!`, `The ${s} is trying to jump to warp! Don’t let her escape!`);
    case 'abandonar':
      return P
        ? L(`¡Aquí la ${s}! ¡El reactor se desboca! ¡Abandonad la nave, todos a las cápsulas!`, `This is the ${s}! The reactor is going critical! Abandon ship, everyone to the pods!`)
        : L(`¡La ${s} está perdida! ¡A las cápsulas, rápido!`, `The ${s} is lost! To the pods, quickly!`);
    case 'perdida':
      return P ? L(`¡Hemos perdido la ${s}! ¡Vengadla!`, `We’ve lost the ${s}! Avenge her!`) : L(`¡La ${s} se parte en dos! ¡Mantened la línea!`, `The ${s} is breaking apart! Hold the line!`);
    default:
      return '';
  }
}

const cache = new Map<string, Grito[]>();
const KEY = 'aw-gritos';
function stored(id: string): Grito[] | null {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, Grito[]>;
    return all[id] ?? null;
  } catch {
    return null;
  }
}
function store(id: string, g: Grito[]) {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, Grito[]>;
    all[id] = g;
    const keys = Object.keys(all);
    for (const k of keys.slice(0, Math.max(0, keys.length - 30))) delete all[k];
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* sin almacenamiento */
  }
}

/** Las frases de reserva (al instante); gritosIA las mejora con DeepSeek. */
export function gritosBase(rec: NavalRecord, ms: Mom[]): Grito[] {
  const fac = rec.theirs.fac;
  return ms.map((m) => ({ t: m.t, side: m.side, text: reserva(m, fac), role: m.side === 'P' ? 'capitan' : enemyVoice(fac) }));
}

/** DeepSeek escribe los gritos de esta batalla (una vez; se guardan). */
export async function gritosIA(rec: NavalRecord, ms: Mom[]): Promise<Grito[] | null> {
  const ck = `${rec.id}-${rec.asaltos?.length ?? 0}${rec.pausa ? 'p' : ''}-${L('es', 'en')}`;
  const have = cache.get(ck) ?? stored(ck);
  if (have) return have;
  const fac = rec.theirs.fac;
  const sys = L(
    `Eres el guionista de las comunicaciones de vox de una batalla naval de Warhammer 40.000. Escribe lo que gritan los capitanes por el vox en cada momento: frases cortas (de 6 a 16 palabras), urgentes, de jerga naval grimdark, en español de España. Los del bando P son capitanes de The Anarchist Wind (marines del Caos anarquistas; su señor es el Rey Anarquista; bandera negra). Los del bando E son de ${FAC_DESC[fac] ?? fac}: habla como ellos${fac === 'orkos' ? ' (los orkos hablan con zetas: «loz chicoz»)' : ''}. Varía las frases, nada de repetir. Sin emojis ni acotaciones. Responde SOLO con JSON: {"lineas":[{"i":0,"texto":"..."}]}`,
    `You write the vox chatter of a Warhammer 40,000 naval battle. Write what the captains shout over the vox at each moment: short lines (6 to 16 words), urgent, grimdark naval jargon, in English. Side P are captains of The Anarchist Wind (anarchist Chaos Space Marines; their lord is the Anarchist King; black flag). Side E belong to ${fac}: speak like them${fac === 'orkos' ? ' (orks speak with heavy ork slang: "da boyz")' : ''}. Vary the lines, no repeats. No emojis or stage directions. Respond ONLY with JSON: {"lineas":[{"i":0,"texto":"..."}]}`,
  );
  const user = {
    lugar: rec.where,
    flota_P: rec.ours.name,
    orden_P: rec.ours.orden ?? 'avance',
    flota_E: rec.theirs.name,
    momentos: ms.map((m, i) => ({ i, segundo: Math.round(m.t), bando: m.side, que: m.kind, nave: m.ship, ejemplo: reserva(m, fac) })),
  };
  try {
    const r = await fetch('/api/cogitador', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ system: sys, user: JSON.stringify(user), max: 700 }),
      signal: AbortSignal.timeout(30000),
    });
    const d = (await r.json()) as { content?: string };
    if (!r.ok || !d.content) return null;
    const j = JSON.parse(d.content) as { lineas?: { i?: number; texto?: string }[] };
    const base = gritosBase(rec, ms);
    for (const l of j.lineas ?? []) {
      const i = Number(l.i);
      const tx = String(l.texto ?? '').trim();
      if (base[i] && tx.length > 4 && tx.length < 220) base[i] = { ...base[i], text: tx };
    }
    cache.set(ck, base);
    store(ck, base);
    return base;
  } catch {
    return null;
  }
}
