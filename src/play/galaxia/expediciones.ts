// ✦ EXPEDICIONES: misiones especiales en sistemas especiales.
// Uno de cada ~9 sistemas esconde algo (fijo para la semilla): un pecio a la deriva, una bóveda xenos, un faro del Mechanicus,
// un mundo colmena caído… Se ve en el mapa en cuanto el sistema está explorado. Cuando una nave científica llega (y, si el
// lugar lo exige, con escolta o escuadras), se abre la expedición: DeepSeek escribe la situación y 2–3 decisiones, cada una
// con su riesgo y su recompensa (distintas cada partida; la riqueza del hallazgo se tira al descubrirlo). Una vez por sistema.
import { getLang, L } from '../../i18n';
import { galaxy, GRES, GRES_INFO, gstate, log, ownerOf, save, type GRes, type GState } from './estado';
import { ECO } from './escala';
import { fl, newFleet, SHIPS, armada, type Fleet, type ShipCls } from './flotas';
import { emp } from './empireo';
import { unlocked } from './tecnologia';

type Bag = Partial<Record<GRes, number>>;
export type ExpKind = 'pecio' | 'boveda' | 'faro' | 'colmena' | 'agujero' | 'fantasma' | 'estacion' | 'tumba' | 'jardin' | 'tormenta';
export const EXP: Record<ExpKind, { name: string; sign: string; text: string; escort?: number; troops?: number }> = {
  pecio: { get name() { return L('Pecio a la deriva', 'Drifting hulk'); }, sign: '🛸', get text() { return L('Un amasijo de naves fundidas por la disformidad. Dentro hay botín… y algo que se mueve.', 'A tangle of ships fused by the Warp. Inside there is loot… and something that moves.'); }, troops: 2 },
  boveda: { get name() { return L('Bóveda xenos', 'Xenos vault'); }, sign: '🗝', get text() { return L('Una cámara sellada por una raza que ya no existe. Sus cerraduras aún piensan.', 'A chamber sealed by a race long gone. Its locks still think.'); } },
  faro: { get name() { return L('Faro del Mechanicus', 'Mechanicus beacon'); }, sign: '⚙', get text() { return L('Un faro de datos que repite una letanía binaria desde hace siglos. Alguien dejó algo aquí.', 'A data beacon repeating a binary litany for centuries. Someone left something here.'); }, escort: 2 },
  colmena: { get name() { return L('Colmena caída', 'Fallen hive'); }, sign: '🏚', get text() { return L('Un mundo colmena muerto. En sus subniveles aún resiste gente que no sabe que el Imperio cayó.', 'A dead hive world. In its underhives people still endure, unaware the Imperium fell.'); }, troops: 2 },
  agujero: { get name() { return L('Singularidad', 'Singularity'); }, sign: '🕳', get text() { return L('Un agujero negro joven. El tiempo se dobla en su horizonte, y con él los datos.', 'A young black hole. Time bends at its horizon, and data with it.'); } },
  fantasma: { get name() { return L('Nave fantasma', 'Ghost ship'); }, sign: '👻', get text() { return L('Un crucero sin tripulación que sigue patrullando su ruta. Sus cañones aún responden.', 'A crewless cruiser still patrolling its route. Its guns still answer.'); }, escort: 3 },
  estacion: { get name() { return L('Estación abandonada', 'Abandoned station'); }, sign: '🛰', get text() { return L('Una estación minera vacía, con la cena todavía en las mesas.', 'An empty mining station, dinner still on the tables.'); } },
  tumba: { get name() { return L('Mundo tumba', 'Tomb world'); }, sign: '⚰', get text() { return L('Bajo las arenas duermen máquinas que no deberían despertar.', 'Beneath the sands sleep machines that should never wake.'); }, escort: 2 },
  jardin: { get name() { return L('Jardín perdido', 'Lost garden'); }, sign: '🌿', get text() { return L('Un mundo vergel que no aparece en ningún mapa. Demasiado perfecto.', 'A paradise world on no map. Too perfect.'); } },
  tormenta: { get name() { return L('Ojo de tormenta', 'Storm’s eye'); }, sign: '🌀', get text() { return L('El centro en calma de una tormenta disforme. Algo flota en él.', 'The calm heart of a Warp storm. Something floats there.'); } },
};
const KINDS = Object.keys(EXP) as ExpKind[];
export type Riqueza = 'modesta' | 'notable' | 'legendaria';

export interface ExpOption {
  label: string;
  text: string; // lo que pasa si sale bien
  risk: number; // 0..0.6
  fail: string; // lo que pasa si sale mal
  res: Bag;
  research: number;
  threat: number;
  labor: number;
  troops: number;
  ship?: ShipCls;
  failRes: Bag;
  failLoseSci?: boolean; // si sale mal se pierde la nave científica
}
export interface ExpMission {
  title: string;
  text: string;
  options: ExpOption[];
}
interface ExpState {
  ready: Record<string, string>; // sistema → flota que puede emprenderla
  open: Record<string, ExpMission>; // misión escrita, sin decidir
  done: Record<string, { turn: number; label: string; ok: boolean }>;
}
export function ex(g: GState): ExpState {
  const x = g as GState & { exp?: ExpState };
  x.exp ??= { ready: {}, open: {}, done: {} };
  return x.exp;
}
const hash = (seed: number, s: string) => {
  let h = (seed ^ 0x9e3779b9) >>> 0;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
};
/** ¿Qué esconde este sistema? (fijo para la semilla; null si nada) */
export function expOf(g: GState, sys: string): ExpKind | null {
  const gal = galaxy(g);
  const s = gal.byId[sys];
  if (!s || s.capital || sys === gal.home) return null;
  if (hash(g.seed, `exp:${sys}`) > 0.11) return null;
  return KINDS[Math.floor(hash(g.seed, `expk:${sys}`) * KINDS.length)];
}
export const riquezaOf = (g: GState, sys: string): Riqueza => {
  const r = hash(g.seed, `expr:${sys}`);
  // 🌟 Expediciones legendarias (Coro del Empíreo): la riqueza de cada hallazgo sube un grado
  const up = unlocked(g, 'nuevo:expedicion_legendaria') ? 1 : 0;
  return (['modesta', 'notable', 'legendaria'] as const)[Math.min(2, (r < 0.55 ? 0 : r < 0.9 ? 1 : 2) + up)];
};
/** ✦ Espíritus Cartógrafos: las expediciones traen una decisión más. */
const extraOpt = (g: GState) => unlocked(g, 'nuevo:expedicion_extra');
const TOP: Record<Riqueza, number> = { modesta: 25, notable: 45, legendaria: 80 };
/** Sistemas con expedición que ya conoces y aún no has hecho. */
export const knownExps = (g: GState) => g.explored.filter((id) => expOf(g, id) && !ex(g).done[id]);
/** ¿Puede esta flota emprender la expedición de este sistema? */
export function expBlock(g: GState, f: Fleet, sys: string): string | null {
  const k = expOf(g, sys);
  if (!k) return L('Aquí no hay nada especial.', 'Nothing special here.');
  if (ex(g).done[sys]) return L('Esta expedición ya se hizo.', 'This expedition is already done.');
  if (f.at !== sys || f.prog) return L('La flota tiene que estar en el sistema.', 'The fleet must be in the system.');
  if (!(f.ships.cientifica ?? 0)) return L('Hace falta una nave científica.', 'A science vessel is required.');
  const d = EXP[k];
  if (d.escort && armada(f) < d.escort) return L(`Hace falta escolta: Armada ${d.escort} o más en la flota.`, `Escort required: Fleet Power ${d.escort}+ in the fleet.`);
  if (d.troops && f.troops < d.troops) return L(`Hacen falta ${d.troops} escuadras a bordo.`, `${d.troops} squads aboard are required.`);
  const own = ownerOf(g, sys);
  if (own === 'imperio' || own === 'tau' || own === 'orkos') return L('El sistema es enemigo: tómalo o espera a tener paz.', 'Hostile system: take it or wait for peace.');
  return null;
}
/** Fin de turno: las naves científicas que llegan a un sistema especial abren su expedición. */
export function expTurn(g: GState): string[] {
  const notes: string[] = [];
  const x = ex(g);
  const gal = galaxy(g);
  for (const sys of Object.keys(x.ready)) {
    const f = fl(g).fleets.find((y) => y.id === x.ready[sys]);
    if (!f || f.at !== sys || f.prog) delete x.ready[sys];
  }
  for (const f of fl(g).fleets) {
    if (f.prog || !(f.ships.cientifica ?? 0)) continue;
    const k = expOf(g, f.at);
    if (!k || x.done[f.at] || x.ready[f.at]) continue;
    const why = expBlock(g, f, f.at);
    if (why) {
      if (!x.open[f.at]) notes.push(L(`✦ ${f.name} encuentra en ${gal.byId[f.at].name} un lugar especial (${EXP[k].sign} ${EXP[k].name}), pero no puede entrar: ${why}`, `✦ ${f.name} finds a special site at ${gal.byId[f.at].name} (${EXP[k].sign} ${EXP[k].name}) but cannot go in: ${why}`));
      continue;
    }
    x.ready[f.at] = f.id;
    notes.push(L(`✦ Expedición disponible en ${gal.byId[f.at].name}: ${EXP[k].sign} ${EXP[k].name}. Abre la flota ${f.name} y pulsa «Expedición».`, `✦ Expedition available at ${gal.byId[f.at].name}: ${EXP[k].sign} ${EXP[k].name}. Open fleet ${f.name} and press “Expedition”.`));
    log(g, 'sistema', L(`✦ Expedición disponible en ${gal.byId[f.at].name} (${EXP[k].name}).`, `✦ Expedition available at ${gal.byId[f.at].name} (${EXP[k].name}).`));
  }
  return notes;
}

// ───────── DeepSeek ─────────
const clip = (s: unknown, n: number) =>
  String(s ?? '')
    .trim()
    .slice(0, n);
const num = (v: unknown, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(Number(v) || 0)));
const SHIP_OK: ShipCls[] = ['corbeta', 'destructor', 'fragata', 'cientifica', 'carguero', 'lanzadera'];
const prompt = (top: number, extra = false) =>
  getLang() === 'en'
    ? `You are the narrator of the Great Crusade of The Anarchist Wind (anarchist Chaos Space Marines, Warhammer 40,000). A science vessel (with whatever escort and squads it carries) has reached a SPECIAL SITE. Write an expedition: a title, a vivid situation (3-5 sentences, grimdark with dry irony, specific to THIS site and system, never generic), and ${extra ? '3 or 4' : '2 or 3'} choices that are genuinely different (cautious, bold, cunning...). Each choice has: "riesgo" (0 to 0.6: chance it goes wrong), what happens if it works ("exito"), what happens if it fails ("fracaso"), and consequences ONLY from this list: recursos (ceramita, alimentos, agua, bienes, armas, explosivos, oro, diamantes, adamantium, materia; up to ${top} each, a few may be negative as costs), conocimiento (-20..${top}), amenaza (-5..+8), mano_de_obra (-5..+10), escuadras (0..4), nave (optional, only if it fits the story: corbeta, destructor, fragata, cientifica, carguero, lanzadera), and on failure "recursos_fracaso" (negative, up to -${Math.round(top / 2)} each) and "pierde_cientifica" (true/false). The riskier choice must pay more. The site's richness is "${top >= 80 ? 'legendary' : top >= 45 ? 'notable' : 'modest'}": scale rewards to it. Vary rewards: do not always give the same resources. Never use real-world names. Write user-facing text in English, keep JSON keys exact.
Reply ONLY with JSON: {"titulo":"...","texto":"...","opciones":[{"etiqueta":"...","riesgo":0.2,"exito":"1 sentence","fracaso":"1 sentence","recursos":{"oro":20},"conocimiento":0,"amenaza":0,"mano_de_obra":0,"escuadras":0,"nave":null,"recursos_fracaso":{"ceramita":-10},"pierde_cientifica":false}]}`
    : `Eres el narrador de la Gran Cruzada de The Anarchist Wind (Marines del Caos anarquistas, Warhammer 40.000). Una nave científica (con la escolta y las escuadras que lleve) ha llegado a un LUGAR ESPECIAL. Escribe una expedición: un título, una situación viva (3 a 5 frases, grimdark con ironía seca, propia de ESTE lugar y sistema, nunca genérica) y ${extra ? '3 o 4' : '2 o 3'} decisiones de verdad distintas (prudente, audaz, astuta…). Cada decisión tiene: "riesgo" (de 0 a 0.6: probabilidad de que salga mal), lo que pasa si sale bien ("exito"), lo que pasa si sale mal ("fracaso") y consecuencias SOLO de esta lista: recursos (ceramita, alimentos, agua, bienes, armas, explosivos, oro, diamantes, adamantium, materia; hasta ${top} cada uno, alguno puede ser negativo como coste), conocimiento (-20..${top}), amenaza (-5..+8), mano_de_obra (-5..+10), escuadras (0..4), nave (opcional, solo si encaja en la historia: corbeta, destructor, fragata, cientifica, carguero, lanzadera) y, si sale mal, "recursos_fracaso" (negativos, hasta -${Math.round(top / 2)} cada uno) y "pierde_cientifica" (true/false). La decisión más arriesgada debe pagar más. La riqueza del lugar es "${top >= 80 ? 'legendaria' : top >= 45 ? 'notable' : 'modesta'}": escala las recompensas a ella. Varía las recompensas: no des siempre los mismos recursos. Nunca uses nombres reales. Español de España.
Responde SOLO con JSON: {"titulo":"...","texto":"...","opciones":[{"etiqueta":"...","riesgo":0.2,"exito":"1 frase","fracaso":"1 frase","recursos":{"oro":20},"conocimiento":0,"amenaza":0,"mano_de_obra":0,"escuadras":0,"nave":null,"recursos_fracaso":{"ceramita":-10},"pierde_cientifica":false}]}`;
async function ask(system: string, user: unknown): Promise<Record<string, unknown> | null> {
  try {
    const r = await fetch('/api/cogitador', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ system, user: JSON.stringify(user), max: 1100 }),
      signal: AbortSignal.timeout(90000),
    });
    const d = (await r.json()) as { content?: string };
    return r.ok && d.content ? (JSON.parse(d.content) as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
/** Lo raro (diamantes, adamantium, materia) vale el triple: su tope es un tercio. */
const RARE: GRes[] = ['diamantes', 'adamantium', 'materia'];
const rk = (k: GRes) => (RARE.includes(k) ? 3 : 1);
const bag = (o: unknown, lo: number, hi: number): Bag => {
  const out: Bag = {};
  const r = (o ?? {}) as Record<string, unknown>;
  for (const k of GRES) if (r[k] !== undefined && Number(r[k])) out[k] = Math.round(num(r[k], lo, hi) / rk(k)) * ECO;
  return out;
};
/** De reserva (si DeepSeek no contesta): cambia según el lugar y la riqueza, para que tampoco sea siempre igual. */
function fallback(g: GState, sys: string, k: ExpKind): ExpMission {
  const top = TOP[riquezaOf(g, sys)];
  const h = (s: string) => hash(g.seed, `${sys}:${s}`);
  const pool: GRes[] = ['ceramita', 'armas', 'explosivos', 'oro', 'diamantes', 'adamantium', 'materia', 'bienes'];
  const a = pool[Math.floor(h('a') * pool.length)];
  const b = pool[Math.floor(h('b') * pool.length)];
  const where = galaxy(g).byId[sys].name;
  return {
    title: `${EXP[k].sign} ${EXP[k].name} · ${where}`,
    text: `${EXP[k].text} ${L('La tripulación espera tu decisión.', 'The crew awaits your decision.')}`,
    options: [
      { label: L('Explorar con cautela', 'Explore cautiously'), text: L('Volvéis con algo útil y sin bajas.', 'You return with something useful and no losses.'), risk: 0.1, fail: L('Un derrumbe se lleva parte del material.', 'A collapse takes part of the gear.'), res: { [a]: Math.round((top * 0.4) / rk(a)) * ECO }, research: Math.round(top * 0.3), threat: 0, labor: 0, troops: 0, failRes: { ceramita: -5 * ECO } },
      ...(extraOpt(g)
        ? [{ label: L('✦ Seguir el mapa de los Cartógrafos', '✦ Follow the Cartographers’ map'), text: L('Los espíritus señalan el camino seguro hasta lo mejor del lugar.', 'The spirits point the safe way to the best of the site.'), risk: 0.05, fail: L('El mapa miente por una vez.', 'For once the map lies.'), res: { [b]: Math.round((top * 0.45) / rk(b)) * ECO }, research: Math.round(top * 0.4), threat: 0, labor: 0, troops: 0, failRes: {} }]
        : []),
      { label: L('Saquearlo todo', 'Strip it bare'), text: L('Las bodegas vuelven llenas.', 'The holds come back full.'), risk: 0.4, fail: L('Algo despierta. Hay que huir.', 'Something wakes. You have to flee.'), res: { [b]: Math.round((top * 0.6) / rk(b)) * ECO, [a]: Math.round(top / rk(a)) * ECO }, research: 0, threat: 2, labor: 0, troops: 0, failRes: { [a]: -Math.round(top / 3 / rk(a)) * ECO }, failLoseSci: h('l') < 0.3 },
    ],
  };
}
/** DeepSeek escribe la expedición (una vez por sistema). */
export async function writeExp(sys: string, snapshot: unknown): Promise<string | null> {
  const g0 = gstate();
  if (!g0) return L('No hay cruzada.', 'No active crusade.');
  const x0 = ex(g0);
  const k = expOf(g0, sys);
  if (!k || x0.done[sys]) return L('Esta expedición ya no está.', 'This expedition is gone.');
  if (x0.open[sys]) return null;
  const f0 = fl(g0).fleets.find((y) => y.id === x0.ready[sys]);
  if (!f0) return L('No hay ninguna nave científica preparada aquí.', 'No science ship is ready here.');
  const top = TOP[riquezaOf(g0, sys)];
  const s = galaxy(g0).byId[sys];
  const r = await ask(prompt(top, extraOpt(g0)), {
    lugar: EXP[k].name,
    descripcion: EXP[k].text,
    sistema: s.name,
    estrella: s.star.kind,
    cuerpos: s.bodies.map((b) => `${b.name} (${b.kind}${b.type ? `, ${b.type}` : ''})`).slice(0, 8),
    flota: { nombre: f0.name, naves: f0.ships, escuadras: f0.troops },
    turno: g0.turn,
    semilla_de_variedad: Math.floor(hash(g0.seed, `v:${sys}`) * 1000),
    estado: snapshot,
  });
  const g = gstate();
  if (!g) return null;
  const x = ex(g);
  if (x.open[sys] || x.done[sys]) return null;
  const opts = Array.isArray(r?.opciones) ? (r!.opciones as Record<string, unknown>[]).slice(0, extraOpt(g) ? 4 : 3) : [];
  if (r && opts.length >= 2)
    x.open[sys] = {
      title: clip(r.titulo, 90) || EXP[k].name,
      text: clip(r.texto, 900),
      options: opts.map((o) => ({
        label: clip(o.etiqueta, 90) || L('Elegir', 'Choose'),
        text: clip(o.exito, 240),
        fail: clip(o.fracaso, 240),
        risk: Math.max(0, Math.min(0.6, Number(o.riesgo) || 0)),
        res: bag(o.recursos, -Math.round(top / 2), top),
        research: num(o.conocimiento, -20, top),
        threat: num(o.amenaza, -5, 8),
        labor: num(o.mano_de_obra, -5, 10) * ECO,
        troops: num(o.escuadras, 0, 4),
        ship: SHIP_OK.includes(String(o.nave) as ShipCls) ? (String(o.nave) as ShipCls) : undefined,
        failRes: bag(o.recursos_fracaso, -Math.round(top / 2), 0),
        failLoseSci: o.pierde_cientifica === true,
      })),
    };
  else x.open[sys] = fallback(g, sys, k);
  save();
  return null;
}
const fmtBag = (b: Bag) =>
  Object.entries(b)
    .filter(([, v]) => v)
    .map(([k, v]) => `${(v ?? 0) > 0 ? '+' : ''}${v} ${GRES_INFO[k as GRes].sign}`)
    .join(' ');
export const optionText = (o: ExpOption) =>
  [fmtBag(o.res), o.research ? `${o.research > 0 ? '+' : ''}${o.research} 🔮` : '', o.threat ? `${o.threat > 0 ? '+' : ''}${o.threat} ⚠` : '', o.labor ? `${o.labor > 0 ? '+' : ''}${o.labor} 👥` : '', o.troops ? `+${o.troops} 🪖` : '', o.ship ? `+1 ${SHIPS[o.ship].name.toLowerCase()}` : '']
    .filter(Boolean)
    .join(' · ');
/** Eliges una decisión: se tira el riesgo y se aplica lo que toque. */
export function chooseExp(sys: string, idx: number): string[] {
  const g = gstate();
  if (!g) return [];
  const x = ex(g);
  const m = x.open[sys];
  const o = m?.options[idx];
  if (!m || !o || x.done[sys]) return [];
  const f = fl(g).fleets.find((y) => y.id === x.ready[sys]);
  const roll = hash(g.seed, `roll:${sys}:${idx}:${g.turn}`);
  const ok = roll >= o.risk;
  const notes = [`${m.title}: «${o.label}». ${ok ? o.text : o.fail}`];
  const add = (b: Bag) => {
    for (const [k, v] of Object.entries(b)) g.res[k as GRes] = Math.max(0, (g.res[k as GRes] ?? 0) + (v ?? 0));
  };
  if (ok) {
    add(o.res);
    if (o.research) {
      const e = emp(g);
      if (e.goal) e.prog = (e.prog ?? 0) + Math.max(0, o.research);
      else e.research = Math.max(0, e.research + o.research);
      e.total += Math.max(0, o.research);
    }
    if (o.threat) g.threat = Math.max(0, g.threat + o.threat);
    const ec = g as GState & { eco?: { labor: number } };
    if (o.labor && ec.eco) ec.eco.labor = Math.max(0, ec.eco.labor + o.labor);
    if (o.troops) fl(g).troops += o.troops;
    if (o.ship) {
      const nf = newFleet(g, sys, { [o.ship]: 1 });
      notes.push(L(`Una ${SHIPS[o.ship].name.toLowerCase()} se une a la causa: flota ${nf.name}.`, `A ${SHIPS[o.ship].name.toLowerCase()} joins the cause: fleet ${nf.name}.`));
    }
    const t = optionText(o);
    if (t) notes.push(t);
  } else {
    add(o.failRes);
    if (fmtBag(o.failRes)) notes.push(fmtBag(o.failRes));
    if (o.failLoseSci && f && (f.ships.cientifica ?? 0) > 0) {
      f.ships.cientifica = (f.ships.cientifica ?? 1) - 1;
      if (!f.ships.cientifica) delete f.ships.cientifica;
      notes.push(L('✝ La nave científica no vuelve.', '✝ The science vessel does not return.'));
    }
  }
  x.done[sys] = { turn: g.turn, label: o.label, ok };
  delete x.open[sys];
  delete x.ready[sys];
  fl(g).fleets = fl(g).fleets.filter((y) => Object.values(y.ships).some((n) => (n ?? 0) > 0));
  log(g, 'sistema', notes[0]);
  save();
  return notes;
}
