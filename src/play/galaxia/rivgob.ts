// 🏛 Fase D3 · GOBIERNO DE LOS IMPERIOS RIVALES: cada sistema rival tiene su gobernador con lealtad, y cada imperio
// una ley vigente que elige su Consejo (más tributo o más pan, mano dura o propaganda). La lealtad baja lejos de la
// capital, sin guarnición, sin fondos y, sobre todo, junto a tus mundos: las ideas anarquistas se contagian (más
// cuanto mayor es tu Respeto). Por debajo de 20 el sistema se subleva: no paga nada a su señor y, si en 10 turnos
// nadie lo aplaca (oro) o lo aplasta (guarnición o flota), se independiza. Si linda con tus mundos, los rebeldes te
// abren las puertas: queda libre y sin guarnición.
import { galaxy, garrisonOf, log, ownerOf, type GState } from './estado';
import { other } from './gen';
import { fl } from './flotas';
import { atPeace, LEADER, RIVALS, type Rival } from './diplomacia';
import { personaOf } from './agentes';
import { pol } from './politica';
import { hasTec } from './rivtec';

export type LawId = 'tributo' | 'mano_dura' | 'pan' | 'propaganda';
export const LAW_INFO: Record<LawId, { sign: string; text: string; inc: number; loy: number }> = {
  tributo: { sign: '💰', text: '+20 % de ingresos; la lealtad baja en todo el imperio.', inc: 1.2, loy: -0.5 },
  mano_dura: { sign: '⛓', text: 'Con guarnición de 2 o más, +1 de lealtad y sin contagio anarquista; sin ella, −1. Aplastar rebeliones no enfada al resto.', inc: 1, loy: 0 },
  pan: { sign: '🍞', text: '−10 % de ingresos (se reparte al pueblo); +1 de lealtad por turno.', inc: 0.9, loy: 1 },
  propaganda: { sign: '📯', text: '−5 % de ingresos; el contagio anarquista no les afecta.', inc: 0.95, loy: 0 },
};
export const LAW_NAME: Record<Rival, Record<LawId, string>> = {
  imperio: { tributo: 'Diezmo Imperial', mano_dura: 'Edicto de la Inquisición', pan: 'Limosna del Ministorum', propaganda: 'Credo Imperial' },
  tau: { tributo: 'Cuota del Bien Supremo', mano_dura: 'Vigilancia de la Casta Etérea', pan: 'Reparto de la Casta del Agua', propaganda: 'Doctrina del Bien Supremo' },
  orkos: { tributo: 'Diezmo del Jefe', mano_dura: '¡A palos!', pan: 'Juerga de Pelea', propaganda: '¡WAAAGH!' },
};
export const REBEL_AT = 20;
const REBEL_END = 35;
export const REBEL_MAX = 10;
const LAW_GAP = 8; // turnos mínimos entre cambios de ley
const BASE = 60; // la lealtad tiende hacia aquí (más o menos lo que empujen los factores)

export interface RGov {
  name: string;
  loyalty: number; // 0..100 (con decimales)
  since: number;
  rebel?: number; // turno en que se sublevó
}
export interface GovState {
  law: LawId;
  lawSince: number;
  gov: Record<string, RGov>;
  broke?: boolean; // el último turno no pudo pagar
}

const NAMES: Record<Rival, [string[], string[]]> = {
  imperio: [
    ['Lord Gobernador', 'Gobernadora', 'Comisario-Regente', 'Canonesa', 'Lord Marisal', 'Prefecta'],
    ['Varro Kael', 'Ilsa Morvane', 'Tiberio Haskel', 'Agnetha Drusk', 'Castor Vey', 'Odila Strann', 'Lucan Ferr', 'Mireth Calloway', 'Ansel Gorr', 'Sabine Ostrava', 'Hektor Vass', 'Reina Toll'],
  ],
  tau: [
    ["Por'el", "Por'o", "Shas'o", "Fio'el", "Kor'el", "Por'vre"],
    ["Vash'ya Kais", "T'au Seren", "Dal'yth Mont", "Bork'an Ukos", "Vior'la Ro'kan", "Sa'cea Elsy'eir", "Ke'lshan Tash'var", "Fal'shia Myen", "Au'taal Lin", "Elsy'eir Kauyon"],
  ],
  orkos: [
    ['Kaudillo', 'Jefe', 'Gran Jefe', 'Kapo', 'Mekániko Mayor', 'Nob'],
    ['Gorgutz', 'Skragnash', 'Uzgob Muerdekráneos', 'Grotsnik', 'Badrukk', 'Snagrod', 'Zogwort', 'Krugga', 'Mogrok Diente-Roto', 'Gitsmasha', 'Rukkzog', 'Dregmek'],
  ],
};
const hash = (...xs: (string | number)[]) => {
  let h = 2166136261;
  for (const x of xs) for (const ch of String(x)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
};
const nbrs = (g: GState, id: string) => galaxy(g).adj[id].map((l) => other(l, id));
const ownSys = (g: GState, f: Rival) => galaxy(g).systems.filter((s) => ownerOf(g, s.id) === f);

function newGov(g: GState, f: Rival, sys: string, loyalty: number): RGov {
  const [titles, names] = NAMES[f];
  const h = hash(g.seed, sys, g.turn, f);
  return { name: `${titles[h % titles.length]} ${names[(h >>> 8) % names.length]}`, loyalty, since: g.turn };
}
/** Ley con la que empieza cada caudillo, según su carácter. */
function firstLaw(g: GState, f: Rival): LawId {
  if (f === 'orkos') return 'propaganda';
  const t = personaOf(g, f).t;
  return t.codicia >= 60 ? 'tributo' : t.paranoia >= 60 ? 'mano_dura' : 'propaganda';
}
export function rgov(g: GState): Record<Rival, GovState> {
  const x = g as GState & { rgov?: Record<Rival, GovState> };
  x.rgov ??= Object.fromEntries(RIVALS.map((f) => [f, { law: firstLaw(g, f), lawSince: g.turn - LAW_GAP, gov: {} }])) as unknown as Record<Rival, GovState>;
  for (const f of RIVALS) {
    const s = x.rgov[f];
    for (const sy of ownSys(g, f)) s.gov[sy.id] ??= newGov(g, f, sy.id, 55 + (hash(g.seed, sy.id) % 16));
    for (const id of Object.keys(s.gov)) if (ownerOf(g, id) !== f) delete s.gov[id];
  }
  return x.rgov;
}
export const rivalRebel = (g: GState, sys: string) => {
  const f = ownerOf(g, sys) as Rival;
  return RIVALS.includes(f) && (g as GState & { rgov?: Record<Rival, GovState> }).rgov?.[f]?.gov[sys]?.rebel !== undefined;
};
export const lawMult = (g: GState, f: Rival) => LAW_INFO[rgov(g)[f].law].inc;

function capitalHops(g: GState, f: Rival): Map<string, number> {
  const gal = galaxy(g);
  const cap = ownSys(g, f).find((s) => s.capital) ?? ownSys(g, f)[0];
  const d = new Map<string, number>();
  if (!cap) return d;
  d.set(cap.id, 0);
  let front = [cap.id];
  while (front.length) {
    const next: string[] = [];
    for (const a of front)
      for (const l of gal.adj[a]) {
        const b = other(l, a);
        if (d.has(b)) continue;
        d.set(b, d.get(a)! + 1);
        next.push(b);
      }
    front = next;
  }
  return d;
}
/** Los factores que empujan la lealtad de un sistema (para el turno y para explicarlo). */
export function loyaltyPush(g: GState, f: Rival, sys: string, capH = capitalHops(g, f)): { total: number; why: string[] } {
  const s = rgov(g)[f];
  const why: string[] = [];
  let v = 0;
  const add = (n: number, w: string) => {
    if (!n) return;
    v += n;
    why.push(`${n > 0 ? '+' : ''}${n} ${w}`);
  };
  const gar = garrisonOf(g, sys);
  const law = s.law;
  add(LAW_INFO[law].loy, 'ley');
  if (law === 'mano_dura') add(gar >= 2 ? 1 : -1, gar >= 2 ? 'mano dura con guarnición' : 'mano dura sin guarnición');
  else add(gar >= 2 ? 0.5 : gar === 0 ? -1 : 0, gar === 0 ? 'sin guarnición' : 'guarnición');
  const far = capH.get(sys) ?? 9;
  if (far > 6) add(-0.5, 'lejos de la capital');
  if (s.broke) add(-1, 'sin fondos');
  // contagio anarquista: junto a tus mundos, más cuanto mayor es tu Respeto
  const anarchy = nbrs(g, sys).filter((n) => ownerOf(g, n) === 'anarquia').length;
  const immune = law === 'propaganda' || (law === 'mano_dura' && gar >= 3);
  if (anarchy && !immune) add(-(1 + (pol(g).respect >= 60 ? 1 : 0) + (anarchy >= 2 ? 0.5 : 0)), 'ideas anarquistas');
  // los orkos son leales mientras haya pelea
  if (f === 'orkos') add(!atPeace(f, g) ? 1 : 0, 'pelea');
  if (hasTec(g, f, 'administracion')) add(0.5, 'administración');
  const t = personaOf(g, f).t;
  add(Math.round((t.honor - 50) / 50) / 2, 'carácter del caudillo');
  return { total: v, why };
}

/** Fin de turno del gobierno de un imperio. Devuelve las notas visibles para ti. */
export function govTurn(g: GState, f: Rival, vis: Set<string>, broke: boolean, push: (text: string, seen: boolean) => void): void {
  const gal = galaxy(g);
  const s = rgov(g)[f];
  s.broke = broke;
  const capH = capitalHops(g, f);
  const L = LEADER[f].name;
  for (const [sys, gv] of Object.entries(s.gov)) {
    const nm = gal.byId[sys].name;
    const grace = g.turn - gv.since < 3;
    const p = loyaltyPush(g, f, sys, capH).total;
    // intrigas de palacio: un vaivén pequeño, determinista
    const noise = ((hash(g.seed, g.turn, sys) % 1000) / 1000 - 0.5) * 3;
    // (la capital nunca se subleva: su lealtad no baja de 25)
    gv.loyalty = Math.max(gal.byId[sys].capital ? 25 : 0, Math.min(100, gv.loyalty + (grace ? Math.max(0, p) : p) + noise + (BASE - gv.loyalty) * 0.05));
    const seen = vis.has(sys);
    if (gv.rebel === undefined && gv.loyalty < REBEL_AT) {
      gv.rebel = g.turn;
      push(`🔥 Rebelión en ${nm}: ${gv.name} se subleva contra ${L} (lealtad ${Math.round(gv.loyalty)}).`, seen);
    } else if (gv.rebel !== undefined && gv.loyalty >= REBEL_END) {
      gv.rebel = undefined;
      push(`🕊 La rebelión de ${nm} se apaga: ${gv.name} vuelve a obedecer a ${L}.`, seen);
    } else if (gv.rebel !== undefined && g.turn - gv.rebel >= REBEL_MAX) {
      const toYou = nbrs(g, sys).some((n) => ownerOf(g, n) === 'anarquia');
      g.owner[sys] = 'libre';
      g.garrison[sys] = toYou ? 0 : Math.max(1, garrisonOf(g, sys));
      if (seen || g.explored.includes(sys)) g.known[sys] = 'libre';
      delete s.gov[sys];
      const text = toYou
        ? `⛓ ${nm} se independiza de ${L} tras ${REBEL_MAX} turnos de rebelión. Los rebeldes miran a tus mundos y te abren las puertas: queda libre y sin guarnición.`
        : `⛓ ${nm} se independiza de ${L} tras ${REBEL_MAX} turnos de rebelión.`;
      push(text, true);
      log(g, 'imperio', text);
    }
  }
}

// ───────── acciones del Consejo ─────────
export interface GovAct {
  id: string;
  kind: 'ley' | 'calmar' | 'aplastar' | 'nombrar';
  target?: string;
  law?: LawId;
  u: number; // coste en unidades × ECO
  text: string;
  score: number;
}
export function govMenu(g: GState, f: Rival): GovAct[] {
  const gal = galaxy(g);
  const s = rgov(g)[f];
  const t = personaOf(g, f).t;
  const out: GovAct[] = [];
  const govs = Object.entries(s.gov);
  if (!govs.length) return out;
  const avg = govs.reduce((a, [, v]) => a + v.loyalty, 0) / govs.length;
  const rebels = govs.filter(([, v]) => v.rebel !== undefined);
  // cambiar de ley
  if (g.turn - s.lawSince >= LAW_GAP)
    for (const law of Object.keys(LAW_INFO) as LawId[]) {
      if (law === s.law) continue;
      const want =
        law === 'pan'
          ? (avg < 45 ? 2.5 : 0) + rebels.length * 0.5
          : law === 'tributo'
            ? (avg > 62 ? 1.5 : -1) + t.codicia / 50
            : law === 'mano_dura'
              ? t.paranoia / 40 + (rebels.length ? 0.8 : 0) - 0.5
              : govs.filter(([id]) => nbrs(g, id).some((n) => ownerOf(g, n) === 'anarquia')).length / 4;
      out.push({ id: `ley:${law}`, kind: 'ley', law, u: 6, text: `decretar «${LAW_NAME[f][law]}» (${LAW_INFO[law].text}) en lugar de «${LAW_NAME[f][s.law]}»`, score: 0.6 + want });
    }
  // aplacar con oro a los más desleales
  govs
    .filter(([, v]) => v.loyalty < 40)
    .sort((a, b) => +(b[1].rebel !== undefined) - +(a[1].rebel !== undefined) || a[1].loyalty - b[1].loyalty || a[0].localeCompare(b[0]))
    .slice(0, 3)
    .forEach(([id, v]) =>
      out.push({
        id: `calmar:${id}`,
        kind: 'calmar',
        target: id,
        u: 8,
        text: `${v.rebel !== undefined ? 'aplacar la rebelión de' : 'comprar la lealtad de'} ${v.name} en ${gal.byId[id].name} (lealtad ${Math.round(v.loyalty)}; +20)`,
        score: (v.rebel !== undefined ? 3 + (g.turn - v.rebel) / 3 : 1.2) + (40 - v.loyalty) / 20 + gal.byId[id].wealth / 100,
      }),
    );
  // aplastar: hace falta guarnición de 2 o una flota de guerra en el sistema
  for (const [id, v] of rebels) {
    const force = garrisonOf(g, id) >= 2 || fl(g).patrols.some((p) => p.fac === f && p.at === id && !p.civil);
    if (force)
      out.push({
        id: `aplastar:${id}`,
        kind: 'aplastar',
        target: id,
        u: 5,
        text: `aplastar la rebelión de ${gal.byId[id].name} a sangre y fuego (−1 de guarnición${s.law === 'mano_dura' ? '' : '; el resto de gobernadores se asusta: −3'})`,
        score: 2.5 + t.agresion / 40 + t.paranoia / 60 + (g.turn - v.rebel!) / 3,
      });
  }
  // relevar a un gobernador díscolo (no sublevado)
  govs
    .filter(([, v]) => v.rebel === undefined && v.loyalty < 32 && g.turn - v.since >= 6)
    .sort((a, b) => a[1].loyalty - b[1].loyalty)
    .slice(0, 1)
    .forEach(([id, v]) =>
      out.push({
        id: `nombrar:${id}`,
        kind: 'nombrar',
        target: id,
        u: 5,
        text: `relevar a ${v.name} en ${gal.byId[id].name} (lealtad ${Math.round(v.loyalty)}) por alguien de confianza (50)`,
        score: 1.3 + t.paranoia / 50,
      }),
    );
  return out;
}
export function govApply(g: GState, f: Rival, a: GovAct): string | null {
  const gal = galaxy(g);
  const s = rgov(g)[f];
  const L = LEADER[f].name;
  const gv = a.target ? s.gov[a.target] : undefined;
  switch (a.kind) {
    case 'ley':
      if (!a.law || a.law === s.law) return null;
      s.law = a.law;
      s.lawSince = g.turn;
      return `📜 ${L} decreta «${LAW_NAME[f][a.law]}».`;
    case 'calmar':
      if (!gv) return null;
      gv.loyalty = Math.min(100, gv.loyalty + 20);
      if (gv.rebel !== undefined && gv.loyalty >= REBEL_END) gv.rebel = undefined;
      return `🪙 ${L} compra la lealtad de ${gv.name} en ${gal.byId[a.target!].name}.`;
    case 'aplastar': {
      if (!gv || gv.rebel === undefined) return null;
      const id = a.target!;
      gv.rebel = undefined;
      gv.loyalty = 40;
      g.garrison[id] = Math.max(0, garrisonOf(g, id) - 1);
      if (s.law !== 'mano_dura') for (const o of Object.values(s.gov)) if (o !== gv) o.loyalty = Math.max(0, o.loyalty - 3);
      return `⚔ ${L} aplasta a sangre y fuego la rebelión de ${gal.byId[id].name}.`;
    }
    case 'nombrar':
      if (!gv) return null;
      s.gov[a.target!] = newGov(g, f, a.target! + '·', 50);
      return `🏛 ${L} releva a ${gv.name} en ${gal.byId[a.target!].name}: ahora manda ${s.gov[a.target!].name}.`;
  }
}
export function govSnapshot(g: GState, f: Rival) {
  const gal = galaxy(g);
  const s = rgov(g)[f];
  const govs = Object.entries(s.gov);
  return {
    ley_vigente: `${LAW_NAME[f][s.law]}: ${LAW_INFO[s.law].text}`,
    turnos_para_poder_cambiar_de_ley: Math.max(0, LAW_GAP - (g.turn - s.lawSince)),
    lealtad_media: govs.length ? Math.round(govs.reduce((a, [, v]) => a + v.loyalty, 0) / govs.length) : 0,
    rebeliones: govs.filter(([, v]) => v.rebel !== undefined).map(([id, v]) => `${gal.byId[id].name} (${v.name}, ${g.turn - v.rebel!}/${REBEL_MAX} turnos para independizarse)`),
    gobernadores_desleales: govs
      .filter(([, v]) => v.rebel === undefined && v.loyalty < 35)
      .sort((a, b) => a[1].loyalty - b[1].loyalty)
      .slice(0, 6)
      .map(([id, v]) => `${v.name} en ${gal.byId[id].name}: lealtad ${Math.round(v.loyalty)}`),
  };
}
/** Lo que sabe tu Inteligencia de su gobierno: todo si tienes espía en su territorio; si no, lo que ves. */
export function govIntel(g: GState, f: Rival, spied: boolean, vis: Set<string>) {
  const s = rgov(g)[f];
  const govs = Object.entries(s.gov).filter(([id]) => spied || vis.has(id));
  return {
    law: LAW_NAME[f][s.law],
    lawText: LAW_INFO[s.law].text,
    lawSign: LAW_INFO[s.law].sign,
    avg: govs.length ? Math.round(govs.reduce((a, [, v]) => a + v.loyalty, 0) / govs.length) : null,
    rebels: govs.filter(([, v]) => v.rebel !== undefined).map(([id, v]) => ({ id, name: v.name, left: REBEL_MAX - (g.turn - v.rebel!) })),
    shaky: govs.filter(([, v]) => v.rebel === undefined && v.loyalty < 35).length,
  };
}
/** Para el mapa y las fichas: el gobernador rival de un sistema (si lo hay). */
export function rivalGov(g: GState, sys: string): (RGov & { fac: Rival }) | null {
  const f = ownerOf(g, sys) as Rival;
  if (!RIVALS.includes(f)) return null;
  const gv = rgov(g)[f].gov[sys];
  return gv ? { ...gv, fac: f } : null;
}
