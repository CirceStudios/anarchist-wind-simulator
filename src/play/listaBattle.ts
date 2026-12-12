// Creador de ejércitos, fase C: convierte una Lista en lo que el motor ya sabe jugar. Circe o el jugador (Caos, bando
// P) reciben plantillas amigas creadas al vuelo; el Cogitador (Space Marines, bando E) recibe unidades rivales con sus
// armas explícitas, y un personaje LEADER unido se funde con su escuadra como el Capitán de siempre.
// Las unidades que ya existían en el simulador (simId) conservan su id: fotos, nombres de crónica y reglas propias.
import { ANARCHIST_WIND_UNITS } from '../data/anarchistWindArmy';
import { CATALOGO, equipar, estadisticas } from '../data/catalogo/catalogo';
import type { Lista, UnidadLista } from '../data/catalogo/listas';
import type { Ficha } from '../data/catalogo/tipos';
import type { BoardUnitInfo } from '../tutorial/scenes';
import type { EnemyUnitInScenario, FriendlyUnitTemplate, UnitKeyword, WeaponProfile } from '../types/warhammer';
import { L } from '../i18n';

const KW: ReadonlySet<string> = new Set<UnitKeyword>(['INFANTRY', 'CHARACTER', 'MOUNTED', 'VEHICLE', 'MONSTER', 'PSYKER', 'TERMINATOR', 'GRENADES', 'FLY']);

function keywords(f: Ficha, side: 'P' | 'E'): UnitKeyword[] {
  const out = f.keywords.filter((k) => KW.has(k)) as UnitKeyword[];
  if (f.abilities.includes('DEEP_STRIKE')) out.push('DEEP_STRIKE');
  for (const dd of ['DEADLY_DEMISE_1', 'DEADLY_DEMISE_D3', 'DEADLY_DEMISE_D6'] as const) if (f.abilities.includes(dd)) out.push(dd);
  if (side === 'P') out.unshift('HERETIC_ASTARTES');
  return [...new Set(out)];
}

/** Nombre corto para el tablero: «Hellblaster Squad» → «Hellblasters». */
export function nombreCorto(f: Ficha): string {
  return f.name
    .replace(/\s+Squad\b/, '')
    .replace(/\s+With Jump Packs\b/i, L(' (retrorreactores)', ' (Jump Packs)'))
    .replace(/^Lord Discordant on Helstalker$/, 'Lord Discordant')
    .replace(/\bVeteran\b/, L('Veteranos', 'Veterans'))
    .trim()
    .replace(/^(Hellblaster|Intercessor|Assault Intercessor|Heavy Intercessor|Terminator|Aggressor|Eradicator|Inceptor|Scout|Outrider|Infernus)$/, '$1s');
}

const TEMPLATE_BY_ID = Object.fromEntries(ANARCHIST_WIND_UNITS.map((u) => [u.id, u]));

/** Ids de motor: la primera copia de una unidad que ya existía conserva su id; el resto, uno nuevo. */
function motorIds(l: Lista, side: 'P' | 'E', reuse: (u: UnidadLista, f: Ficha) => boolean): Map<string, string> {
  const ids = new Map<string, string>();
  const taken = new Set<string>();
  for (const u of l.units) {
    const f = CATALOGO[u.ficha];
    const sim = f?.simId;
    if (sim && !taken.has(sim) && reuse(u, f)) {
      ids.set(u.uid, sim);
      taken.add(sim);
    } else ids.set(u.uid, `${side === 'P' ? 'p' : 'e'}_${u.uid}`);
  }
  return ids;
}

const gearKey = (ws: { name: string }[]) => [...new Set(ws.map((w) => w.name.replace(/\s*\(×\d+\)$/, '')))].sort().join('|');
const sameGear = (a: { name: string }[], b: { name: string }[]) => gearKey(a) === gearKey(b);

// ───────────── bando P: Circe o el jugador (Caos) ─────────────

export interface EjercitoP {
  templates: FriendlyUnitTemplate[]; // plantillas nuevas (las que ya existían no se repiten)
  board: BoardUnitInfo[];
  reused: string[]; // ids de plantillas del simulador que entran tal cual
  warlord?: string; // id de motor del Señor de la Guerra
}

export function ejercitoP(l: Lista): EjercitoP {
  // una unidad del simulador se reutiliza solo si la lista la lleva con su tamaño de siempre y su equipo por defecto
  const ids = motorIds(l, 'P', (u, f) => {
    const t = TEMPLATE_BY_ID[f.simId!];
    // y solo si el armamento que enseña la lista es el de la plantilla; si no, se materializa el de la lista
    return !!t && t.modelsCount === u.models && !u.picks.length && sameGear(equipar(f, u.models, u.picks), t.weapons);
  });
  const templates: FriendlyUnitTemplate[] = [];
  const board: BoardUnitInfo[] = [];
  const reused: string[] = [];
  for (const u of l.units) {
    const f = CATALOGO[u.ficha];
    if (!f) continue;
    const id = ids.get(u.uid)!;
    const host = u.joins ? ids.get(u.joins) : undefined;
    const t = TEMPLATE_BY_ID[id];
    if (t) {
      reused.push(id);
      board.push({ id, label: nombreCorto(f), side: 'FRIENDLY', models: t.modelsCount, baseMm: t.baseMm, ovalMm: t.ovalDimsMm, ...(host ? { attachedTo: host } : {}) });
      continue;
    }
    const size = f.sizes.find((s) => s.models === u.models) ?? f.sizes[0];
    templates.push({
      id,
      name: f.name,
      points: size.points,
      modelsCount: u.models,
      baseMm: f.baseMm,
      ...(f.ovalMm ? { ovalDimsMm: f.ovalMm } : {}),
      stats: estadisticas(f, u.models, u.picks),
      keywords: keywords(f, 'P'),
      role: f.role,
      pdfPage: 0,
      dossierQuote: '',
      movementNotes: [],
      tacticalCombos: [],
      idealStratagems: [],
      ...(f.leads ? { canLeadUnitIds: f.leads.map((x) => l.units.filter((y) => y.ficha === x).map((y) => ids.get(y.uid)!)).flat() } : {}),
      specialRules: f.rules.map(([name, summary]) => ({ name, summary })),
      weapons: equipar(f, u.models, u.picks).map((w) => ({ ...w, id: `${id}_${w.id}` })),
      fromList: true,
      ficha: f.id,
      ...(f.simId ? { kind: f.simId } : {}),
    });
    board.push({ id, label: nombreCorto(f), side: 'FRIENDLY', models: u.models, baseMm: f.baseMm, ovalMm: f.ovalMm, ...(host ? { attachedTo: host } : {}) });
  }
  const w = l.units.find((u) => u.warlord);
  return { templates, board, reused, ...(w ? { warlord: ids.get(w.uid) } : {}) };
}

// ───────────── bando E: el Cogitador (Space Marines) ─────────────

export interface EjercitoE {
  enemies: EnemyUnitInScenario[];
  warlord: string | null; // unidad que contiene al Señor de la Guerra
  labels: Record<string, string>; // nombre corto para el tablero
}

const split = (ws: WeaponProfile[]) => ({ ranged: ws.filter((w) => w.type === 'RANGED'), melee: ws.filter((w) => w.type === 'MELEE') });

export function ejercitoE(l: Lista): EjercitoE {
  // los personajes LEADER unidos se funden con su escuadra; los SUPPORT, de momento, van por su cuenta
  const leaderOf = new Map<string, UnidadLista>();
  for (const u of l.units) if (u.joins && CATALOGO[u.ficha]?.abilities.includes('LEADER') && !leaderOf.has(u.joins)) leaderOf.set(u.joins, u);
  const merged = new Set([...leaderOf.values()].map((u) => u.uid));
  const ids = motorIds(l, 'E', (u) => !merged.has(u.uid));
  const enemies: EnemyUnitInScenario[] = [];
  let warlord: string | null = null;
  const labels: Record<string, string> = {};
  let col = 0;
  for (const u of l.units) {
    if (merged.has(u.uid)) continue;
    const f = CATALOGO[u.ficha];
    if (!f) continue;
    const id = ids.get(u.uid)!;
    const lead = leaderOf.get(u.uid);
    const lf = lead ? CATALOGO[lead.ficha] : undefined;
    const ws = equipar(f, u.models, u.picks).map((w) => ({ ...w, id: `${id}_${w.id}` }));
    const lws = lead && lf ? equipar(lf, lead.models, lead.picks).map((w) => ({ ...w, id: `${id}_leader_${w.id}`, name: `${nombreCorto(lf)}: ${w.name}`, countInUnit: 1 })) : [];
    const size = f.sizes.find((s) => s.models === u.models) ?? f.sizes[0];
    enemies.push({
      id,
      name: lf ? `${f.name} + ${lf.name}` : f.name,
      points: size.points,
      faction: 'Space Marines',
      modelsCount: u.models,
      baseMm: f.baseMm,
      ...(f.ovalMm ? { ovalDimsMm: f.ovalMm } : {}),
      position: { x: 46 + (col % 3) * 3, y: 6 + col * 5 }, // el despliegue automático la recoloca
      stats: estadisticas(f, u.models, u.picks),
      keywords: keywords(f, 'E'),
      ...(lf && lead
        ? { leaderProfile: { name: lf.name, points: lf.sizes[0].points, baseMm: lf.baseMm, stats: estadisticas(lf, lead.models, lead.picks), keywords: keywords(lf, 'E'), grantAbility: lf.rules.map((r) => r[0]).join(', ') } }
        : {}),
      specialAbility: f.rules.map((r) => `${r[0]}: ${r[1]}`).join(' '),
      weapons: split([...ws, ...lws]),
      fromList: true,
      ficha: f.id,
    });
    labels[id] = lf ? `${nombreCorto(f)} + ${nombreCorto(lf)}` : nombreCorto(f);
    col++;
    if (u.warlord || lead?.warlord) warlord = id;
  }
  return { enemies, warlord, labels };
}
