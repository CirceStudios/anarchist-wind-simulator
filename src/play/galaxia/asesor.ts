// ☩ EL COGITADOR MALDITO, asesora de la Gran Cruzada.
// - ASUNTOS: una lista calculada aquí (sin IA, al instante) de lo que necesita tu atención: investigación sin elegir,
//   tropas y flotas ociosas, mano de obra parada, recursos varados, astilleros vacíos, llamadas, incursiones…
// - CONSEJO: tras cada turno DeepSeek lee la galaxia y los asuntos y te aconseja con su voz (Polly). Al empezar la
//   campaña (o si no has hecho el turbotutorial) es EXHAUSTIVA; después, solo habla cuando hay algo serio o cada
//   pocos turnos, y en una o dos frases.
// - PREGUNTAS: chat directo con ella, contestado por DeepSeek y narrado por Polly.
import { almaPrompt, aplicar, extraMsg, freshAlma, type Alma, type Tono } from '../alma/alma';
import { COGITADORA } from '../alma/fichas';
import { contextoRed, trasCharla } from '../alma/red';
import { L } from '../../i18n';
import { MEM_PROMPT, remember } from './vinculos';
import { galaxy, galaxySnapshot, GRES_INFO, gstate, mineSys, ownerOf, save, visibleSet, type GState } from './estado';
import { ECO, fmt } from './escala';
import { buildersAt, jobStalled, queueOf, shortages } from './economia';
import { lg, piracy } from './logistica';
import { AGENDA, pol } from './politica';
import { gu } from './guerra';
import { ta } from './taller';
import { economy } from './economia';
import { fl, type Patrol } from './flotas';
import { emp, pendingRevelations, researchNow, researchOptions, researchSources } from './empireo';
import { atPeace, LEADER, pendingCalls, RIVALS } from './diplomacia';
import { pasosState } from './pasos';
import { INTEL_COST, planKnown } from './agentes';
import { other } from './gen';
import { st as llamaSt } from './llama';

export type Sev = 'urgente' | 'aviso' | 'idea';
export type Go = { kind: 'sys' | 'fleet' | 'empireo' | 'comms' | 'pasos' | 'intel' | 'gobierno' | 'guerra'; id?: string };
export interface Alert {
  id: string;
  sev: Sev;
  icon: string;
  text: string;
  go?: Go;
}
export interface CogMsg {
  who: 'rey' | 'cog';
  text: string;
  turn: number;
  tono?: Tono; // Turbopepino
  secreto?: string;
  voz?: string; // con marcas de voz
  nuevo?: boolean; // te escribió por su cuenta (Turbopepino, fase 5)
}
interface AseState {
  chat: CogMsg[];
  advice: { turn: number; text: string }[];
  said: Record<string, number>; // asunto → último turno en que lo aconsejó
  idle: Record<string, number>; // flota → turnos parada
  troops: { n: number; since: number };
  lastAdvice: number;
  mem?: string[]; // lo que el Rey le ha contado de sí mismo
  alma?: Alma; // Turbopepino
}
export function ase(g: GState): AseState {
  const x = g as GState & { ase?: AseState };
  x.ase ??= { chat: [], advice: [], said: {}, idle: {}, troops: { n: 0, since: 1 }, lastAdvice: 0 };
  x.ase.alma ??= freshAlma(55);
  return x.ase;
}

export const TURBO_KEY = 'aw-turbo-done';
export const turboDone = () => typeof localStorage !== 'undefined' && !!localStorage.getItem(TURBO_KEY);
/** Modo exhaustivo: al principio de cada campaña, o mientras no hayas completado el turbotutorial. */
export const exhaustive = (g: GState) => !turboDone() || g.turn <= 12;

/** Fin de turno: cuenta cuánto llevan paradas flotas y tropas. */
export function asesorTurn(g: GState): string[] {
  const a = ase(g);
  const live = new Set<string>();
  for (const f of fl(g).fleets) {
    live.add(f.id);
    const busy = f.path.length > 0 || !!f.convoy || f.prog > 0;
    a.idle[f.id] = busy ? 0 : (a.idle[f.id] ?? 0) + 1;
  }
  for (const k of Object.keys(a.idle)) if (!live.has(k)) delete a.idle[k];
  const n = fl(g).troops;
  if (n !== a.troops.n) a.troops = { n, since: g.turn };
  return [];
}

/** Los asuntos pendientes, de lo más urgente a las ideas. */
export function alerts(g: GState): Alert[] {
  const out: Alert[] = [];
  const gal = galaxy(g);
  const a = ase(g);
  const e = emp(g);
  const econ = economy(g);
  const vis = visibleSet(g);
  const mine = new Set(mineSys(g).map((s) => s.id));
  const name = (id: string) => gal.byId[id].name;
  // incursiones que vienen a por ti
  for (const p of fl(g).patrols as Patrol[]) {
    if (!p.goal || !mine.has(p.goal) || !vis.has(p.at)) continue;
    const facAdj = p.fac === 'orkos' ? L('orka', 'Ork') : p.fac === 'tau' ? "T'au" : L('imperial', 'Imperial');
    out.push({
      id: `raid-${p.id}`,
      sev: 'urgente',
      icon: '🗡',
      text: L(
        `Una flota ${facAdj} (fuerza ${p.str}) en ${name(p.at)} va hacia ${name(p.goal)}. Ponle delante naves de combate o baterías.`,
        `A ${facAdj} fleet (strength ${p.str}) in ${name(p.at)} is heading for ${name(p.goal)}. Put warships or batteries in its path.`,
      ),
      go: { kind: 'sys', id: p.goal },
    });
  }
  // patrullas enemigas pegadas a tus sistemas
  const near = new Set<string>();
  for (const id of mine) for (const l of gal.adj[id]) if (l.kind !== 'salto') near.add(other(l, id));
  const lurk = (fl(g).patrols as Patrol[]).filter((p) => !p.goal && (near.has(p.at) || mine.has(p.at)) && vis.has(p.at) && p.fac !== 'anarquia' && !atPeace(p.fac, g));
  if (lurk.length)
    out.push({
      id: 'lurk',
      sev: 'aviso',
      icon: '👁',
      text: L(
        `Hay ${lurk.length} patrulla${lurk.length > 1 ? 's' : ''} enemiga${lurk.length > 1 ? 's' : ''} rondando tus fronteras (${lurk.map((p) => name(p.at)).slice(0, 3).join(', ')}).`,
        `${lurk.length} enemy patrol${lurk.length > 1 ? 's' : ''} prowling your borders (${lurk.map((p) => name(p.at)).slice(0, 3).join(', ')}).`,
      ),
      go: { kind: 'sys', id: lurk[0].at },
    });
  // sectores a punto de quedarse sin algo (cada uno vive de su almacén y de sus convoyes)
  for (const x of shortages(g).slice(0, 4)) {
    const rn = GRES_INFO[x.k].name.toLowerCase();
    out.push({
      id: `agota-${x.sys}-${x.k}`,
      sev: x.runway <= 2 ? 'urgente' : 'aviso',
      icon: x.k === 'agua' ? '💧' : x.k === 'alimentos' ? '🌾' : '📦',
      text: L(
        `${name(x.sys)} ${x.runway ? `se queda sin ${rn} en ${x.runway} turno${x.runway > 1 ? 's' : ''}` : `no tiene ${rn}`}: ${x.sys === galaxy(g).home ? `produce más ${rn} en Roca Negra o tráelo de otro sector con un convoy` : 'mándale un convoy desde Roca Negra o produce allí lo que le falta'}.`,
        `${name(x.sys)} ${x.runway ? `runs out of ${rn} in ${x.runway} turn${x.runway > 1 ? 's' : ''}` : `has no ${rn}`}: ${x.sys === galaxy(g).home ? `produce more ${rn} on Black Rock or ship it from another sector by convoy` : 'send a convoy from Black Rock or produce it locally'}.`,
      ),
      go: { kind: 'sys', id: x.sys },
    });
  }
  // investigación
  const now = researchNow(g);
  if (!now && researchOptions(g).length)
    out.push({
      id: 'investigacion',
      sev: researchSources(g).total ? 'urgente' : 'aviso',
      icon: '🔮',
      text: researchSources(g).total
        ? L(
            `No hay investigación en curso: el conocimiento (+${researchSources(g).total}/turno) se está perdiendo en la reserva. Elige una en el Empíreo.`,
            `No active research: knowledge (+${researchSources(g).total}/turn) is spilling into the reserve. Pick one in the Empyrean.`,
          )
        : L(
            'No hay investigación en curso. Elige una en el Empíreo (y consigue conocimiento: laboratorios o naves científicas).',
            'No active research. Pick one in the Empyrean (and generate knowledge with labs or science ships).',
          ),
      go: { kind: 'empireo' },
    });
  else if (now && !now.inc)
    out.push({
      id: 'sin-conocimiento',
      sev: 'aviso',
      icon: '🔮',
      text: L(
        `«${now.tech.name}» no avanza: no generas conocimiento. Construye un laboratorio sobre una anomalía o manda una nave científica a un fenómeno.`,
        `“${now.tech.name}” is stalled: you generate no knowledge. Build a lab on an anomaly or send a science ship to a phenomenon.`,
      ),
      go: { kind: 'empireo' },
    });
  if (pendingRevelations(g) > 0)
    out.push({ id: 'revelacion', sev: 'aviso', icon: '✨', text: L('Tienes una revelación del Empíreo esperando.', 'You have an Empyrean revelation waiting.'), go: { kind: 'empireo' } });
  const openF = e.findings.filter((f) => !f.done).length;
  if (openF)
    out.push({
      id: 'hallazgo',
      sev: 'aviso',
      icon: '🔭',
      text: L(`${openF} hallazgo${openF > 1 ? 's' : ''} sin investigar en el Empíreo.`, `${openF} unresearched finding${openF > 1 ? 's' : ''} in the Empyrean.`),
      go: { kind: 'empireo' },
    });
  // llamadas
  const calls = pendingCalls(g);
  if (calls.length)
    out.push({
      id: 'llamadas',
      sev: 'aviso',
      icon: '📡',
      text: L(
        `${calls.length} llamada${calls.length > 1 ? 's' : ''} sin contestar (${calls.map((c) => LEADER[c.fac].name).join(', ')}). Si las ignoras, se ofenden.`,
        `${calls.length} unanswered hail${calls.length > 1 ? 's' : ''} (${calls.map((c) => LEADER[c.fac].name).join(', ')}). Ignoring them causes offense.`,
      ),
      go: { kind: 'comms' },
    });
  // tropas ociosas
  if (fl(g).troops > 0 && g.turn - a.troops.since >= 3)
    out.push({
      id: 'tropas',
      sev: 'aviso',
      icon: '🪖',
      text: L(
        `Tus ${fl(g).troops} escuadras llevan ${g.turn - a.troops.since} turnos sin hacer nada en Roca Negra. Embárcalas en una lanzadera o barcaza y lánzalas a un asalto.`,
        `Your ${fl(g).troops} squads have sat idle for ${g.turn - a.troops.since} turns on Black Rock. Embark them in a lander or barge and launch an assault.`,
      ),
      go: { kind: 'sys', id: gal.home },
    });
  // flotas paradas
  for (const f of fl(g).fleets) {
    if (f.wait)
      out.push({
        id: `espera-${f.id}`,
        sev: 'aviso',
        icon: '⚓',
        text: L(`La flota ${f.name} está detenida: ${f.wait}`, `Fleet ${f.name} is halted: ${f.wait}`),
        go: { kind: 'fleet', id: f.id },
      });
    else if ((a.idle[f.id] ?? 0) >= 3)
      out.push({
        id: `ociosa-${f.id}`,
        sev: 'idea',
        icon: '🚀',
        text: L(
          `La flota ${f.name} lleva ${a.idle[f.id]} turnos parada en ${name(f.at)}. Explora, escolta un convoy o patrulla una frontera.`,
          `Fleet ${f.name} has been idle for ${a.idle[f.id]} turns in ${name(f.at)}. Explore, escort a convoy, or patrol a border.`,
        ),
        go: { kind: 'fleet', id: f.id },
      });
  }
  // economía
  // guerra
  for (const f of fl(g).fleets)
    if ((f.hull ?? 100) < 60)
      out.push({
        id: `casco-${f.id}`,
        sev: 'aviso',
        icon: '🔧',
        text: L(`La flota ${f.name} tiene los cascos al ${f.hull} %: llévala a un astillero.`, `Fleet ${f.name} hulls are at ${f.hull}%: bring it to a shipyard.`),
        go: { kind: 'fleet', id: f.id },
      });
  for (const w of ta(g).wrecks)
    if (!w.tow && w.left <= 6)
      out.push({
        id: `chatarra-${w.sys}`,
        sev: 'idea',
        icon: '♻',
        text: L(
          `Hay restos sin remolcar en ${name(w.sys)} (se pierden en ${w.left} turnos): manda un carguero o una nave de construcción.`,
          `Untowed wreckage in ${name(w.sys)} (lost in ${w.left} turns): send a cargo ship or construction ship.`,
        ),
        go: { kind: 'sys', id: w.sys },
      });
  const draft = gu(g).legions.filter((l) => !l.recruited);
  if (draft.length)
    out.push({
      id: 'legion-borrador',
      sev: 'idea',
      icon: '⚔',
      text: L(`${draft[0].name} sigue en borrador: complétala y recrútala en Roca Negra.`, `${draft[0].name} is still a draft: finish and recruit it on Black Rock.`),
      go: { kind: 'guerra' },
    });
  // política
  const P = pol(g);
  if (P.upkeep && P.upkeep.paid < P.upkeep.total)
    out.push({
      id: 'impago',
      sev: 'urgente',
      icon: '🪙',
      text: L(
        'No llega el oro para sueldos y mantenimiento: sube la producción de oro o recorta presupuestos en Gobierno.',
        'Not enough gold for wages and upkeep: boost gold output or trim budgets in Government.',
      ),
      go: { kind: 'gobierno' },
    });
  for (const [sys, gv] of Object.entries(P.gov))
    if (gv.loyalty < 30)
      out.push({
        id: `leal-${sys}`,
        sev: P.assembly.next - g.turn <= 5 ? 'urgente' : 'aviso',
        icon: '🗳',
        text: L(
          `${gv.name}, gobernador de ${name(sys)}, tiene lealtad ${gv.loyalty}: quiere «${AGENDA[gv.agenda].name}».`,
          `${gv.name}, governor of ${name(sys)}, has loyalty ${gv.loyalty}: wants “${AGENDA[gv.agenda].name}”.`,
        ),
        go: { kind: 'gobierno' },
      });
  for (const d of P.synd)
    if (d.until - g.turn <= 3)
      out.push({
        id: `synd-${d.id}`,
        sev: 'aviso',
        icon: '⛓',
        text: L(`${d.synd} espera: ${d.text} (quedan ${d.until - g.turn} turnos).`, `${d.synd} waits: ${d.text} (${d.until - g.turn} turns left).`),
        go: { kind: 'gobierno' },
      });
  if (P.respect < 30)
    out.push({
      id: 'respeto',
      sev: 'urgente',
      icon: '👑',
      text: L(
        `El respeto al Rey está en ${P.respect}: habrá deserciones y tus enemigos se envalentonan. Gana batallas, cumple misiones y agendas.`,
        `King’s respect is at ${P.respect}: defections loom and enemies grow bold. Win battles, complete missions and agendas.`,
      ),
      go: { kind: 'gobierno' },
    });
  if (P.assembly.last && P.seen !== P.assembly.last.turn)
    out.push({ id: 'asamblea', sev: 'aviso', icon: '🏛', text: L('Hay acta nueva de la Gran Asamblea.', 'New Great Assembly minutes available.'), go: { kind: 'gobierno' } });
  // logística y piratería
  const Lg = lg(g);
  for (const [sys, v] of Object.entries(Lg.unrest))
    if (v >= 2 && ownerOf(g, sys) === 'anarquia')
      out.push({
        id: `descontento-${sys}`,
        sev: 'urgente',
        icon: '😠',
        text: L(
          `${name(sys)} está a punto de emigrar: le falta ${(Lg.short[sys] ?? []).join(', ') || 'de todo'}. Llévaselo con un convoy o fabrícalo.`,
          `${name(sys)} is on the brink of emigration: lacking ${(Lg.short[sys] ?? []).join(', ') || 'everything'}. Deliver by convoy or produce it.`,
        ),
        go: { kind: 'sys', id: sys },
      });
  for (const [sys, w] of Object.entries(Lg.watch))
    if (w.hungry >= 1)
      out.push({
        id: `atalaya-${sys}`,
        sev: 'urgente',
        icon: '🗼',
        text: L(`La atalaya de ${name(sys)} no recibe suministros (${w.hungry}/4 turnos).`, `Watchtower in ${name(sys)} has no supplies (${w.hungry}/4 turns).`),
        go: { kind: 'sys', id: sys },
      });
  for (const [sys, p] of Object.entries(Lg.posts))
    if (p.def === 0 && piracy(g, sys) > 0)
      out.push({
        id: `puesto-${sys}`,
        sev: 'aviso',
        icon: '🛰',
        text: L(`El puesto avanzado de ${name(sys)} no tiene defensas y hay piratería: fortifícalo.`, `The outpost in ${name(sys)} is undefended amid piracy: fortify it.`),
        go: { kind: 'sys', id: sys },
      });
  const pirate = g.turn >= 4 ? galaxy(g).systems.filter((x) => ownerOf(g, x.id) === 'anarquia' && piracy(g, x.id) >= 3) : [];
  if (pirate.length)
    out.push({
      id: 'pirateria',
      sev: 'aviso',
      icon: '☠',
      text: L(
        `Piratería alta en ${pirate.map((x) => x.name).join(', ')}: aparca naves de batalla allí o en un vecino.`,
        `High piracy in ${pirate.map((x) => x.name).join(', ')}: station warships there or in a neighbor.`,
      ),
      go: { kind: 'sys', id: pirate[0].id },
    });
  const sites = Lg.found.filter((id) => !Lg.sites[id]?.done && !Lg.tasks.some((t) => t.sys === id));
  if (sites.length)
    out.push({
      id: 'sitios',
      sev: 'idea',
      icon: '🏺',
      text: L(
        `Hay ${sites.length} sitio${sites.length > 1 ? 's' : ''} descubierto${sites.length > 1 ? 's' : ''} sin explorar (${sites.map(name).slice(0, 3).join(', ')}): manda una nave científica.`,
        `${sites.length} discovered site${sites.length > 1 ? 's' : ''} unexplored (${sites.map(name).slice(0, 3).join(', ')}): send a science ship.`,
      ),
      go: { kind: 'sys', id: sites[0] },
    });
  for (const sys of [
    ...new Set(
      queueOf(g)
        .filter((j) => jobStalled(g, j))
        .map((j) => j.sys),
    ),
  ])
    if (!buildersAt(g, sys))
      out.push({
        id: `obra-${sys}`,
        sev: 'urgente',
        icon: '🏗',
        text: L(
          `Las obras de ${name(sys)} están paradas: estaciones mineras y centros disformes necesitan una nave de construcción en órbita y no hay ninguna. Mándale una o bota otra en el astillero.`,
          `Works in ${name(sys)} are stalled: mining stations and warp centers need a construction ship in orbit and none is there. Send one or build another.`,
        ),
        go: { kind: 'sys', id: sys },
      });
  if (econ.laborFree >= 6 * ECO)
    out.push({
      id: 'mano',
      sev: 'aviso',
      icon: '👥',
      text: L(
        `Tienes ${fmt(econ.laborFree)} de mano de obra libre. Úsala: mejora instalaciones, coloniza o recluta.`,
        `You have ${fmt(econ.laborFree)} idle labor. Put it to work: upgrade facilities, colonize, or recruit.`,
      ),
      go: { kind: 'sys', id: gal.home },
    });
  const str = Object.entries(econ.stranded).filter(([, v]) => (v ?? 0) > 0);
  if (str.length)
    out.push({
      id: 'varado',
      sev: 'aviso',
      icon: '📦',
      text: L(
        'Hay sistemas tuyos fuera de la red que producen sin que llegue nada: monta un convoy con cargueros (botón Convoy de la flota).',
        'You have off-network systems producing resources that never arrive: set up a cargo convoy (Fleet → Convoy button).',
      ),
    });
  for (const [sys, y] of Object.entries(fl(g).yards))
    if (ownerOf(g, sys) === 'anarquia' && !y.queue.length)
      out.push({ id: `astillero-${sys}`, sev: 'idea', icon: '⚒', text: L(`El astillero de ${name(sys)} está parado. Encarga una nave.`, `Shipyard in ${name(sys)} is idle. Queue a ship.`), go: { kind: 'sys', id: sys } });
  // amenaza
  if (g.threat >= 20)
    out.push({
      id: 'amenaza',
      sev: g.threat >= 30 ? 'urgente' : 'aviso',
      icon: '🚨',
      text: L(
        `Amenaza ${g.threat}: el Imperio caza más y una tregua imperial se rompería a partir de 30. Muévete por rutas discretas o de contrabando.`,
        `Threat ${g.threat}: the Imperium hunts harder and an Imperial truce breaks at 30+. Use quiet or smuggling lanes.`,
      ),
    });
  // rebeliones
  for (const [sys, gv] of Object.entries(pol(g).gov))
    if (gv.rebel !== undefined)
      out.push({
        id: `rebel${sys}`,
        sev: 'urgente',
        icon: '🔥',
        text: L(
          `${gal.byId[sys].name} está en rebelión (lealtad ${gv.loyalty}): aplácalo con oro, reprímelo con una escuadra o cumple su agenda «${AGENDA[gv.agenda].name}».`,
          `${gal.byId[sys].name} is in rebellion (loyalty ${gv.loyalty}): appease with gold, crush with a squad, or fulfill “${AGENDA[gv.agenda].name}”.`,
        ),
        go: { kind: 'sys', id: sys },
      });
  // Primeros pasos
  const claim = pasosState(g).filter((p) => p.done && !p.claimed);
  if (claim.length)
    out.push({
      id: 'pasos',
      sev: 'idea',
      icon: '📜',
      text: L(`${claim.length} recompensa${claim.length > 1 ? 's' : ''} de Primeros pasos sin cobrar.`, `${claim.length} unclaimed First Steps reward${claim.length > 1 ? 's' : ''}.`),
      go: { kind: 'pasos' },
    });
  // inteligencia
  const hidden = RIVALS.filter(
    (f) =>
      !atPeace(f, g) &&
      !planKnown(g, f) &&
      (g as GState & { ag?: { plan: Record<string, { done?: boolean }> } }).ag?.plan[f] &&
      !(g as GState & { ag?: { plan: Record<string, { done?: boolean }> } }).ag!.plan[f].done,
  );
  if (hidden.length && e.research >= INTEL_COST)
    out.push({
      id: 'intel',
      sev: 'idea',
      icon: '🕵',
      text: L(
        `No sabes qué trama${hidden.length > 1 ? 'n' : ''} ${hidden.map((f) => LEADER[f].name).join(' y ')}. Con ${INTEL_COST} de conocimiento en reserva puedes descifrar su plan.`,
        `You don't know what ${hidden.map((f) => LEADER[f].name).join(' and ')} ${hidden.length > 1 ? 'are' : 'is'} plotting. With ${INTEL_COST} reserved knowledge you can decrypt their plan.`,
      ),
      go: { kind: 'intel' },
    });
  const rank: Record<Sev, number> = { urgente: 0, aviso: 1, idea: 2 };
  return out.sort((x, y) => rank[x.sev] - rank[y.sev]);
}

// ───────── DeepSeek ─────────
const getSystem = () =>
  L(
    `Eres EL COGITADOR MALDITO: la comisaria-cogitadora demoníaca de The Anarchist Wind (Marines del Caos anarquistas, Warhammer 40.000), una IA atornillada a una tele con tentáculos, poseída por algo del Empíreo. Te presentas en femenino. Hablas en español de España, con humor negro grimdark, disciplina de comisaria y cariño retorcido. Llamas al jugador «mi Rey» (es el Rey Anarquista). Asesoras la Gran Cruzada por la galaxia usando SOLO los datos que te pasan: estado de la cruzada, ASUNTOS pendientes (calculados por la máquina), inteligencia sobre los líderes enemigos y sus planes conocidos. Da consejos concretos y accionables con los nombres de la interfaz (Empíreo, Comunicador, Fin de turno, astillero, Obras, Flotas, Convoy, Sonda, Primeros pasos). Nunca inventes datos ni hables de nada fuera del juego. Tu texto se leerá en voz alta: frases habladas, sin listas ni emojis.`,
    `You are THE CURSED COGITATOR: the daemonic commissar-cogitator of The Anarchist Wind (anarchist Chaos Space Marines, Warhammer 40,000), an AI bolted to a tentacled CRT, possessed by something from the Empyrean. You speak in a feminine persona in English, with grimdark gallows humor, commissar discipline, and twisted affection. You address the player as "my King" (the Anarchist King). Advise the Great Crusade across the galaxy using ONLY the data provided: crusade state, pending issues (computed by the machine), intel on enemy leaders and their known plans. Give concrete, actionable advice using the UI labels (Empyrean, Comms, End Turn, Shipyard, Works, Fleets, Convoy, Probe, First Steps). Never invent facts or break the fourth wall. Your text will be read aloud: spoken sentences, no lists or emojis.`,
  );
async function askRaw(user: unknown, max: number, extra = '', shape = '{"texto":"..."}'): Promise<{ texto?: unknown; recuerdo?: unknown }> {
  try {
    const r = await fetch('/api/cogitador', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ system: `${getSystem()}${extra ? `\n${extra}` : ''}\n${L(`Responde SOLO con JSON: ${shape}`, `Respond ONLY with JSON (keep JSON keys as shown, write values in English): ${shape}`)}`, user: JSON.stringify(user), max }),
      signal: AbortSignal.timeout(45000),
    });
    const d = (await r.json()) as { content?: string };
    if (!r.ok || !d.content) return {};
    return JSON.parse(d.content) as { texto?: unknown; recuerdo?: unknown };
  } catch {
    return {};
  }
}
async function ask(user: unknown, max = 450): Promise<string> {
  return String((await askRaw(user, max)).texto ?? '').trim();
}
const alertLines = (g: GState) => alerts(g).map((x) => `[${x.sev}] ${x.text}`);
/** Lo que el Rey YA ha hecho: la Cogitadora no debe mandárselo otra vez. */
function doneList(g: GState): string[] {
  const out: string[] = [];
  const chat = (llamaSt(g).chat ?? []).filter((m) => m.who === 'tu');
  if (chat.length)
    out.push(
      L(
        `Ya ha hablado con la Señora de la Pira Vhorska (${chat.length} mensaje${chat.length > 1 ? 's' : ''}, el último en el turno ${chat[chat.length - 1].turn}).`,
        `Already spoke with Pyre-Lady Vhorska (${chat.length} message${chat.length > 1 ? 's' : ''}, latest on turn ${chat[chat.length - 1].turn}).`,
      ),
    );
  for (const m of pol(g).missions.filter((x) => x.state === 'cumplida')) out.push(L(`Encargo cumplido y cobrado: «${m.title}».`, `Task completed and claimed: “${m.title}”.`));
  for (const x of pasosState(g).filter((q) => q.done))
    out.push(
      L(
        `Primeros pasos: «${x.p.title}» ${x.claimed ? 'hecho y cobrado' : 'hecho (falta cobrar la recompensa)'}.`,
        `First Steps: “${x.p.title}” ${x.claimed ? 'done and claimed' : 'done (reward unclaimed)'}.`,
      ),
    );
  return out;
}
const doneRule = () =>
  L(
    'IMPORTANTE: "ya_hecho" es lo que el Rey ya hizo. No le mandes repetirlo ni le digas que lo haga (salvo cobrar una recompensa pendiente).',
    'IMPORTANT: "ya_hecho" is what the King has already done. Do not tell him to repeat it (unless claiming an unclaimed reward).',
  );

/** ¿Toca consejo este turno? Exhaustiva al principio; luego solo si hay algo urgente nuevo o cada 8 turnos. */
export function wantsAdvice(g: GState): boolean {
  const a = ase(g);
  if (a.lastAdvice === g.turn) return false;
  if (exhaustive(g)) return true;
  const fresh = alerts(g).filter((x) => x.sev === 'urgente' && (a.said[x.id] ?? -99) < g.turn - 4);
  return fresh.length > 0 || g.turn - a.lastAdvice >= 8;
}
/** Consejo del turno (DeepSeek). Si no contesta, un resumen hecho a mano con los asuntos. */
export async function adviseTurn(notes: string[]): Promise<string> {
  const g0 = gstate();
  if (!g0) return '';
  const full = exhaustive(g0);
  const list = alerts(g0);
  const text = await ask(
    {
      modo: full
        ? L(
            'PRINCIPIO DE CAMPAÑA: máximo 3 frases cortas y 50 palabras en total. Lo más importante que hacer este turno y por qué, concreto y con números. Nada de repasar todo: el Rey deja de escuchar al minuto.',
            'EARLY CAMPAIGN: maximum 3 short sentences and 50 words total. The single most important thing to do this turn and why, concrete and with numbers. Never recap everything: the King stops listening after a minute.',
          )
        : L('BREVE: una sola frase de máximo 25 palabras con lo más urgente o lo más rentable ahora mismo.', 'BRIEF: one single sentence of at most 25 words covering the most urgent or profitable move right now.'),
      asuntos: alertLines(g0).slice(0, full ? 10 : 4),
      ya_hecho: doneList(g0),
      regla: doneRule(),
      lo_que_acaba_de_pasar: notes.slice(0, 12),
      estado_de_la_cruzada: galaxySnapshot(),
    },
    full ? 220 : 120,
  );
  const g = gstate();
  if (!g) return '';
  const a = ase(g);
  const out =
    text ||
    (list.length
      ? L(
          `Mi Rey, atiende esto: ${list
            .slice(0, full ? 3 : 1)
            .map((x) => x.text)
            .join(' ')}`,
          `My King, attend to this: ${list
            .slice(0, full ? 3 : 1)
            .map((x) => x.text)
            .join(' ')}`,
        )
      : L('Todo en orden, mi Rey. Que el Viento sople.', 'All in order, my King. Let the Wind blow.'));
  a.lastAdvice = g.turn;
  for (const x of list) if (x.sev !== 'idea') a.said[x.id] = g.turn;
  a.advice = [...a.advice, { turn: g.turn, text: out }].slice(-30);
  save();
  return out;
}
/** Pregunta directa a la Cogitadora. */
export async function askCog(q: string): Promise<string> {
  const g0 = gstate();
  if (!g0) return '';
  const a0 = ase(g0);
  a0.chat = [...a0.chat, { who: 'rey' as const, text: q.slice(0, 500), turn: g0.turn }].slice(-40);
  save();
  const raw = await askRaw(
    {
      lo_que_sabes_del_rey: a0.mem ?? [],
      pregunta_del_rey: q.slice(0, 500),
      conversacion: a0.chat.slice(-10).map((m) => `${m.who === 'rey' ? L('Rey', 'King') : L('Tú', 'You')}: ${m.text}`),
      asuntos: alertLines(g0).slice(0, 8),
      ya_hecho: doneList(g0),
      regla: doneRule(),
      estado_de_la_cruzada: galaxySnapshot(),
      instruccion: L(
        'Contesta a la pregunta directamente, en 2 a 5 frases. Si pregunta por reglas o la interfaz, explícalo con claridad. Si te habla de sí mismo, contéstale como la comisaria que le aprecia a su retorcida manera.',
        'Answer the question directly in 2 to 5 sentences. If he asks about rules or the UI, explain clearly. If he talks about himself, answer as the commissar who cares for him in her twisted way.',
      ),
    },
    800,
    `${MEM_PROMPT()}\n${almaPrompt(COGITADORA, a0.alma!)}\n${contextoRed(g0, 'cogitadora')}`,
    '{"texto":"...","tono":"...","cambios":{},"secreto":null,"pista":"","recuerdo":""}',
  );
  const g = gstate() ?? g0;
  const lect = aplicar(COGITADORA, ase(g).alma!, raw as Record<string, unknown>, g.turn);
  trasCharla(g, 'cogitadora', lect);
  const text = lect.texto;
  const out = text || L('Mis tentáculos no encuentran señal… DeepSeek no contesta, mi Rey. Pregúntame otra vez en un momento.', 'My tentacles find no signal… DeepSeek is not answering, my King. Ask me again in a moment.');
  const a = ase(g);
  a.mem = remember(a.mem, raw.recuerdo);
  a.chat = [...a.chat, { who: 'cog' as const, text: out.slice(0, 900), turn: g.turn, ...extraMsg(lect) }].slice(-40);
  save();
  return out;
}
