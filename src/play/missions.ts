// Misiones del mazo 2025 (Chapter Approved): primarias, secundarias (tácticas o fijas),
// cartas de giro (Twist) y cartas Challenger para quien va perdiendo.
// Aquí están las cartas y cómo se puntúan; flow.ts decide CUÁNDO se miran.
import { ObjectiveMarker } from '../types/warhammer';
import { battle, MESA_W } from './battle';
import type { Answer, Choice, Step } from './flow';
import {
  enemyOrFriendStats,
  Game,
  H,
  hasLeader,
  inZone,
  isVehicle,
  keywordsOf,
  onTable,
  other,
  Side,
  squadModels,
  squadOf,
  squads,
  terrainPolys,
  unitName,
  W,
  ROUNDS,
  objectiveOf,
  kindOf,
} from './game';
import type { Pos } from '../tutorial/scenes';
import { L } from '../i18n';

export const PRIMARY_CAP = 50;
export const SECONDARY_CAP = 40;

// ───────────── definiciones ─────────────

export type PrimKey = 'takehold' | 'hidden' | 'trust' | 'linchpin' | 'purge' | 'scorched' | 'supply' | 'terraform';
export const PRIMARIES: Record<PrimKey, { name: string; text: string; action?: { key: string; label: string; hint: string } }> = {
  takehold: {
    name: 'Take and Hold',
    get text() { return L('Al final de tu Fase de Mando (desde la ronda 2): 5 PV por objetivo que controles (máx. 15).', 'At the end of your Command phase (from Round 2): 5 VP per objective you control (max 15).'); },
  },
  hidden: {
    name: 'Hidden Supplies',
    get text() { return L('El objetivo central se desplaza 6" hacia una esquina y aparece otro en la diagonal opuesta. Al final de tu Mando: 5 PV si controlas 1 objetivo fuera de tu zona, +5 si son 2, +5 si controlas más que el rival.', 'Center objective shifts 6" toward a corner and another spawns opposite. End of your Command: 5 VP if you control 1 away objective, +5 for 2, +5 if you control more than your opponent.'); },
  },
  trust: {
    name: 'Burden of Trust',
    get text() { return L('Al final de tu Mando: 4 PV por objetivo que controles fuera de tu zona, y cada objetivo tuyo queda vigilado por una unidad. Al final del turno rival: 2 PV por cada unidad tuya que siga vigilando un objetivo que controlas.', 'End of your Command: 4 VP per away objective controlled, and each objective is guarded by a unit. End of opponent’s turn: 2 VP per guarding unit still holding a controlled objective.'); },
  },
  linchpin: {
    name: 'Linchpin',
    get text() { return L('Al final de tu Mando: si controlas el objetivo de tu zona, 3 PV por él y 5 PV por cada otro objetivo (máx. 15). Si no, solo 3 PV por objetivo.', 'End of your Command: if you control your home objective, 3 VP for it and 5 VP per other objective (max 15). Otherwise only 3 VP per objective.'); },
  },
  purge: {
    name: 'Purge the Foe',
    get text() { return L('Al final de tu Mando: 4 PV si controlas algún objetivo, +4 si controlas más que el rival. Al final de cada ronda: 4 PV si destruiste alguna unidad, +4 si destruiste más de las que perdiste.', 'End of your Command: 4 VP if you control any objective, +4 if more than opponent. End of each round: 4 VP if you destroyed any unit, +4 if more than you lost.'); },
  },
  scorched: {
    name: 'Scorched Earth',
    get text() { return L('Al final de tu Mando: 5 PV por objetivo controlado (máx. 10). Acción QUEMAR (desde la ronda 2): si al final del siguiente turno rival sigues ahí y lo controlas, el objetivo arde y desaparece: 5 PV si estaba en tierra de nadie, 10 si estaba en la zona rival.', 'End of your Command: 5 VP per objective controlled (max 10). BURN Action (from Round 2): if still there and controlling it at end of next enemy turn, burn and remove it: 5 VP in No Man’s Land, 10 VP in enemy zone.'); },
    action: {
      key: 'burn',
      get label() { return L('🔥 Quemar objetivo', '🔥 Burn Objective'); },
      get hint() { return L('acción: no dispara; arde al final del próximo turno rival si lo sigues controlando', 'action: cannot shoot; burns at end of next enemy turn if still controlled'); },
    },
  },
  supply: {
    name: 'Supply Drop',
    get text() { return L('Dos objetivos de tierra de nadie (Alfa y Omega) desaparecen al empezar las rondas 4 y 5. Al final de tu Mando, por cada objetivo de tierra de nadie que controles: 5 PV en las rondas 2-3, 8 en la 4 y 15 en la 5.', 'Two No Man’s Land objectives (Alpha and Omega) disappear at the start of Rounds 4 and 5. End of your Command, per No Man’s Land objective controlled: 5 VP in Rounds 2–3, 8 in Round 4, 15 in Round 5.'); },
  },
  terraform: {
    name: 'Terraform',
    get text() { return L('Al final de tu Mando: 4 PV por objetivo controlado (máx. 12). Acción TERRAFORMAR en objetivos fuera de tu zona: al final de cada turno, 1 PV por objetivo terraformado por ti.', 'End of your Command: 4 VP per objective controlled (max 12). TERRAFORM Action on away objectives: end of each turn, 1 VP per objective terraformed by you.'); },
    action: {
      key: 'terraform',
      get label() { return L('🌋 Terraformar', '🌋 Terraform'); },
      get hint() { return L('acción: no dispara; al final del turno el objetivo queda terraformado si lo controlas', 'action: cannot shoot; objective becomes terraformed at turn end if controlled'); },
    },
  },
};

export type SecKey =
  | 'tempting'
  | 'recover'
  | 'assassination'
  | 'cull'
  | 'behind'
  | 'denial'
  | 'bringdown'
  | 'cleanse'
  | 'might'
  | 'stronghold'
  | 'fronts'
  | 'locus'
  | 'lines'
  | 'marked'
  | 'prisoners'
  | 'overwhelming'
  | 'sabotage'
  | 'nml'
  | 'storm';

interface SecDef {
  name: string;
  text: string;
  fixedText?: string; // texto si se juega como misión fija
  fixed?: boolean; // se puede elegir como fija
  action?: { label: string; hint: string };
}

export const SECONDARIES: Record<SecKey, SecDef> = {
  tempting: {
    name: 'A Tempting Target',
    get text() { return L('El rival elige un objetivo de tierra de nadie. Al final de cualquier turno, si lo controlas: 5 PV.', 'Opponent picks a No Man’s Land objective. At the end of any turn, if you control it: 5 VP.'); },
  },
  recover: {
    name: 'Recover Assets',
    get text() { return L('Acción con 2-3 unidades, cada una ENTERA en una zona distinta (tu zona, tierra de nadie, zona rival). Al final de tu turno: 3 PV con 2 unidades, 5 PV con 3.', 'Action with 2–3 units, each WHOLLY in a different zone (home, No Man’s Land, enemy zone). End of your turn: 3 VP for 2 units, 5 VP for 3.'); },
    action: {
      get label() { return '📦 Recover Assets'; },
      get hint() { return L('acción: la unidad no dispara; cuenta su zona (tuya, centro o rival)', 'action: unit cannot shoot; counts its battlefield zone (home, center, or enemy)'); },
    },
  },
  assassination: {
    name: 'Assassination',
    fixed: true,
    get text() { return L('Al final de cualquier turno: 5 PV si murió un PERSONAJE enemigo este turno, o si ya no le queda ninguno.', 'End of any turn: 5 VP if an enemy CHARACTER was destroyed this turn, or none remain.'); },
    get fixedText() { return L('Cada PERSONAJE enemigo destruido: 4 PV si tenía 4+ heridas, 3 PV si menos.', 'Each enemy CHARACTER destroyed: 4 VP if 4+ Wounds, 3 VP if fewer.'); },
  },
  cull: {
    name: 'Cull the Horde',
    fixed: true,
    get text() { return L('Al final de cualquier turno: 5 PV si destruiste una unidad de INFANTERÍA enemiga de 13+ miniaturas.', 'End of any turn: 5 VP if you destroyed an enemy INFANTRY unit of 13+ models.'); },
    get fixedText() { return L('Cada unidad de INFANTERÍA enemiga de 13+ miniaturas destruida: 5 PV.', 'Each enemy INFANTRY unit of 13+ models destroyed: 5 VP.'); },
  },
  behind: {
    name: 'Behind Enemy Lines',
    fixed: true,
    get text() { return L('Al final de tu turno: 3 PV con una unidad ENTERA en la zona rival; 4 PV con dos o más.', 'End of your turn: 3 VP with 1 unit WHOLLY inside the enemy zone; 4 VP with 2 or more.'); },
  },
  denial: {
    name: 'Area Denial',
    get text() { return L('Al final de tu turno, con una unidad a 3" del centro: 2 PV si no hay enemigos a 3" del centro; 5 PV si no los hay a 6".', 'End of your turn, with a unit within 3" of center: 2 VP if no enemies within 3" of center; 5 VP if none within 6".'); },
  },
  bringdown: {
    name: 'Bring It Down',
    fixed: true,
    get text() { return L('Al final de cualquier turno: 4 PV si destruiste un VEHÍCULO o MONSTRUO enemigo.', 'End of any turn: 4 VP if you destroyed an enemy VEHICLE or MONSTER.'); },
    get fixedText() { return L('Cada VEHÍCULO o MONSTRUO destruido: 2 PV, +2 si tenía 15+ heridas en total, +2 más si 20+.', 'Each VEHICLE or MONSTER destroyed: 2 VP, +2 if 15+ total Wounds, +2 more if 20+.'); },
  },
  cleanse: {
    name: 'Cleanse',
    fixed: true,
    get text() { return L('Acción en objetivos fuera de tu zona. Al final de tu turno, si sigues ahí y lo controlas: 1 objetivo purificado = 4 PV, 2 o más = 5 PV.', 'Action on objectives outside your zone. End of your turn, if still there & controlled: 1 cleansed = 4 VP, 2+ = 5 VP.'); },
    get fixedText() { return L('Igual, pero 4 PV tanto con 1 como con 2 objetivos purificados.', 'Same, but 4 VP for either 1 or 2 objectives cleansed.'); },
    action: {
      label: '✨ Cleanse',
      get hint() { return L('acción: la unidad no dispara; purifica el objetivo al final de tu turno', 'action: unit cannot shoot; cleanses the objective at end of your turn'); },
    },
  },
  might: {
    name: 'Display of Might',
    get text() { return L('Al final de cualquier turno: 4 PV si tienes más unidades ENTERAS en tierra de nadie que el rival.', 'End of any turn: 4 VP if you have more units WHOLLY in No Man’s Land than your opponent.'); },
  },
  stronghold: {
    name: 'Defend Stronghold',
    get text() { return L('Desde la ronda 2, al final del turno rival: 3 PV si controlas algún objetivo de tu zona.', 'From Round 2, end of opponent’s turn: 3 VP if you control any objective in your deployment zone.'); },
  },
  fronts: {
    name: 'Engage on All Fronts',
    fixed: true,
    get text() { return L('Al final de tu turno, presencia (unidad entera en un cuarto de mesa y a más de 6" del centro): 2 cuartos = 1 PV, 3 = 2 PV, 4 = 4 PV.', 'End of your turn, presence (unit wholly in a table quarter and >6" from center): 2 quarters = 1 VP, 3 = 2 VP, 4 = 4 VP.'); },
  },
  locus: {
    name: 'Establish Locus',
    fixed: true,
    get text() { return L('Acción con una unidad. Al final de tu turno: 2 PV si está a 6" del centro; 4 PV si está en la zona rival.', 'Action with one unit. End of your turn: 2 VP if within 6" of center; 4 VP if inside enemy zone.'); },
    action: {
      label: '🔯 Establish Locus',
      get hint() { return L('acción: la unidad no dispara; puntúa si acaba en el centro o en zona rival', 'action: unit cannot shoot; scores at center or in enemy zone'); },
    },
  },
  lines: {
    name: 'Extend Battle Lines',
    get text() { return L('Al final de tu turno: 4 PV si controlas un objetivo de tu zona Y otro de tierra de nadie; 2 PV solo con el de tierra de nadie.', 'End of your turn: 4 VP if you control both a home objective AND a No Man’s Land objective; 2 VP with No Man’s Land only.'); },
  },
  marked: {
    name: 'Marked for Death',
    get text() { return L('El rival elige 3 unidades suyas (Alfa) y tú una más (Gamma). Al final de cualquier turno: 5 PV si cayó una Alfa; si no, 2 PV si cayó la Gamma.', 'Opponent picks 3 of their units (Alpha) and you pick 1 more (Gamma). End of any turn: 5 VP if an Alpha fell; else 2 VP if Gamma fell.'); },
  },
  prisoners: {
    name: 'No Prisoners',
    fixed: true,
    get text() { return L('Mientras esté activa: 2 PV por cada unidad enemiga destruida (máx. 5).', 'While active: 2 VP per enemy unit destroyed (max 5).'); },
    get fixedText() { return L('Cada unidad enemiga destruida que no sea un PERSONAJE suelto: 2 PV (máx. 5 por turno).', 'Each enemy unit destroyed (excluding lone CHARACTERS): 2 VP (max 5 per turn).'); },
  },
  overwhelming: {
    name: 'Overwhelming Force',
    get text() { return L('Mientras esté activa: 3 PV por cada unidad enemiga destruida que empezó el turno sobre un objetivo (máx. 5).', 'While active: 3 VP per enemy unit destroyed that started the turn within range of an objective (max 5).'); },
  },
  sabotage: {
    name: 'Sabotage',
    get text() { return L('Acción con una unidad dentro de una pieza de terreno y fuera de tu zona. Al final del siguiente turno rival, si sigue viva: 3 PV, o 6 PV si está en la zona rival.', 'Action inside a terrain feature outside your deployment zone. End of next enemy turn if alive: 3 VP, or 6 VP if inside enemy zone.'); },
    action: {
      label: '💥 Sabotage',
      get hint() { return L('acción: la unidad no dispara; puntúa al final del siguiente turno rival', 'action: unit cannot shoot; scores at end of next enemy turn'); },
    },
  },
  nml: {
    name: "Secure No Man's Land",
    get text() { return L('Al final de tu turno: 2 PV con un objetivo de tierra de nadie; 5 PV con dos o más.', 'End of your turn: 2 VP with 1 No Man’s Land objective; 5 VP with 2 or more.'); },
  },
  storm: {
    name: 'Storm Hostile Objective',
    fixed: true,
    get text() { return L('Al final de tu turno: 4 PV si controlas un objetivo que era del rival al empezar el turno (o, si el rival no tenía ninguno, uno nuevo para ti).', 'End of your turn: 4 VP if you control an objective controlled by your opponent at turn start (or a newly captured one if they held none).'); },
  },
};

export const FIXED_SECONDARIES = (Object.keys(SECONDARIES) as SecKey[]).filter((k) => SECONDARIES[k].fixed);

export type TwistKey = 'adapt' | 'bloodlust' | 'octane' | 'lords' | 'pride' | 'night' | 'blank' | 'escalation';
export const TWISTS: Record<TwistKey, { name: string; text: string }> = {
  adapt: {
    name: 'Adapt or Die',
    get text() { return L('Tácticas: dos veces por batalla, al robar una secundaria puedes robar otra y quedarte con la que prefieras. Fijas: una vez, al final de tu turno, cambias una por otra fija.', 'Tactical: twice per battle when drawing a secondary, draw an extra and keep one. Fixed: once at end of your turn, swap one for another fixed mission.'); },
  },
  bloodlust: {
    name: 'Bloodlust',
    get text() { return L('Se puede cargar desde 18" (no 12") y las cargas se tiran con 3D6.', 'Units can declare Charges from up to 18" (instead of 12") and roll 3D6.'); },
  },
  octane: {
    name: 'High Octane',
    get text() { return L('Al Avanzar no se tira dado: siempre +6".', 'Do not roll when Advancing: always add +6" to Move.'); },
  },
  lords: {
    name: 'Lords of War',
    get text() { return L('Las armas de los SEÑORES DE LA GUERRA (no vehículos) tienen +3 Ataques.', 'Weapons of WARLORDS (non-Vehicle) gain +3 Attacks.'); },
  },
  pride: {
    name: 'Martial Pride',
    get text() { return L('Las unidades BATTLELINE pueden empezar acciones tras Avanzar, y empezar una acción no les impide disparar.', 'BATTLELINE units can perform Actions after Advancing, and performing an Action does not stop them from shooting.'); },
  },
  night: {
    name: 'Night Fighting',
    get text() { return L('Solo se puede disparar a unidades a 18" o menos.', 'Units can only shoot targets within 18".'); },
  },
  blank: {
    name: 'Point Blank',
    get text() { return L('Las armas a distancia (salvo [BLAST]) tienen [PISTOL]: se puede disparar trabado en combate, contra quien te traba.', 'Ranged weapons (except [BLAST]) gain [PISTOL]: can shoot while engaged against units in Engagement Range.'); },
  },
  escalation: {
    name: 'Rapid Escalation',
    get text() { return L('En la ronda 1 puedes bajar unidades de la Reserva (hasta 400 pts) a 6" de un borde, fuera de la zona rival. No vale Deep Strike.', 'In Round 1, you can arrive Reserves (up to 400 pts) within 6" of a board edge outside enemy zone (no Deep Strike).'); },
  },
};

export type ChKey = 'attrition' | 'dugin' | 'comms' | 'focused' | 'overline' | 'extraction' | 'selfpres' | 'sow' | 'zone';
export const CHALLENGERS: Record<ChKey, { name: string; text: string; strat: string; stratText: string; stratKey?: string }> = {
  attrition: {
    name: 'Attrition',
    get text() { return L('Al final de tu turno: 3 PV si destruiste alguna unidad enemiga este turno.', 'End of your turn: 3 VP if you destroyed any enemy unit this turn.'); },
    strat: 'Pivotal Moment',
    stratKey: 'pivotal',
    get stratText() { return L('Movimiento: una unidad puede disparar y cargar aunque haya Avanzado o Retrocedido.', 'Movement: a unit can shoot and charge even after Advancing or Falling Back.'); },
  },
  dugin: {
    name: 'Dug In',
    get text() { return L('Al final de tu turno: 1 PV por objetivo que controles (máx. 3).', 'End of your turn: 1 VP per objective you control (max 3).'); },
    strat: 'Harbored Power',
    stratKey: 'harbored',
    get stratText() { return L('Disparo o Combate: las armas de una unidad ganan [HAZARDOUS] y Lethal o Sustained Hits.', 'Shooting or Fight: a unit’s weapons gain [HAZARDOUS] and Lethal or Sustained Hits.'); },
  },
  comms: {
    name: 'Establish Comms',
    get text() { return L('Acción con una unidad a más de 15" de todas tus otras unidades: 3 PV al momento.', 'Action with a unit >15" from all your other units: 3 VP immediately.'); },
    strat: 'Renewed Focus',
    stratKey: 'focus',
    get stratText() { return L('Disparo o Combate: una unidad repite los 1 al impactar y los 1 al herir.', 'Shooting or Fight: a unit re-rolls Hit and Wound rolls of 1.'); },
  },
  focused: {
    name: 'Focused Effort',
    get text() { return L('Al final de tu turno: 3 PV si dos o más de tus unidades hirieron a la misma unidad enemiga.', 'End of your turn: 3 VP if two or more of your units inflicted wounds on the same enemy unit.'); },
    strat: 'Burst of Speed',
    stratKey: 'burst',
    get stratText() { return L('Final del Disparo: una unidad se mueve D6".', 'End of Shooting: a unit moves D6".'); },
  },
  overline: {
    name: 'Over the Line',
    get text() { return L('Al final de tu turno: 3 PV si tienes una unidad en la zona rival.', 'End of your turn: 3 VP if you have a unit in the enemy deployment zone.'); },
    strat: 'Great Haste',
    stratKey: 'haste',
    get stratText() { return L('Movimiento: una unidad suma D6" a su Movimiento.', 'Movement: a unit adds D6" to its Move characteristic.'); },
  },
  extraction: {
    name: 'Secure Extraction Zone',
    get text() { return L('Acción con una unidad fuera de tu zona y ENTERA a 9" de un borde: 3 PV al momento.', 'Action with a unit outside your zone and WHOLLY within 9" of a board edge: 3 VP immediately.'); },
    strat: 'Force a Breach',
    get stratText() { return L('Mover atravesando miniaturas y terreno (en este simulador no cambia nada).', 'Move through models and terrain (no mechanical change in this simulator).'); },
  },
  selfpres: {
    name: 'Self Preservation',
    get text() { return L('Acción con una unidad: 3 PV al final de tu turno si está a más de 18" de todos los enemigos.', 'Action with one unit: 3 VP at end of turn if >18" from all enemy units.'); },
    strat: 'All In',
    get stratText() { return L('Agruparse 6" en combate (en este simulador no cambia nada).', 'Pile In 6" in combat (no mechanical change in this simulator).'); },
  },
  sow: {
    name: 'Sow Chaos',
    get text() { return L('Al final de tu turno: 3 PV si mataste miniaturas de dos o más unidades enemigas distintas.', 'End of your turn: 3 VP if you destroyed models from two or more different enemy units.'); },
    strat: 'Opportunistic Strike',
    stratKey: 'opstrike',
    get stratText() { return L('Disparo: elige un enemigo a 6" y visible; tira 6D6, cada 4+ es una herida mortal.', 'Shooting: pick a visible enemy within 6"; roll 6D6, each 4+ deals 1 mortal wound.'); },
  },
  zone: {
    name: 'Zone Defence',
    get text() { return L('Al final de tu turno, 1 PV por zona con una unidad tuya entera: tu zona, 6" del centro, tierra de nadie, zona rival (máx. 3, 1 por unidad).', 'End of your turn, 1 VP per area with a unit wholly inside: home zone, 6" of center, No Man’s Land, enemy zone (max 3, 1 per unit).'); },
    strat: 'Strategic Retreat',
    stratKey: 'retreat',
    get stratText() { return L('Disparo: una unidad (no vehículo ni monstruo) vuelve a la Reserva.', 'Shooting: one non-Vehicle/non-Monster unit returns to Strategic Reserves.'); },
  },
};

/** Las acciones del Challenger se resuelven al momento o al final del turno. */
export const CH_ACTIONS: Partial<Record<ChKey, { label: string; hint: string }>> = {
  comms: {
    label: '📡 Establish Comms',
    get hint() { return L('acción: a más de 15" de tus otras unidades; 3 PV al momento', 'action: >15" from your other units; 3 VP immediately'); },
  },
  extraction: {
    label: '🚁 Secure Extraction Zone',
    get hint() { return L('acción: fuera de tu zona y entera a 9" de un borde; 3 PV al momento', 'action: outside your zone and wholly within 9" of an edge; 3 VP immediately'); },
  },
  selfpres: {
    label: '🛡 Self Preservation',
    get hint() { return L('acción: 3 PV si al final del turno está a más de 18" de los enemigos', 'action: 3 VP if >18" from enemies at turn end'); },
  },
};

// ───────────── estado en la partida ─────────────

export interface Card {
  key: SecKey;
  obj?: string; // A Tempting Target
  alpha?: string[]; // Marked for Death
  gamma?: string | null;
  got?: number; // PV ganados este turno (cartas "mientras esté activa")
}

export interface PendingAction {
  side: Side;
  key: string; // burn, terraform, recover, cleanse, locus, sabotage, selfpres
  unit: string;
  obj?: string;
  area?: string; // recover
  round: number;
  until: 'turn' | 'oppTurn'; // se completa al final de este turno o del siguiente turno rival
}

export interface DestroyEvent {
  id: string;
  side: Side; // dueño de lo destruido
  unit: boolean; // la unidad entera (no solo su líder)
  character: boolean;
  charWounds: number;
  horde: boolean; // INFANTERÍA de 13+
  big: boolean; // VEHÍCULO o MONSTRUO
  totalWounds: number;
  startedOnObj: boolean;
  bodyguardOrTroop: boolean;
  by?: Side;
}

/** Momento en que se puntúa (no siempre es la misma fase: depende de la misión y de la carta). */
export type ScoreAt = 'mando' | 'mandoFinal' | 'finTurno' | 'finTurnoRival' | 'finRonda' | 'accion' | 'accionFin';
export interface Scored {
  side: Side;
  round: number;
  kind: 'prim' | 'sec';
  vp: number;
  text: string;
  // para la pantalla que explica cada puntuación (partidas antiguas: no los tienen)
  n?: number;
  turn?: Side; // de quién era el turno
  at?: ScoreAt;
  rule?: string; // texto de la carta o misión
  total?: { P: number; E: number }; // marcador justo después
}

export interface MissionState {
  primary: PrimKey;
  secMode: 'tactical' | 'fixed';
  twist: TwistKey | null;
  challengerOn: boolean;
  deck: Record<Side, SecKey[]>;
  hand: Record<Side, Card[]>;
  vpPrim: Record<Side, number>;
  vpSec: Record<Side, number>;
  scored: Scored[];
  actions: PendingAction[];
  done: { side: Side; key: string; unit: string; obj?: string; area?: string }[]; // acciones completadas este turno
  terra: Record<string, Side>;
  guards: Record<Side, Record<string, string>>; // unidad → objetivo que vigila
  supply: { alpha: string | null; omega: string | null };
  startOnObj: string[];
  startControl: Record<string, Side | null>;
  events: DestroyEvent[]; // este turno
  roundKills: Record<Side, number>; // unidades destruidas DE ese bando en esta ronda
  hits: Record<string, string[]>; // este turno: unidad enemiga → tus unidades que la hirieron
  challenger: Record<Side, ChKey | null>;
  chUse: Record<Side, 'mission' | 'strat' | null>;
  chStratUsed: Record<Side, boolean>;
  adaptLeft: Record<Side, number>;
  discardedThisTurn: boolean;
}

export interface MissionConfig {
  primary: PrimKey | 'random';
  secMode: 'tactical' | 'fixed';
  fixed: [SecKey, SecKey];
  twist: TwistKey | 'none' | 'random';
  challenger: boolean;
}

export const DEFAULT_MISSION: MissionConfig = { primary: 'random', secMode: 'tactical', fixed: ['behind', 'assassination'], twist: 'none', challenger: false };

function shuffle<T>(a: T[]): T[] {
  const out = [...a];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const pick = <T>(a: T[]): T => a[Math.floor(Math.random() * a.length)];

// ───────────── geometría de misión ─────────────

export type Area = 'P' | 'E' | 'NML';

export function areaOfPoint(p: Pos): Area {
  if (inZone(p, 'P')) return 'P';
  if (inZone(p, 'E')) return 'E';
  return 'NML';
}

/** Zona de un objetivo (por su centro). */
export const objArea = (o: ObjectiveMarker): Area => areaOfPoint(o);

function edgePoints(g: Game, id: string): Pos[] {
  return squadModels(g, id).flatMap((m) => [
    { x: m.x - m.r, y: m.y },
    { x: m.x + m.r, y: m.y },
    { x: m.x, y: m.y - m.r },
    { x: m.x, y: m.y + m.r },
    m,
  ]);
}

/** ¿La unidad está ENTERA dentro de esa zona? (`side` = desde el punto de vista de quién es "tu" zona) */
export function whollyIn(g: Game, id: string, area: Area, side: Side): boolean {
  const pts = edgePoints(g, id);
  const target: Area = area === 'NML' ? 'NML' : area === 'P' ? side : other(side);
  return pts.every((p) => areaOfPoint(p) === target);
}

export function anyIn(g: Game, id: string, area: Area, side: Side): boolean {
  const target: Area = area === 'NML' ? 'NML' : area === 'P' ? side : other(side);
  return edgePoints(g, id).some((p) => areaOfPoint(p) === target);
}

// centro de la mesa (60×44, o 90×44 en Onslaught): se lee en vivo
const CENTER = { get x() { return MESA_W / 2; }, y: 22 };
const distToCenter = (g: Game, id: string) => Math.min(...squadModels(g, id).map((m) => Math.hypot(m.x - CENTER.x, m.y - CENTER.y) - m.r));

/** Objetivo (de los que siguen en la mesa) en cuyo alcance está la unidad. */
export function objInRange(g: Game, id: string): ObjectiveMarker[] {
  const ms = squadModels(g, id);
  return g.objs.filter((o) => ms.some((m) => Math.hypot(m.x - o.x, m.y - o.y) - m.r <= o.radiusInches));
}

/** Zona de un objetivo vista por `side`: 'P' = la suya, 'E' = la rival. */
export function objZoneFor(o: ObjectiveMarker, side: Side): Area {
  const a = objArea(o);
  if (a === 'NML') return 'NML';
  return a === side ? 'P' : 'E';
}

export function controlled(g: Game, side: Side, where?: Area): ObjectiveMarker[] {
  return g.objs.filter((o) => g.control[o.id] === side && (!where || objZoneFor(o, side) === where));
}

function inTerrain(g: Game, id: string): boolean {
  const ms = squadModels(g, id);
  return terrainPolys().some(({ P }) => ms.some((m) => pointIn(P, m)));
}

function pointIn(P: Pos[], q: Pos): boolean {
  let ins = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const a = P[i];
    const b = P[j];
    if (a.y > q.y !== b.y > q.y && q.x < ((b.x - a.x) * (q.y - a.y)) / (b.y - a.y) + a.x) ins = !ins;
  }
  return ins;
}

function minEnemyDist(g: Game, id: string, side: Side): number {
  const A = squadModels(g, id);
  let best = Infinity;
  for (const e of squads(g, other(side))) {
    for (const a of A) for (const b of squadModels(g, e)) best = Math.min(best, Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r);
  }
  return best;
}

function minFriendDist(g: Game, id: string, side: Side): number {
  const A = squadModels(g, id);
  let best = Infinity;
  for (const f of squads(g, side)) {
    if (f === squadOf(g, id)) continue;
    for (const a of A) for (const b of squadModels(g, f)) best = Math.min(best, Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r);
  }
  return best;
}

function quarters(g: Game, side: Side): number {
  const q = new Set<number>();
  for (const id of squads(g, side)) {
    if (distToCenter(g, id) <= 6) continue;
    const pts = edgePoints(g, id);
    const qs = new Set(pts.map((p) => (p.x < CENTER.x ? 0 : 1) + (p.y < CENTER.y ? 0 : 2)));
    if (qs.size === 1) q.add([...qs][0]);
  }
  return q.size;
}

/** BATTLELINE: tu línea de batalla son los Legionaries; del rival, sus tropas de línea. */
export function isBattleline(id: string): boolean {
  return kindOf(id) === 'legionaries' || /intercessor|boyz|gretchin|cadian|guardsm|kasrkin|gaunt|termagant|warriors|guardian_def|strike|breacher|plague_marine|poxwalker|custodian_guard/i.test(id);
}

export function isCharacterUnit(id: string): boolean {
  return keywordsOf(id).includes('CHARACTER');
}

/** Personajes vivos de un bando (unidades PERSONAJE o líderes rivales con su escuadra). */
export function charactersAlive(g: Game, side: Side): number {
  return Object.values(g.units).filter((u) => u.side === side && u.alive > 0 && (isCharacterUnit(u.id) || hasLeader(u))).length;
}

// ───────────── preparación ─────────────

export function setupMissions(g: Game, mc: MissionConfig) {
  const primary: PrimKey = mc.primary === 'random' ? pick(Object.keys(PRIMARIES) as PrimKey[]) : mc.primary;
  const twist: TwistKey | null = mc.twist === 'none' ? null : mc.twist === 'random' ? pick(Object.keys(TWISTS) as TwistKey[]) : mc.twist;
  const all = Object.keys(SECONDARIES) as SecKey[];
  g.ms = {
    primary,
    secMode: mc.secMode,
    twist,
    challengerOn: mc.challenger,
    deck: { P: shuffle(all), E: shuffle(all) },
    hand: { P: [], E: [] },
    vpPrim: { P: 0, E: 0 },
    vpSec: { P: 0, E: 0 },
    scored: [],
    actions: [],
    done: [],
    terra: {},
    guards: { P: {}, E: {} },
    supply: { alpha: null, omega: null },
    startOnObj: [],
    startControl: {},
    events: [],
    roundKills: { P: 0, E: 0 },
    hits: {},
    challenger: { P: null, E: null },
    chUse: { P: null, E: null },
    chStratUsed: { P: false, E: false },
    adaptLeft: { P: twist === 'adapt' ? (mc.secMode === 'tactical' ? 2 : 1) : 0, E: twist === 'adapt' ? (mc.secMode === 'tactical' ? 2 : 1) : 0 },
    discardedThisTurn: false,
  };
  if (mc.secMode === 'fixed') {
    g.ms.hand.P = mc.fixed.map((key) => ({ key }));
    // el rival elige las suyas según tu ejército: siempre tienes PERSONAJES
    g.ms.hand.E = [{ key: 'assassination' }, { key: 'storm' }];
  }
  if (primary === 'hidden') {
    const c = g.objs.reduce((best, o) => (Math.hypot(o.x - CENTER.x, o.y - CENTER.y) < Math.hypot(best.x - CENTER.x, best.y - CENTER.y) ? o : best));
    const corners = [
      { x: 0, y: 0 },
      { x: W, y: 0 },
      { x: 0, y: H },
      { x: W, y: H },
    ];
    const nmlCorners = corners.filter((k) => areaOfPoint({ x: k.x ? k.x - 1 : 1, y: k.y ? k.y - 1 : 1 }) === 'NML');
    const k = pick(nmlCorners.length ? nmlCorners : corners);
    const dirTo = (p: Pos) => {
      const d = Math.hypot(p.x - CENTER.x, p.y - CENTER.y);
      return { x: (p.x - CENTER.x) / d, y: (p.y - CENTER.y) / d };
    };
    const d = dirTo(k);
    c.x = CENTER.x + d.x * 6;
    c.y = CENTER.y + d.y * 6;
    g.objs.push({ id: 'obj_hidden', num: Math.max(0, ...g.objs.map((o, i) => o.num ?? i + 1)) + 1, label: L('Suministros ocultos', 'Hidden Supplies'), x: CENTER.x - d.x * 6, y: CENTER.y - d.y * 6, radiusInches: c.radiusInches, kind: 'DIAMOND' });
  }
  if (primary === 'supply') {
    const cands = g.objs.filter((o) => objArea(o) === 'NML' && Math.hypot(o.x - CENTER.x, o.y - CENTER.y) > 2);
    const s = shuffle(cands);
    g.ms.supply = { alpha: s[0]?.id ?? null, omega: s[1]?.id ?? null };
  }
}

// ───────────── puntos ─────────────

export function addVP(g: Game, side: Side, kind: 'prim' | 'sec', vp: number, text: string): number {
  const cap = kind === 'prim' ? PRIMARY_CAP : SECONDARY_CAP;
  const pool = kind === 'prim' ? g.ms.vpPrim : g.ms.vpSec;
  const got = Math.max(0, Math.min(vp, cap - pool[side]));
  if (got <= 0) return 0;
  pool[side] += got;
  g.vp[side] += got;
  const name = text.split(':')[0];
  const rule = [...Object.values(PRIMARIES), ...Object.values(SECONDARIES), ...Object.values(CHALLENGERS)].find((c) => c.name === name)?.text;
  g.ms.scored.push({ side, round: g.round, kind, vp: got, text, n: g.ms.scored.length + 1, turn: g.turn, at: scoreAt, rule, total: { ...g.vp } });
  return got;
}

/** Momento de la puntuación en curso: lo fija cada función que puntúa. */
let scoreAt: ScoreAt = 'finTurno';
export function withMissionContext<T>(run: () => T): T {
  const previous = scoreAt;
  try { return run(); }
  finally { scoreAt = previous; }
}

/** Primaria al final de la Fase de Mando (o al final del turno en la ronda 5 de quien va segundo). */
export function scorePrimaryCommand(g: Game, side: Side): string[] {
  if (g.round < 2) return [];
  scoreAt = g.phase === 'MANDO' ? 'mando' : 'mandoFinal'; // ronda 5: quien va segundo la puntúa al final de su turno
  const out: string[] = [];
  const add = (vp: number, why: string) => {
    const got = addVP(g, side, 'prim', vp, `${PRIMARIES[g.ms.primary].name}: ${why}`);
    if (got) out.push(`+${got} ${why}`);
  };
  const mine = controlled(g, side);
  const theirs = controlled(g, other(side));
  switch (g.ms.primary) {
    case 'takehold':
      add(Math.min(15, mine.length * 5), L(`${mine.length} objetivo(s) controlado(s)`, `${mine.length} objective(s) controlled`));
      break;
    case 'hidden': {
      const away = mine.filter((o) => objZoneFor(o, side) !== 'P').length;
      if (away >= 1) add(5, L('1 objetivo fuera de tu zona', '1 away objective'));
      if (away >= 2) add(5, L('2 objetivos fuera de tu zona', '2 away objectives'));
      if (mine.length > theirs.length) add(5, L('más objetivos que el rival', 'more objectives than opponent'));
      break;
    }
    case 'trust': {
      const away = mine.filter((o) => objZoneFor(o, side) !== 'P').length;
      add(away * 4, L(`${away} objetivo(s) fuera de tu zona`, `${away} away objective(s)`));
      // vigilancia: una unidad por objetivo controlado
      g.ms.guards[side] = {};
      for (const o of mine) {
        const guard = squads(g, side).find((id) => objInRange(g, id).some((x) => x.id === o.id) && !Object.keys(g.ms.guards[side]).includes(id));
        if (guard) g.ms.guards[side][guard] = o.id;
      }
      break;
    }
    case 'linchpin': {
      const home = mine.filter((o) => objZoneFor(o, side) === 'P');
      if (!home.length) add(mine.length * 3, L(`${mine.length} objetivo(s) (sin el de tu zona)`, `${mine.length} objective(s) (without home)`));
      else {
        add(3, L('el objetivo de tu zona', 'home objective'));
        add(Math.min(15, (mine.length - home.length) * 5), L(`${mine.length - home.length} objetivo(s) más`, `${mine.length - home.length} more objective(s)`));
      }
      break;
    }
    case 'purge':
      if (mine.length) add(4, L('controlas algún objetivo', 'control at least 1 objective'));
      if (mine.length > theirs.length) add(4, L('más objetivos que el rival', 'more objectives than opponent'));
      break;
    case 'scorched':
      add(Math.min(10, mine.length * 5), L(`${mine.length} objetivo(s) controlado(s)`, `${mine.length} objective(s) controlled`));
      break;
    case 'supply': {
      const n = controlled(g, side, 'NML').length;
      const per = g.round >= 5 ? 15 : g.round === 4 ? 8 : 5;
      add(n * per, L(`${n} objetivo(s) de tierra de nadie × ${per}`, `${n} No Man's Land objective(s) × ${per}`));
      break;
    }
    case 'terraform':
      add(Math.min(12, mine.length * 4), L(`${mine.length} objetivo(s) controlado(s)`, `${mine.length} objective(s) controlled`));
      break;
  }
  return out;
}

/** Partes de la primaria que se miran al final de cada turno. */
export function scorePrimaryEndTurn(g: Game, turn: Side): string[] {
  if (g.round < 2) return [];
  scoreAt = 'finTurno';
  const out: string[] = [];
  if (g.ms.primary === 'trust') {
    const side = other(turn);
    scoreAt = 'finTurnoRival';
    const n = Object.entries(g.ms.guards[side]).filter(([unit, obj]) => g.units[unit]?.alive > 0 && g.control[obj] === side && objInRange(g, unit).some((o) => o.id === obj)).length;
    const got = addVP(g, side, 'prim', n * 2, L('Burden of Trust: unidades vigilando', 'Burden of Trust: guarding units'));
    if (got) out.push(L(`${side === 'P' ? 'Tú' : 'El rival'}: +${got} por ${n} unidad(es) vigilando`, `${side === 'P' ? 'You' : 'Enemy'}: +${got} for ${n} guarding unit(s)`));
  }
  if (g.ms.primary === 'terraform') {
    for (const side of ['P', 'E'] as Side[]) {
      scoreAt = side === turn ? 'finTurno' : 'finTurnoRival';
      const n = Object.entries(g.ms.terra).filter(([obj, s]) => s === side && g.objs.some((o) => o.id === obj)).length;
      const got = addVP(g, side, 'prim', n, L('Terraform: objetivos terraformados', 'Terraform: terraformed objectives'));
      if (got) out.push(L(`${side === 'P' ? 'Tú' : 'El rival'}: +${got} por ${n} objetivo(s) terraformado(s)`, `${side === 'P' ? 'You' : 'Enemy'}: +${got} for ${n} terraformed objective(s)`));
    }
  }
  return out;
}

export function scorePrimaryEndRound(g: Game): string[] {
  if (g.round < 2 || g.ms.primary !== 'purge') return [];
  scoreAt = 'finRonda';
  const out: string[] = [];
  for (const side of ['P', 'E'] as Side[]) {
    const killed = g.ms.roundKills[other(side)];
    const lost = g.ms.roundKills[side];
    let got = 0;
    if (killed >= 1) got += addVP(g, side, 'prim', 4, L('Purge the Foe: destruiste alguna unidad', 'Purge the Foe: destroyed an enemy unit'));
    if (killed > lost) got += addVP(g, side, 'prim', 4, L('Purge the Foe: destruiste más de las que perdiste', 'Purge the Foe: destroyed more than lost'));
    if (got) out.push(`${side === 'P' ? L('Tú', 'You') : L('El rival', 'Enemy')}: +${got}`);
  }
  return out;
}

// ───────────── sucesos del turno ─────────────

export function startTurn(g: Game) {
  g.ms.events = [];
  g.ms.hits = {};
  g.ms.done = [];
  g.ms.discardedThisTurn = false;
  g.ms.startControl = { ...g.control };
  g.ms.startOnObj = Object.values(g.units)
    .filter((u) => onTable(u) && objInRange(g, u.id).length > 0)
    .map((u) => u.id);
}

export function recordHit(g: Game, attacker: string, target: string) {
  const a = squadOf(g, attacker);
  const list = (g.ms.hits[target] ??= []);
  if (!list.includes(a)) list.push(a);
}

export function recordDestroyed(g: Game, id: string, unitDestroyed: boolean, leaderKilled: boolean, by?: Side) {
  const u = g.units[id];
  const info = battle().infos[id];
  const isChar = isCharacterUnit(id);
  const kw = keywordsOf(id);
  const leaderW = u.side === 'E' ? battle().enemies[id]?.leaderProfile?.stats.woundsPerModel ?? 0 : 0;
  const baseW = enemyOrFriendStats(u).woundsPerModel;
  if (leaderKilled && !(unitDestroyed && isChar)) {
    g.ms.events.push({ id, side: u.side, unit: false, character: true, charWounds: leaderW, horde: false, big: false, totalWounds: 0, startedOnObj: g.ms.startOnObj.includes(id), bodyguardOrTroop: false, by });
  }
  if (unitDestroyed) {
    g.stats.deaths?.push({ id, side: u.side, x: u.x, y: u.y, round: g.round });
    g.ms.roundKills[u.side] += 1;
    g.ms.events.push({
      id,
      side: u.side,
      unit: true,
      character: isChar,
      charWounds: isChar ? baseW : 0,
      horde: kw.includes('INFANTRY') && info.models >= 13,
      big: isVehicle(id),
      totalWounds: (info.models - (info.leader ? 1 : 0)) * baseW + leaderW,
      startedOnObj: g.ms.startOnObj.includes(id),
      bodyguardOrTroop: !isChar,
      by,
    });
  }
}

// ───────────── robar secundarias ─────────────

type MFlow<T = void> = Generator<Step, T, Answer>;

function cardText(g: Game, c: Card): string {
  const d = SECONDARIES[c.key];
  const base = g.ms.secMode === 'fixed' && d.fixedText ? d.fixedText : d.text;
  if (c.key === 'tempting' && c.obj) return `${base} (${L('objetivo', 'objective')}: ${objLabel(g, c.obj)})`;
  if (c.key === 'marked' && c.alpha) return `${base} (${L('Alfa', 'Alpha')}: ${c.alpha.map(unitName).join(', ')}${c.gamma ? ` · Gamma: ${unitName(c.gamma)}` : ''})`;
  return base;
}

export function describeCard(g: Game, c: Card): { name: string; text: string } {
  return { name: SECONDARIES[c.key].name, text: cardText(g, c) };
}

/** Aviso de marcador para la IA: si va muy por detrás, que sepa que encerrarse en casa no puntúa. */
export function scorePressure(g: Game, side: Side): string | undefined {
  const foe: Side = side === 'P' ? 'E' : 'P';
  const gap = g.vp[foe] - g.vp[side];
  const left = 5 - g.round + 1;
  if (gap < 8) return undefined;
  const nml = g.objs.filter((o) => areaOfPoint(o) === 'NML');
  const mineNml = nml.filter((o) => g.control[o.id] === side).length;
  return L(
    `Vas PERDIENDO por ${gap} PV y quedan ${left} ronda${left === 1 ? '' : 's'} (contando esta). Defender tu zona no da puntos: la primaria solo puntúa objetivos de tierra de nadie (controlas ${mineNml} de ${nml.length}) y tus secundarias piden salir (acciones fuera de tu zona, quitarle objetivos). Necesitas arriesgar: disputa tierra de nadie, quítale objetivos y haz tus acciones de misión aunque cueste bajas.`,
    `You are LOSING by ${gap} VP with ${left} round${left === 1 ? '' : 's'} remaining (including this one). Camping your home zone gives no points: primary mainly scores No Man's Land objectives (you hold ${mineNml} of ${nml.length}) and your secondaries require pushing out (away actions, flipping objectives). Take risks: contest No Man's Land, steal objectives, and complete mission actions even if it costs models.`,
  );
}

/** Datos concretos de la primaria que el texto general no dice (para los prompts de la IA). */
export function primaryDetail(g: Game, side: Side): string | undefined {
  if (g.ms.primary !== 'supply') return undefined;
  const { alpha, omega } = g.ms.supply;
  const gone = (id: string | null | undefined) => !id || !g.objs.some((o) => o.id === id);
  const bits: string[] = [];
  bits.push(gone(alpha) ? L('Alfa ya ha desaparecido', 'Alpha has disappeared') : L(`Alfa = ${objLabel(g, alpha!, side)}, desaparece al empezar la ronda 4`, `Alpha = ${objLabel(g, alpha!, side)}, disappears at start of Round 4`));
  bits.push(gone(omega) ? L('Omega ya ha desaparecido', 'Omega has disappeared') : L(`Omega = ${objLabel(g, omega!, side)}, desaparece al empezar la ronda 5`, `Omega = ${objLabel(g, omega!, side)}, disappears at start of Round 5`));
  const nml = g.objs.filter((o) => areaOfPoint(o) === 'NML').length;
  return L(
    `${bits.join('; ')}. Ahora mismo quedan ${nml} objetivo${nml === 1 ? '' : 's'} de tierra de nadie en la mesa: solo esos puntúan la primaria.`,
    `${bits.join('; ')}. Currently ${nml} No Man's Land objective${nml === 1 ? '' : 's'} remain on the table: only those score primary.`,
  );
}

/** «objetivo 3 (tu zona)». `side` = desde qué bando se habla: el Imperio (E) ve su zona como «tu zona»;
 *  `null` = narrador neutral («zona del Caos» / «zona del Imperio»). */
export function objLabel(g: Game, id: string, side: Side | null = 'P'): string {
  const o = g.objs.find((x) => x.id === id);
  if (!o) return L('objetivo retirado', 'removed objective');
  const a = areaOfPoint(o);
  const i = o.num ?? g.objs.indexOf(o) + 1;
  if (a === 'NML') return L(`objetivo ${i} (tierra de nadie)`, `objective ${i} (No Man's Land)`);
  if (side === null) return L(`objetivo ${i} (${a === 'P' ? 'zona del Caos' : 'zona del Imperio'})`, `objective ${i} (${a === 'P' ? 'Chaos zone' : 'Imperial zone'})`);
  return L(`objetivo ${i} (${a === side ? 'tu zona' : 'zona rival'})`, `objective ${i} (${a === side ? 'your zone' : 'enemy zone'})`);
}

/** Cartas que no sirven al robarlas en esta situación. */
function unusable(g: Game, side: Side, k: SecKey): 'discard' | 'reshuffle' | null {
  const opp = other(side);
  const r1 = g.round === 1;
  switch (k) {
    case 'recover':
      return squads(g, side).length < 3 ? 'discard' : null;
    case 'cull':
      return squads(g, opp).some((id) => keywordsOf(id).includes('INFANTRY') && battle().infos[id].models >= 13) ? null : 'discard';
    case 'bringdown':
      return squads(g, opp).some((id) => isVehicle(id)) ? null : 'discard';
    case 'marked':
      return squads(g, opp).length ? null : 'discard';
    case 'behind':
    case 'might':
    case 'stronghold':
    case 'storm':
      return r1 ? 'reshuffle' : null;
  }
  return null;
}

function drawOne(g: Game, side: Side): SecKey | null {
  const deck = g.ms.deck[side];
  for (let guard = 0; guard < 40 && deck.length; guard++) {
    const k = deck.shift()!;
    const why = unusable(g, side, k);
    if (!why) return k;
    if (why === 'reshuffle') deck.splice(Math.floor(Math.random() * (deck.length + 1)), 0, k);
  }
  return null;
}

/** ¿Decide DeepSeek por este bando las cosas pequeñas (cartas, combate, reparto de fuego)? Solo en partidas nuevas. */
export const aiDrives = (g: Game, s: Side) => !!g.cfg.aiFull && (s === 'P' ? !!g.cfg.film : !!g.cfg.film || g.cfg.brain === 'deepseek');

/** Pregunta a DeepSeek (queda en el registro). Devuelve su elección por cada clave, validada; null si no contesta. */
export function* askAi(g: Game, side: Side, title: string, units: { id: string; name: string; options: { id: string; label: string }[] }[], note: string): MFlow<Record<string, string> | null> {
  const who = side === 'P' ? 'Circe' : g.cfg.film ? L('El Cogitador', 'The Cogitator') : L('El rival', 'Opponent');
  const a = yield { title: `${who} · ${title}`, aiAsk: { phase: 'MANDO', side: side === 'P' ? 'P' : undefined, units, note }, say: `${who} ${L('decide', 'decides')}: ${title}.`, mood: 'pensando' };
  try {
    const o = (JSON.parse(typeof a === 'string' ? a : '') as { o?: Record<string, string> }).o ?? {};
    const out: Record<string, string> = {};
    for (const u of units) if (u.options.some((x) => x.id === o[u.id])) out[u.id] = o[u.id];
    return Object.keys(out).length ? out : null;
  } catch {
    return null;
  }
}

/** Elige N unidades distintas con DeepSeek (huecos __n1, __n2…); lo que falte lo completa `fill`. */
function* askAiUnits(g: Game, side: Side, title: string, pool: string[], n: number, note: string, fill: (left: string[]) => string[]): MFlow<string[]> {
  const opts = pool.map((id) => ({ id, label: `${unitName(id)} (${g.units[id].alive} ${L('miniatura(s)', 'model(s)')}${objectiveOf(g, id) ? L(', en un objetivo', ', on an objective') : ''})` }));
  const slots = Array.from({ length: Math.min(n, pool.length) }, (_, i) => ({ id: `__n${i + 1}`, name: `${title}: ${L('elección', 'pick')} ${i + 1} ${L('de', 'of')} ${Math.min(n, pool.length)} (${L('distinta de las demás', 'distinct from others')})`, options: opts }));
  const o = yield* askAi(g, side, title, slots, note);
  const chosen = [...new Set(Object.values(o ?? {}))].slice(0, n);
  const left = pool.filter((x) => !chosen.includes(x));
  return [...chosen, ...fill(left).slice(0, Math.max(0, Math.min(n, pool.length) - chosen.length))];
}

/** Elecciones al robar ciertas cartas: cada una la hace quien dicen las reglas (y si es una IA, DeepSeek). */
function* prepareCard(g: Game, side: Side, c: Card): MFlow {
  const opp = other(side);
  if (c.key === 'tempting') {
    const nml = g.objs.filter((o) => objArea(o) === 'NML');
    const objOpts = () => nml.map((o) => ({ id: o.id, label: L(`${objLabel(g, o.id, opp)} · a ${Math.round(nearestDist(g, side, o))}" de sus unidades y a ${Math.round(nearestDist(g, opp, o))}" de las tuyas`, `${objLabel(g, o.id, opp)} · ${Math.round(nearestDist(g, side, o))}" from their units and ${Math.round(nearestDist(g, opp, o))}" from yours`) }));
    const note = L(
      'Tu rival ha robado A TEMPTING TARGET (si controla el objetivo que TÚ elijas al final de cualquier turno, gana 5 PV). Elige el objetivo de tierra de nadie que más le cueste coger: lejos de sus unidades, cerca de las tuyas o bien defendido por ti.',
      'Your opponent drew A TEMPTING TARGET (if they control the objective YOU pick at the end of any turn, they score 5 VP). Choose the No Man’s Land objective hardest for them to take.',
    );
    if (side === 'P') {
      if (nml.length && aiDrives(g, 'E')) c.obj = (yield* askAi(g, 'E', L('A Tempting Target del rival', "Enemy's A Tempting Target"), [{ id: '__obj', name: L('Objetivo tentador que le das al rival', 'Tempting objective you give opponent'), options: objOpts() }], note))?.__obj;
      if (!c.obj) {
        // el rival te da el que más le conviene: el más lejano a ti
        const far = nml.sort((a, b) => nearestDist(g, 'P', b) - nearestDist(g, 'P', a))[0];
        c.obj = far?.id;
      }
    } else if (nml.length) {
      if (aiDrives(g, 'P')) c.obj = (yield* askAi(g, 'P', L('A Tempting Target del rival', "Enemy's A Tempting Target"), [{ id: '__obj', name: L('Objetivo tentador que le das al rival', 'Tempting objective you give opponent'), options: objOpts() }], note))?.__obj;
      if (!c.obj) {
        const a = yield {
          title: 'A Tempting Target',
          say: L('El rival ha robado A TEMPTING TARGET: TÚ eliges qué objetivo de tierra de nadie será su tentación. Elige el que más le cueste coger (lejos de él o bien defendido por ti).', 'The enemy drew A TEMPTING TARGET: YOU choose which No Man’s Land objective will be their target. Pick the hardest one for them to hold.'),
          choice: nml.map((o) => ({ id: o.id, label: objLabel(g, o.id), tone: 'gold' as const })),
          guide: nml[0].id,
          mood: 'pensando',
        };
        c.obj = typeof a === 'string' && nml.some((o) => o.id === a) ? a : nml[0].id;
      }
    }
  }
  if (c.key === 'marked') {
    const theirs = squads(g, opp);
    const alphaNote = L(
      'Tu rival ha robado MARKED FOR DEATH. TÚ eliges 3 de TUS unidades como ALFA: si el rival destruye una, gana 5 PV. Elige las que estén más a salvo (lejos de sus armas, en reserva de fuerzas, difíciles de matar).',
      'Your opponent drew MARKED FOR DEATH. YOU choose 3 of YOUR units as ALPHA: if they destroy one, they score 5 VP. Pick your safest, hardest-to-kill units.',
    );
    const gammaNote = (alpha: string[]) => L(
      `Has robado MARKED FOR DEATH. El rival ha marcado como ALFA (5 PV si cae una): ${alpha.map(unitName).join(', ')}. Ahora TÚ eliges una unidad rival más como GAMMA: si no cae ninguna Alfa, destruir la Gamma te da 2 PV. Elige la que tengas más a mano para matar.`,
      `You drew MARKED FOR DEATH. Opponent marked as ALPHA (5 VP if one falls): ${alpha.map(unitName).join(', ')}. Now YOU choose one extra enemy unit as GAMMA: if no Alpha falls, destroying Gamma gives 2 VP. Pick the easiest target to kill.`,
    );
    if (side === 'P') {
      // el rival (Cogitador) elige sus 3 Alfa; Circe / tú, la Gamma
      const safest = (left: string[]) => left.sort((a, b) => nearestUnitDist(g, b, 'P') - nearestUnitDist(g, a, 'P'));
      c.alpha = aiDrives(g, 'E') ? yield* askAiUnits(g, 'E', L('Marked for Death: tus 3 unidades Alfa', 'Marked for Death: your 3 Alpha units'), theirs, 3, alphaNote, safest) : safest([...theirs]).slice(0, 3);
      const rest = theirs.filter((x) => !c.alpha!.includes(x)).sort((a, b) => nearestUnitDist(g, a, 'P') - nearestUnitDist(g, b, 'P'));
      c.gamma = rest[0] ?? null;
      if (rest.length > 1 && aiDrives(g, 'P')) {
        const o = yield* askAi(g, 'P', L('Marked for Death: la Gamma', 'Marked for Death: Gamma'), [{ id: '__gamma', name: L('Unidad Gamma del rival', 'Enemy Gamma unit'), options: rest.map((id) => ({ id, label: `${unitName(id)} (${g.units[id].alive} ${L('miniatura(s)', 'model(s)')})` })) }], gammaNote(c.alpha));
        if (o?.__gamma) c.gamma = o.__gamma;
      } else if (g.cfg.missionMarks && rest.length > 1) {
        // la Gamma la elige quien roba la carta (partidas antiguas: la elegía la máquina por ti)
        const a = yield {
          title: L('Marked for Death · Gamma', 'Marked for Death · Gamma'),
          say: L(
            `El rival ha marcado como ALFA: ${c.alpha.map(unitName).join(', ')} (5 PV si cae una). Ahora TÚ eliges su unidad GAMMA: si no cae ninguna Alfa, matar la Gamma te da 2 PV. Elige la que tengas más a mano.`,
            `Enemy marked as ALPHA: ${c.alpha.map(unitName).join(', ')} (5 VP if one falls). Now YOU pick their GAMMA unit: if no Alpha falls, killing Gamma scores 2 VP.`,
          ),
          choice: rest.map((id) => ({ id, label: unitName(id), tone: 'gold' as const })),
          focus: [...c.alpha, ...rest],
          mood: 'pensando',
        };
        c.gamma = typeof a === 'string' && rest.includes(a) ? a : rest[0];
      }
    } else {
      // tú / Circe eliges tus 3 Alfa; el Cogitador, la Gamma
      let chosen: string[] = [];
      if (aiDrives(g, 'P')) chosen = yield* askAiUnits(g, 'P', L('Marked for Death: tus 3 unidades Alfa', 'Marked for Death: your 3 Alpha units'), theirs, 3, alphaNote, (left) => left.sort((a, b) => nearestUnitDist(g, b, 'E') - nearestUnitDist(g, a, 'E')));
      else
        while (chosen.length < Math.min(3, theirs.length)) {
          const left = theirs.filter((x) => !chosen.includes(x));
          if (left.length + chosen.length <= 3) {
            chosen.push(...left);
            break;
          }
          const a = yield {
            title: 'Marked for Death',
            say: L(
              `El rival ha robado MARKED FOR DEATH: elige ${3 - chosen.length} de tus unidades como objetivos Alfa (si mata una, gana 5 PV). Elige las que estén más a salvo.`,
              `Enemy drew MARKED FOR DEATH: choose ${3 - chosen.length} of your units as Alpha targets (5 VP if destroyed). Pick your safest units.`,
            ),
            choice: left.map((id) => ({ id, label: unitName(id), tone: 'gold' as const })),
            focus: left,
            mood: 'pensando',
          };
          chosen.push(typeof a === 'string' && left.includes(a) ? a : left[0]);
        }
      c.alpha = chosen;
      const rest = theirs.filter((x) => !chosen.includes(x));
      c.gamma = rest.sort((a, b) => nearestUnitDist(g, a, 'E') - nearestUnitDist(g, b, 'E'))[0] ?? null;
      if (rest.length > 1 && aiDrives(g, 'E')) {
        const o = yield* askAi(g, 'E', L('Marked for Death: la Gamma', 'Marked for Death: Gamma'), [{ id: '__gamma', name: L('Unidad Gamma del rival', 'Enemy Gamma unit'), options: rest.map((id) => ({ id, label: `${unitName(id)} (${g.units[id].alive} ${L('miniatura(s)', 'model(s)')})` })) }], gammaNote(chosen));
        if (o?.__gamma) c.gamma = o.__gamma;
      }
    }
  }
}

function nearestDist(g: Game, side: Side, o: Pos): number {
  return Math.min(99, ...squads(g, side).map((id) => Math.min(...squadModels(g, id).map((m) => Math.hypot(m.x - o.x, m.y - o.y)))));
}

function nearestUnitDist(g: Game, id: string, from: Side): number {
  const A = squadModels(g, id);
  return Math.min(99, ...squads(g, from).flatMap((f) => squadModels(g, f).flatMap((b) => A.map((a) => Math.hypot(a.x - b.x, a.y - b.y)))));
}

/** Al empezar tu turno (modo táctico): robas hasta tener 2 cartas (partidas antiguas: 2 nuevas que se suman). */
export function* drawSecondaries(g: Game, side: Side): MFlow<Card[]> {
  if (g.ms.secMode !== 'tactical') return [];
  const drawn: Card[] = [];
  const want = g.cfg.secFill ? Math.max(0, 2 - g.ms.hand[side].length) : 2;
  while (drawn.length < want) {
    let k = drawOne(g, side);
    if (!k) break;
    if (g.ms.adaptLeft[side] > 0) {
      const alt = drawOne(g, side);
      if (alt) {
        let keep = k;
        if (side === 'P') {
          const adaptAi = aiDrives(g, 'P')
            ? (yield* askAi(
                g,
                'P',
                'Adapt or Die',
                [{ id: '__carta', name: L('Secundaria con la que te quedas (la otra vuelve al mazo)', 'Secondary card to keep (other returns to deck)'), options: [k, alt].map((x) => ({ id: x, label: `${SECONDARIES[x].name}: ${SECONDARIES[x].text}` })) }],
                L('ADAPT OR DIE: has robado dos secundarias; quédate con la que mejor puedas cumplir con tu ejército y la mesa de ahora.', 'ADAPT OR DIE: you drew two secondaries; keep the one easiest to score with your army and current board.'),
              ))?.__carta
            : undefined;
          const a = adaptAi !== undefined ? adaptAi : yield {
            title: 'Adapt or Die',
            say: L(
              `ADAPT OR DIE (te quedan ${g.ms.adaptLeft.P} usos): has robado ${SECONDARIES[k].name}. ¿Robas otra y eliges? Ya la he robado: ${SECONDARIES[alt].name}. Quédate con una.`,
              `ADAPT OR DIE (${g.ms.adaptLeft.P} uses left): you drew ${SECONDARIES[k].name}. Draw a second and choose? Already drawn: ${SECONDARIES[alt].name}. Keep one.`,
            ),
            choice: [
              { id: k, label: SECONDARIES[k].name, hint: SECONDARIES[k].text },
              { id: alt, label: SECONDARIES[alt].name, hint: SECONDARIES[alt].text },
              { id: 'skip', label: L('Quedarme la primera sin gastar el uso', 'Keep the first without spending Adapt or Die'), tone: 'gray' },
            ],
            mood: 'pensando',
          };
          if (a === alt) keep = alt;
          if (a !== 'skip') g.ms.adaptLeft.P--;
          const back = keep === k ? alt : k;
          g.ms.deck.P.splice(Math.floor(Math.random() * (g.ms.deck.P.length + 1)), 0, back);
        } else {
          g.ms.adaptLeft.E--;
          keep = aiPrefers(g, k, alt);
          if (aiDrives(g, 'E')) {
            const pick = (yield* askAi(
              g,
              'E',
              'Adapt or Die',
              [{ id: '__carta', name: L('Secundaria con la que te quedas (la otra vuelve al mazo)', 'Secondary card to keep (other returns to deck)'), options: [k, alt].map((x) => ({ id: x, label: `${SECONDARIES[x].name}: ${SECONDARIES[x].text}` })) }],
              L('ADAPT OR DIE: has robado dos secundarias; quédate con la que mejor puedas cumplir con tu ejército y la mesa de ahora.', 'ADAPT OR DIE: you drew two secondaries; keep the one easiest to score with your army and current board.'),
            ))?.__carta;
            if (pick === k || pick === alt) keep = pick;
          }
          g.ms.deck.E.splice(Math.floor(Math.random() * (g.ms.deck.E.length + 1)), 0, keep === k ? alt : k);
        }
        k = keep;
      }
    }
    const c: Card = { key: k };
    yield* prepareCard(g, side, c);
    g.ms.hand[side].push(c);
    drawn.push(c);
  }
  return drawn;
}

/** La IA prefiere cartas sin acciones (no sabe hacerlas). */
function aiPrefers(_g: Game, a: SecKey, b: SecKey): SecKey {
  const bad = (k: SecKey) => (SECONDARIES[k].action ? 1 : 0);
  return bad(a) <= bad(b) ? a : b;
}

// ───────────── IA: jugar sus propias secundarias ─────────────

const hasAction = (g: Game, side: Side, key: string) =>
  g.ms.actions.some((a) => a.side === side && a.key === key) || g.ms.done.some((d) => d.side === side && d.key === key);

/** Cuánto le interesa a la IA tener esta unidad AQUÍ por sus secundarias (la unidad ya está colocada en el punto). */
export function aiSecondaryBonus(g: Game, id: string, side: Side): number {
  const hand = g.ms.hand[side];
  if (!hand.length) return 0;
  let s = 0;
  const onObj = objInRange(g, id);
  const dC = distToCenter(g, id);
  const others = squads(g, side).filter((x) => x !== id);
  for (const c of hand) {
    switch (c.key) {
      case 'tempting': {
        const o = g.objs.find((x) => x.id === c.obj);
        if (!o) break;
        if (onObj.some((x) => x.id === o.id)) s += 10;
        else s -= Math.min(...squadModels(g, id).map((m) => Math.hypot(m.x - o.x, m.y - o.y))) * 0.12;
        break;
      }
      case 'behind':
        if (whollyIn(g, id, 'E', side)) s += 7;
        else if (anyIn(g, id, 'E', side)) s += 2;
        break;
      case 'denial':
        s += dC <= 3 ? 6 : -dC * 0.1;
        break;
      case 'locus':
        if (!hasAction(g, side, 'locus')) s += anyIn(g, id, 'E', side) ? 4 : dC <= 6 ? 2.5 : 0;
        break;
      case 'might':
        if (whollyIn(g, id, 'NML', side)) s += 3;
        break;
      case 'fronts': {
        if (dC <= 6) break;
        const pts = squadModels(g, id);
        const q = new Set(pts.map((m) => (m.x < CENTER.x ? 0 : 1) + (m.y < CENTER.y ? 0 : 2)));
        if (q.size !== 1) break;
        const mine = [...q][0];
        const taken = others.some((o) => distToCenter(g, o) > 6 && squadModels(g, o).every((m) => (m.x < CENTER.x ? 0 : 1) + (m.y < CENTER.y ? 0 : 2) === mine));
        if (!taken) s += 3;
        break;
      }
      case 'nml':
        if (onObj.some((o) => objZoneFor(o, side) === 'NML')) s += 5;
        break;
      case 'lines':
        if (onObj.some((o) => objZoneFor(o, side) === 'NML')) s += 3;
        if (onObj.some((o) => objZoneFor(o, side) === 'P')) s += 2;
        break;
      case 'stronghold':
        if (onObj.some((o) => objZoneFor(o, side) === 'P')) s += 3;
        break;
      case 'storm':
        if (onObj.some((o) => g.control[o.id] === other(side))) s += 5;
        break;
      case 'cleanse':
        if (onObj.some((o) => objZoneFor(o, side) !== 'P')) s += 4;
        break;
      case 'sabotage':
        if (!hasAction(g, side, 'sabotage') && inTerrain(g, id) && !anyIn(g, id, 'P', side)) s += anyIn(g, id, 'E', side) ? 6 : 4;
        break;
      case 'recover': {
        const used = g.ms.actions.filter((a) => a.key === 'recover' && a.side === side).map((a) => a.area);
        if ((['P', 'NML', 'E'] as Area[]).some((a) => !used.includes(a) && whollyIn(g, id, a, side))) s += 1.5;
        break;
      }
    }
  }
  return s;
}

/** PV que le daría a la IA destruir esta unidad (por sus secundarias de matar). */
export function aiKillBonus(g: Game, side: Side, target: string): number {
  let s = 0;
  for (const c of g.ms.hand[side]) {
    switch (c.key) {
      case 'assassination':
        if (isCharacterUnit(target) || hasLeader(g.units[target])) s += 5;
        break;
      case 'cull':
        if (keywordsOf(target).includes('INFANTRY') && battle().infos[target].models >= 13) s += 5;
        break;
      case 'bringdown':
        if (isVehicle(target)) s += 4;
        break;
      case 'marked':
        if (c.alpha?.includes(target)) s += 5;
        else if (c.gamma === target) s += 2;
        break;
      case 'prisoners':
        s += 2;
        break;
      case 'overwhelming':
        if (g.ms.startOnObj.includes(target)) s += 3;
        break;
    }
  }
  return s;
}

/** PV que espera sacar la IA si empieza esta acción. */
export function aiActionValue(g: Game, id: string, side: Side, off: ActionOffer): number {
  switch (off.key) {
    case 'burn': {
      const o = g.objs.find((x) => x.id === off.obj);
      return o && objZoneFor(o, side) === 'E' ? 8 : 4;
    }
    case 'terraform':
      return 3;
    case 'cleanse':
      return 4;
    case 'sabotage':
      return anyIn(g, id, 'E', side) ? 6 : 3;
    case 'locus':
      return anyIn(g, id, 'E', side) ? 4 : distToCenter(g, id) <= 6 ? 2 : 0;
    case 'recover':
      return 2.5;
    case 'comms':
    case 'extraction':
      return 3;
    case 'selfpres':
      return minEnemyDist(g, id, side) > 18 ? 3 : 0;
  }
  return 0;
}

/** Qué secundaria ve más difícil la IA (para descartarla por 1 PM), o -1 si todas le sirven. */
export function aiDiscardIndex(g: Game, side: Side): number {
  const hand = g.ms.hand[side];
  const opp = other(side);
  const mine = squads(g, side);
  const reach = (p: Pos) => Math.min(99, ...mine.map((id) => Math.min(...squadModels(g, id).map((m) => Math.hypot(m.x - p.x, m.y - p.y)))));
  const outlook = (c: Card): number => {
    switch (c.key) {
      case 'tempting': {
        const o = g.objs.find((x) => x.id === c.obj);
        return !o ? 0 : reach(o) <= 10 ? 0.6 : reach(o) <= 18 ? 0.35 : 0.1;
      }
      case 'behind':
        return mine.some((id) => anyIn(g, id, 'E', side)) ? 0.7 : mine.some((id) => squadModels(g, id).some((m) => areaOfPoint({ x: m.x + (side === 'E' ? -10 : 10), y: m.y }) === opp)) ? 0.4 : 0.15;
      case 'assassination':
        return charactersAlive(g, opp) === 0 ? 1 : 0.35;
      case 'marked':
        return 0.4;
      case 'stronghold':
        return controlled(g, side, 'P').length ? 0.8 : 0.3;
      case 'denial':
      case 'locus':
        return reach(CENTER) <= 10 ? 0.5 : 0.2;
      case 'sabotage':
      case 'cleanse':
      case 'recover':
        return 0.45;
      default:
        return 0.5;
    }
  };
  let worst = -1;
  let low = 0.25; // solo descarta lo que ve casi imposible
  hand.forEach((c, i) => {
    const v = outlook(c);
    if (v < low) {
      low = v;
      worst = i;
    }
  });
  return worst;
}

// ───────────── evaluación de secundarias ─────────────

type When = 'yourEnd' | 'eitherEnd' | 'oppEnd' | 'active';
const WHEN: Record<SecKey, When> = {
  tempting: 'eitherEnd',
  recover: 'yourEnd',
  assassination: 'eitherEnd',
  cull: 'eitherEnd',
  behind: 'yourEnd',
  denial: 'yourEnd',
  bringdown: 'eitherEnd',
  cleanse: 'yourEnd',
  might: 'eitherEnd',
  stronghold: 'oppEnd',
  fronts: 'yourEnd',
  locus: 'yourEnd',
  lines: 'yourEnd',
  marked: 'eitherEnd',
  prisoners: 'active',
  overwhelming: 'active',
  sabotage: 'oppEnd',
  nml: 'yourEnd',
  storm: 'yourEnd',
};

function evalCard(g: Game, side: Side, c: Card, turn: Side): { vp: number; why: string } {
  const fixed = g.ms.secMode === 'fixed';
  const opp = other(side);
  const ev = g.ms.events.filter((e) => e.side === opp);
  const mine = squads(g, side);
  const theirs = squads(g, opp);
  const done = g.ms.done.filter((d) => d.side === side);
  const r = (vp: number, why: string) => ({ vp, why });
  switch (c.key) {
    case 'tempting':
      return c.obj && g.control[c.obj] === side ? r(5, L('controlas el objetivo tentador', 'control the tempting objective')) : r(0, '');
    case 'recover': {
      const n = done.filter((d) => d.key === 'recover' && g.units[d.unit]?.alive > 0).length;
      return n >= 3 ? r(5, L('3 unidades recuperaron suministros', '3 units recovered assets')) : n === 2 ? r(3, L('2 unidades recuperaron suministros', '2 units recovered assets')) : r(0, '');
    }
    case 'assassination': {
      const chars = ev.filter((e) => e.character);
      if (fixed) return r(chars.reduce((s, e) => s + (e.charWounds >= 4 ? 4 : 3), 0), L(`${chars.length} personaje(s) eliminado(s)`, `${chars.length} character(s) slain`));
      if (chars.length) return r(5, L('un personaje enemigo cayó este turno', 'enemy character slain this turn'));
      if (charactersAlive(g, opp) === 0) return r(5, L('ya no le quedan personajes', 'no enemy characters left'));
      return r(0, '');
    }
    case 'cull': {
      const n = ev.filter((e) => e.unit && e.horde).length;
      return fixed ? r(n * 5, L(`${n} horda(s) destruida(s)`, `${n} horde(s) culled`)) : n ? r(5, L('una horda destruida', 'horde unit destroyed')) : r(0, '');
    }
    case 'behind': {
      const n = mine.filter((id) => whollyIn(g, id, 'E', side)).length;
      return n >= 2 ? r(4, L(`${n} unidades en la zona rival`, `${n} units in enemy zone`)) : n === 1 ? r(3, L('1 unidad en la zona rival', '1 unit in enemy zone')) : r(0, '');
    }
    case 'denial': {
      const near = mine.some((id) => distToCenter(g, id) <= 3);
      if (!near) return r(0, '');
      const e = Math.min(99, ...theirs.map((id) => distToCenter(g, id)));
      return e > 6 ? r(5, L('centro tuyo y sin enemigos a 6"', 'center clear within 6"')) : e > 3 ? r(2, L('centro tuyo y sin enemigos a 3"', 'center clear within 3"')) : r(0, '');
    }
    case 'bringdown': {
      const big = ev.filter((e) => e.unit && e.big);
      if (!fixed) return big.length ? r(4, L('un vehículo o monstruo destruido', 'vehicle or monster destroyed')) : r(0, '');
      return r(big.reduce((s, e) => s + 2 + (e.totalWounds >= 15 ? 2 : 0) + (e.totalWounds >= 20 ? 2 : 0), 0), L(`${big.length} vehículo(s)/monstruo(s)`, `${big.length} vehicle(s)/monster(s)`));
    }
    case 'cleanse': {
      const n = done.filter((d) => d.key === 'cleanse').length;
      return n >= 2 ? r(fixed ? 4 : 5, L(`${n} objetivos purificados`, `${n} objectives cleansed`)) : n === 1 ? r(4, L('1 objetivo purificado', '1 objective cleansed')) : r(0, '');
    }
    case 'might': {
      const a = mine.filter((id) => whollyIn(g, id, 'NML', side)).length;
      const b = theirs.filter((id) => whollyIn(g, id, 'NML', opp)).length;
      return a > b ? r(4, L(`${a} contra ${b} unidades en tierra de nadie`, `${a} vs ${b} units in No Man's Land`)) : r(0, '');
    }
    case 'stronghold':
      return g.round >= 2 && controlled(g, side, 'P').length ? r(3, L('tu fortaleza resiste', 'stronghold defended')) : r(0, '');
    case 'fronts': {
      const n = quarters(g, side);
      return n >= 4 ? r(4, L('presencia en los 4 cuartos', 'all 4 table quarters')) : n === 3 ? r(2, L('presencia en 3 cuartos', '3 table quarters')) : n === 2 ? r(1, L('presencia en 2 cuartos', '2 table quarters')) : r(0, '');
    }
    case 'locus': {
      const d = done.find((x) => x.key === 'locus');
      if (!d || !g.units[d.unit] || g.units[d.unit].alive <= 0) return r(0, '');
      if (anyIn(g, d.unit, 'E', side)) return r(4, L('locus en la zona rival', 'locus in enemy zone'));
      if (distToCenter(g, d.unit) <= 6) return r(2, L('locus en el centro', 'locus at center'));
      return r(0, '');
    }
    case 'lines': {
      const home = controlled(g, side, 'P').length;
      const nml = controlled(g, side, 'NML').length;
      return home && nml ? r(4, L('tu zona y tierra de nadie', 'home and No Man’s Land')) : nml ? r(2, L('un objetivo de tierra de nadie', 'No Man’s Land objective')) : r(0, '');
    }
    case 'marked': {
      const dead = ev.filter((e) => e.unit).map((e) => e.id);
      if (c.alpha?.some((a) => dead.includes(a))) return r(5, L('cayó un objetivo Alfa', 'Alpha target destroyed'));
      if (c.gamma && dead.includes(c.gamma)) return r(2, L('cayó el objetivo Gamma', 'Gamma target destroyed'));
      return r(0, '');
    }
    case 'prisoners': {
      const n = ev.filter((e) => e.unit && (!fixed || e.bodyguardOrTroop)).length;
      return r(Math.min(5, n * 2), L(`${n} unidad(es) destruida(s)`, `${n} unit(s) destroyed`));
    }
    case 'overwhelming': {
      const n = ev.filter((e) => e.unit && e.startedOnObj).length;
      return r(Math.min(5, n * 3), L(`${n} unidad(es) arrancada(s) de un objetivo`, `${n} unit(s) cleared from objective`));
    }
    case 'sabotage': {
      const d = done.find((x) => x.key === 'sabotage');
      if (!d || !(g.units[d.unit]?.alive > 0)) return r(0, '');
      return anyIn(g, d.unit, 'E', side) ? r(6, L('sabotaje en la zona rival', 'sabotage in enemy zone')) : r(3, L('sabotaje completado', 'sabotage completed'));
    }
    case 'nml': {
      const n = controlled(g, side, 'NML').length;
      return n >= 2 ? r(5, L(`${n} objetivos de tierra de nadie`, `${n} No Man’s Land objectives`)) : n === 1 ? r(2, L('1 objetivo de tierra de nadie', '1 No Man’s Land objective')) : r(0, '');
    }
    case 'storm': {
      const stolen = g.objs.some((o) => g.ms.startControl[o.id] === opp && g.control[o.id] === side);
      if (stolen) return r(4, L('le has arrebatado un objetivo', 'captured enemy objective'));
      const oppHad = g.objs.some((o) => g.ms.startControl[o.id] === opp);
      const fresh = g.objs.some((o) => g.ms.startControl[o.id] !== side && g.control[o.id] === side);
      return g.round >= 2 && !oppHad && fresh ? r(4, L('objetivo nuevo sin rival que defender', 'new objective captured')) : r(0, '');
    }
  }
  void turn;
  return r(0, '');
}

/** Puntúa las secundarias de ambos bandos al final del turno de `turn`. */
export function scoreSecondaries(g: Game, turn: Side): { side: Side; name: string; vp: number; why: string }[] {
  const out: { side: Side; name: string; vp: number; why: string }[] = [];
  for (const side of ['P', 'E'] as Side[]) {
    const keep: Card[] = [];
    for (const c of g.ms.hand[side]) {
      const w = WHEN[c.key];
      const applies = w === 'eitherEnd' || w === 'active' || (w === 'yourEnd' && side === turn) || (w === 'oppEnd' && side !== turn);
      if (!applies) {
        keep.push(c);
        continue;
      }
      const { vp, why } = evalCard(g, side, c, turn);
      scoreAt = side === turn ? 'finTurno' : 'finTurnoRival';
      const got = vp ? addVP(g, side, 'sec', vp, `${SECONDARIES[c.key].name}: ${why}`) : 0;
      if (got) out.push({ side, name: SECONDARIES[c.key].name, vp: got, why });
      // las tácticas se descartan al cumplirse; las fijas se quedan toda la partida
      if (!(vp && g.ms.secMode === 'tactical')) keep.push(c);
    }
    g.ms.hand[side] = keep;
  }
  return out;
}

// ───────────── acciones ─────────────

export interface ActionOffer {
  key: string;
  label: string;
  hint: string;
  obj?: string;
  area?: Area;
}

/** Acciones que puede empezar esta unidad ahora (Fase de Disparo). */
export function actionOffers(g: Game, id: string, side: Side): ActionOffer[] {
  const u = g.units[id];
  const out: ActionOffer[] = [];
  const busy = g.ms.actions.some((a) => a.unit === id) || g.ms.done.some((d) => d.unit === id);
  const pride = g.ms.twist === 'pride' && isBattleline(id);
  if (busy || u.shot || u.fellBack || (u.advanced && !pride)) return out;
  const awayObjs = objInRange(g, id).filter((o) => objZoneFor(o, side) !== 'P');
  const prim = PRIMARIES[g.ms.primary].action;
  if (prim && (prim.key !== 'burn' || g.round >= 2)) {
    for (const o of awayObjs) {
      if (g.ms.actions.some((a) => a.obj === o.id && a.side === side)) continue;
      if (prim.key === 'terraform' && g.ms.terra[o.id] === side) continue;
      out.push({ key: prim.key, label: `${prim.label} (${objLabel(g, o.id, side)})`, hint: prim.hint, obj: o.id });
    }
  }
  for (const c of g.ms.hand[side]) {
    const def = SECONDARIES[c.key];
    if (!def.action) continue;
    if (c.key === 'cleanse') {
      for (const o of awayObjs) {
        if (g.ms.actions.some((a) => a.key === 'cleanse' && a.obj === o.id)) continue;
        out.push({ key: 'cleanse', label: `${def.action.label} (${objLabel(g, o.id, side)})`, hint: def.action.hint, obj: o.id });
      }
    }
    if (c.key === 'locus' && !g.ms.actions.some((a) => a.key === 'locus' && a.side === side)) out.push({ key: 'locus', ...def.action });
    if (c.key === 'sabotage' && !g.ms.actions.some((a) => a.key === 'sabotage' && a.side === side) && inTerrain(g, id) && !anyIn(g, id, 'P', side)) {
      out.push({ key: 'sabotage', ...def.action });
    }
    if (c.key === 'recover') {
      const used = g.ms.actions.filter((a) => a.key === 'recover' && a.side === side).map((a) => a.area);
      for (const area of ['P', 'NML', 'E'] as Area[]) {
        if (!used.includes(area) && whollyIn(g, id, area, side)) {
          out.push({
            key: 'recover',
            label: def.action.label,
            hint: `${def.action.hint} · ${L('ahora cuenta', 'currently counts')}: ${area === 'P' ? L('tu zona', 'your zone') : area === 'E' ? L('zona rival', 'enemy zone') : L('tierra de nadie', "No Man's Land")}`,
            area,
          });
        }
      }
    }
  }
  const ch = g.ms.challenger[side];
  if (ch && g.ms.chUse[side] === 'mission' && CH_ACTIONS[ch] && !g.ms.scored.some((s) => s.side === side && s.round === g.round && s.text.startsWith(CHALLENGERS[ch].name))) {
    const act = CH_ACTIONS[ch]!;
    const ok =
      (ch === 'comms' && minFriendDist(g, id, side) > 15) ||
      (ch === 'extraction' && !anyIn(g, id, 'P', side) && edgePoints(g, id).every((p) => Math.min(p.x, p.y, W - p.x, H - p.y) <= 9)) ||
      (ch === 'selfpres' && !g.ms.actions.some((a) => a.key === 'selfpres' && a.side === side));
    if (ok) out.push({ key: ch, label: act.label, hint: act.hint });
  }
  return out;
}

/** Empieza una acción. Devuelve el texto para el jugador. */
export function startAction(g: Game, side: Side, id: string, off: ActionOffer): string {
  const u = g.units[id];
  const pride = g.ms.twist === 'pride' && isBattleline(id);
  if (!pride) u.shot = true; // quien hace una acción no dispara
  if (off.key === 'comms' || off.key === 'extraction') {
    scoreAt = 'accion';
    const got = addVP(g, side, 'sec', 3, `${CHALLENGERS[off.key as ChKey].name}: ${L('acción completada', 'action completed')}`);
    return `${CHALLENGERS[off.key as ChKey].name}: ${L('acción completada al momento', 'action completed immediately')}. +${got} ${L('PV', 'VP')}.`;
  }
  g.ms.actions.push({ side, key: off.key, unit: id, obj: off.obj, area: off.area, round: g.round, until: off.key === 'burn' || off.key === 'sabotage' ? 'oppTurn' : 'turn' });
  return L(
    `${unitName(id)} empieza la acción: ${off.label.replace(/^\S+\s/, '')}. ${off.key === 'burn' || off.key === 'sabotage' ? 'Se completa al final del PRÓXIMO turno rival si sigue ahí.' : 'Se completa al final de este turno si sigue ahí.'}${pride ? ' (Martial Pride: aún puede disparar.)' : ' Ya no podrá disparar este turno.'}`,
    `${unitName(id)} starts action: ${off.label.replace(/^\S+\s/, '')}. ${off.key === 'burn' || off.key === 'sabotage' ? 'Completes at the end of the NEXT enemy turn if still alive there.' : 'Completes at the end of this turn if still in place.'}${pride ? ' (Martial Pride: can still shoot.)' : ' Cannot shoot this turn.'}`,
  );
}

/** Al final del turno de `turn`: completa las acciones que tocan. */
export function completeActions(g: Game, turn: Side): string[] {
  const out: string[] = [];
  scoreAt = 'accionFin';
  const keep: PendingAction[] = [];
  for (const a of g.ms.actions) {
    const due = (a.until === 'turn' && a.side === turn) || (a.until === 'oppTurn' && a.side !== turn);
    if (!due) {
      keep.push(a);
      continue;
    }
    const u = g.units[a.unit];
    const alive = u && u.alive > 0 && onTable(u);
    const stillOn = a.obj ? alive && objInRange(g, a.unit).some((o) => o.id === a.obj) && g.control[a.obj] === a.side : alive;
    const who = a.side === 'P' ? '' : L('El rival: ', 'Enemy: ');
    if (!stillOn) {
      out.push(L(`${who}la acción de ${unitName(a.unit)} falla (ya no está o no controla el objetivo).`, `${who}${unitName(a.unit)}'s action fails (no longer in range or controlling objective).`));
      continue;
    }
    switch (a.key) {
      case 'burn': {
        const o = g.objs.find((x) => x.id === a.obj)!;
        const zone = objZoneFor(o, a.side);
        g.objs = g.objs.filter((x) => x.id !== a.obj);
        delete g.control[a.obj!];
        const got = zone === 'P' ? 0 : addVP(g, a.side, 'prim', zone === 'E' ? 10 : 5, L('Scorched Earth: objetivo quemado', 'Scorched Earth: objective burned'));
        out.push(L(`${who}🔥 ${unitName(a.unit)} quema el objetivo: desaparece de la mesa. +${got} PV.`, `${who}🔥 ${unitName(a.unit)} burns the objective: removed from the table. +${got} VP.`));
        break;
      }
      case 'terraform':
        g.ms.terra[a.obj!] = a.side;
        out.push(L(`${who}🌋 ${unitName(a.unit)} terraforma el objetivo (1 PV por turno mientras exista).`, `${who}🌋 ${unitName(a.unit)} terraforms the objective (1 VP per turn while active).`));
        break;
      case 'selfpres':
        if (minEnemyDist(g, a.unit, a.side) > 18) {
          const got = addVP(g, a.side, 'sec', 3, L('Self Preservation: acción completada', 'Self Preservation: action completed'));
          out.push(L(`${who}🛡 ${unitName(a.unit)} se pone a salvo: +${got} PV.`, `${who}🛡 ${unitName(a.unit)} is safe: +${got} VP.`));
        } else out.push(L(`${who}Self Preservation falla: hay enemigos a 18".`, `${who}Self Preservation failed: enemies within 18".`));
        break;
      default:
        g.ms.done.push({ side: a.side, key: a.key, unit: a.unit, obj: a.obj, area: a.area });
        out.push(L(`${who}${unitName(a.unit)} completa la acción ${SECONDARIES[a.key as SecKey]?.name ?? a.key}.`, `${who}${unitName(a.unit)} completes action ${SECONDARIES[a.key as SecKey]?.name ?? a.key}.`));
    }
  }
  g.ms.actions = keep;
  return out;
}

/** La unidad deja de hacer su acción si se mueve (carga, retirada...). */
export function cancelActionsOf(g: Game, id: string) {
  g.ms.actions = g.ms.actions.filter((a) => a.unit !== id);
}

// ───────────── Challenger ─────────────

/** ¿Le toca carta Challenger? (desde la ronda 2, a quien vaya 6+ PV por detrás) */
export function challengerDue(g: Game, side: Side): boolean {
  return g.ms.challengerOn && g.round >= 2 && g.vp[other(side)] - g.vp[side] >= 6;
}

export function scoreChallenger(g: Game, side: Side): { vp: number; why: string } | null {
  const ch = g.ms.challenger[side];
  if (!ch || g.ms.chUse[side] !== 'mission') return null;
  const opp = other(side);
  const ev = g.ms.events.filter((e) => e.side === opp);
  let vp = 0;
  let why = '';
  switch (ch) {
    case 'attrition':
      if (ev.some((e) => e.unit)) [vp, why] = [3, L('destruiste una unidad', 'destroyed a unit')];
      break;
    case 'dugin': {
      const n = controlled(g, side).length;
      [vp, why] = [Math.min(3, n), L(`${n} objetivo(s)`, `${n} objective(s)`)];
      break;
    }
    case 'focused':
      if (Object.entries(g.ms.hits).some(([t, list]) => g.units[t]?.side === opp && list.filter((a) => g.units[a]?.side === side).length >= 2)) [vp, why] = [3, L('fuego concentrado', 'focused fire')];
      break;
    case 'overline':
      if (squads(g, side).some((id) => anyIn(g, id, 'E', side))) [vp, why] = [3, L('has cruzado la línea', 'over the enemy line')];
      break;
    case 'sow': {
      const units = new Set(ev.map((e) => e.id));
      // también cuentan las miniaturas sueltas: unidades rivales heridas con bajas
      for (const u of Object.values(g.units)) if (u.side === opp && g.ms.hits[u.id]?.length && u.alive < u.max) units.add(u.id);
      if (units.size >= 2) [vp, why] = [3, L('bajas en dos o más unidades', 'kills across 2+ enemy units')];
      break;
    }
    case 'zone': {
      const areas: string[] = [];
      const used = new Set<string>();
      const test = (name: string, f: (id: string) => boolean) => {
        const id = squads(g, side).find((x) => !used.has(x) && f(x));
        if (id) {
          used.add(id);
          areas.push(name);
        }
      };
      test(L('tu zona', 'home zone'), (id) => whollyIn(g, id, 'P', side));
      test(L('centro', 'center'), (id) => squadModels(g, id).every((m) => Math.hypot(m.x - CENTER.x, m.y - CENTER.y) + m.r <= 6));
      test(L('tierra de nadie', "No Man's Land"), (id) => whollyIn(g, id, 'NML', side));
      test(L('zona rival', 'enemy zone'), (id) => whollyIn(g, id, 'E', side));
      [vp, why] = [Math.min(3, areas.length), areas.join(', ')];
      break;
    }
  }
  if (!vp) return null;
  scoreAt = 'finTurno';
  const got = addVP(g, side, 'sec', vp, `${CHALLENGERS[ch].name}: ${why}`);
  return got ? { vp: got, why } : null;
}

export function drawChallenger(): ChKey {
  return pick(Object.keys(CHALLENGERS) as ChKey[]);
}

export type { Choice };

// ───────────── marcas de misión (lo que se ve en verde nuclear en el tablero) ─────────────

export interface MissionMark {
  kind: 'unit' | 'obj';
  id: string;
  tag: string; // etiqueta corta en el tablero
  card: string; // carta o misión que la marca
  chosenBy: Side | 'mision'; // quién la eligió (o el azar / la propia misión)
  forSide: Side; // a quién le da puntos
  why: string; // qué significa
}

/** Todo lo que la misión tiene marcado ahora mismo: unidades y objetivos elegidos, y por quién. */
export function missionMarks(g: Game): MissionMark[] {
  const out: MissionMark[] = [];
  const alive = (id: string | null | undefined): id is string => !!id && g.units[id]?.alive > 0;
  const objOk = (id: string | null | undefined): id is string => !!id && g.objs.some((o) => o.id === id);
  for (const side of ['P', 'E'] as Side[]) {
    const opp = other(side);
    for (const c of g.ms.hand[side]) {
      if (c.key === 'tempting' && objOk(c.obj))
        out.push({ kind: 'obj', id: c.obj, tag: L('Tentación', 'Tempting'), card: SECONDARIES.tempting.name, chosenBy: opp, forSide: side, why: L('Si lo controla al final de cualquier turno: 5 PV.', 'If controlled at end of any turn: 5 VP.') });
      if (c.key === 'marked') {
        for (const id of c.alpha ?? []) if (alive(id)) out.push({ kind: 'unit', id, tag: L('Alfa', 'Alpha'), card: SECONDARIES.marked.name, chosenBy: opp, forSide: side, why: L('Si cae: 5 PV para quien tiene la carta.', 'If destroyed: 5 VP for card holder.') });
        if (alive(c.gamma)) out.push({ kind: 'unit', id: c.gamma, tag: 'Gamma', card: SECONDARIES.marked.name, chosenBy: g.cfg.missionMarks ? side : 'mision', forSide: side, why: L('Si cae (y ninguna Alfa): 2 PV.', 'If destroyed (and no Alpha fell): 2 VP.') });
      }
    }
    if (g.ms.primary === 'trust')
      for (const [unit, obj] of Object.entries(g.ms.guards[side]))
        if (alive(unit) && objOk(obj)) out.push({ kind: 'unit', id: unit, tag: `${L('Vigía', 'Guard')} ${objLabel(g, obj, null)}`, card: PRIMARIES.trust.name, chosenBy: side, forSide: side, why: L('Si sigue vigilando su objetivo al final del turno rival: 2 PV.', 'If still guarding objective at end of opponent turn: 2 VP.') });
    for (const [obj, who] of Object.entries(g.ms.terra))
      if (who === side && objOk(obj)) out.push({ kind: 'obj', id: obj, tag: L('Terraformado', 'Terraformed'), card: PRIMARIES.terraform.name, chosenBy: side, forSide: side, why: L('1 PV al final de cada turno mientras exista.', '1 VP at end of each turn while it remains.') });
    void opp;
  }
  for (const a of g.ms.actions) {
    const name = a.key === 'burn' ? PRIMARIES.scorched.name : a.key === 'terraform' ? PRIMARIES.terraform.name : (SECONDARIES[a.key as SecKey]?.name ?? CHALLENGERS[a.key as ChKey]?.name ?? a.key);
    const verb = a.key === 'burn' ? L('Quemando', 'Burning') : a.key === 'terraform' ? L('Terraformando', 'Terraforming') : L('En acción', 'In Action');
    if (alive(a.unit))
      out.push({
        kind: 'unit',
        id: a.unit,
        tag: verb,
        card: name,
        chosenBy: a.side,
        forSide: a.side,
        why: L(`Está haciendo la acción ${name}: si sigue viva${a.obj ? ' y en su objetivo' : ''} hasta que se complete, puntúa.`, `Performing action ${name}: scores if alive${a.obj ? ' on the objective' : ''} until completion.`),
      });
    if (objOk(a.obj))
      out.push({
        kind: 'obj',
        id: a.obj,
        tag: a.key === 'burn' ? L('Ardiendo', 'Burning') : verb,
        card: name,
        chosenBy: a.side,
        forSide: a.side,
        why: a.key === 'burn' ? L('Si sigue controlado al final del próximo turno rival, arde y desaparece.', 'If still controlled at end of next enemy turn, burns and vanishes.') : L('Objetivo de una acción en curso.', 'Target of an ongoing action.'),
      });
  }
  if (g.ms.primary === 'supply') {
    if (objOk(g.ms.supply.alpha)) out.push({ kind: 'obj', id: g.ms.supply.alpha, tag: L('Alfa · ronda 4', 'Alpha · round 4'), card: PRIMARIES.supply.name, chosenBy: 'mision', forSide: 'P', why: L('Desaparece al empezar la ronda 4.', 'Removed at start of Round 4.') });
    if (objOk(g.ms.supply.omega)) out.push({ kind: 'obj', id: g.ms.supply.omega, tag: L('Omega · ronda 5', 'Omega · round 5'), card: PRIMARIES.supply.name, chosenBy: 'mision', forSide: 'P', why: L('Desaparece al empezar la ronda 5.', 'Removed at start of Round 5.') });
  }
  if (g.ms.primary === 'hidden' && objOk('obj_hidden')) out.push({ kind: 'obj', id: 'obj_hidden', tag: L('Suministros ocultos', 'Hidden Supplies'), card: PRIMARIES.hidden.name, chosenBy: 'mision', forSide: 'P', why: L('Objetivo extra que aparece en la diagonal del central desplazado.', 'Extra objective spawned opposite the shifted center objective.') });
  return out;
}

// ───────────── calendario de puntuación (para que las IA sepan CUÁNDO cuenta cada cosa) ─────────────

const primWhen = (k: PrimKey): string => {
  switch (k) {
    case 'takehold': return L('al final de TU Fase de Mando (desde la ronda 2): cuenta lo que controlas en ese instante, así que hay que llegar a los objetivos en tu turno anterior y aguantarlos durante el turno rival', 'at the end of YOUR Command phase (from Round 2): counts what you hold right then');
    case 'hidden': return L('al final de TU Fase de Mando (desde la ronda 2): cuenta lo que controlas en ese instante', 'at the end of YOUR Command phase (from Round 2): counts controlled objectives');
    case 'trust': return L('al final de TU Fase de Mando (4 PV por objetivo fuera de tu zona) y, además, al final del turno RIVAL (2 PV por cada unidad tuya que siga vigilando su objetivo): no muevas a los vigías', 'at the end of YOUR Command phase (4 VP per away objective) AND at the end of OPPONENT turn (2 VP per guard still on its objective): keep guards still');
    case 'linchpin': return L('al final de TU Fase de Mando (desde la ronda 2): el objetivo de tu zona multiplica lo demás', 'at the end of YOUR Command phase (from Round 2): home objective unlocks 5 VP for others');
    case 'purge': return L('al final de TU Fase de Mando (objetivos) y al final de CADA RONDA (unidades destruidas en la ronda, comparadas con las perdidas)', 'at the end of YOUR Command phase (objectives) and end of EACH ROUND (units destroyed vs lost)');
    case 'scorched': return L('al final de TU Fase de Mando (objetivos); la acción QUEMAR puntúa al final del SIGUIENTE turno rival si la unidad sigue ahí y controla el objetivo', 'at the end of YOUR Command phase (objectives); BURN scores at end of NEXT enemy turn if held');
    case 'supply': return L('al final de TU Fase de Mando (desde la ronda 2), solo los objetivos de tierra de nadie; Alfa y Omega desaparecen al empezar las rondas 4 y 5', 'at the end of YOUR Command phase (from Round 2), No Man’s Land only; Alpha/Omega disappear Rounds 4 & 5');
    case 'terraform': return L('al final de TU Fase de Mando (objetivos) y al final de CADA turno (1 PV por objetivo terraformado por ti)', 'at the end of YOUR Command phase (objectives) and end of EACH turn (1 VP per terraformed objective)');
  }
};
const secWhen = (w: When): string => {
  switch (w) {
    case 'yourEnd': return L('al final de TU turno', 'at the end of YOUR turn');
    case 'oppEnd': return L('al final del turno del RIVAL', 'at the end of OPPONENT turn');
    case 'eitherEnd': return L('al final de CUALQUIER turno (el tuyo o el del rival)', 'at the end of EITHER turn');
    case 'active': return L('cada vez que ocurre mientras la tienes en la mano (se anota al final del turno)', 'whenever triggered while active (tallied at turn end)');
  }
};

/** Cuándo puntúa cada cosa en ESTA partida, visto desde un bando. */
export function scoringGuide(g: Game, side: Side): Record<string, unknown> {
  const opp = other(side);
  const lastRound = g.round >= ROUNDS - 1;
  return {
    primaria: `${PRIMARIES[g.ms.primary].name}: ${L('puntúa', 'scores')} ${primWhen(g.ms.primary)}.`,
    ronda_final:
      side === 'E'
        ? L(`En la ronda ${ROUNDS}, como juegas SEGUNDO, la primaria no se puntúa en tu Mando sino al FINAL de tu turno: tu último turno entero cuenta para la primaria.`, `In Round ${ROUNDS}, going SECOND, primary scores at the END of your turn instead of Command phase.`)
        : L(`En la ronda ${ROUNDS} juegas primero: tu primaria de esa ronda se puntúa en tu Mando, como siempre; después solo puedes puntuar secundarias.`, `In Round ${ROUNDS}, going first, your primary scores in Command phase as usual; afterwards only secondaries score.`),
    ...(lastRound ? { aviso: L(`Quedan ${ROUNDS - g.round + 1} ronda(s): planifica lo que puntúa en cada momento que te queda.`, `${ROUNDS - g.round + 1} round(s) left: plan every remaining scoring window.`) } : {}),
    tus_secundarias: g.ms.hand[side].map((c) => `${SECONDARIES[c.key].name}: ${L('puntúa', 'scores')} ${secWhen(WHEN[c.key])}${g.ms.secMode === 'tactical' ? L(' (táctica: se descarta al cumplirla y robas otra)', ' (tactical: discards on completion)') : ''}.`),
    secundarias_del_rival: L(`El rival tiene ${g.ms.hand[opp].length} carta(s); no sabes cuáles, pero sus marcas de misión (abajo) delatan algunas.`, `Enemy holds ${g.ms.hand[opp].length} card(s); hidden, though board marks below reveal some.`),
    ...(g.ms.challenger[side] ? { tu_challenger: `${CHALLENGERS[g.ms.challenger[side]!].name}: ${CHALLENGERS[g.ms.challenger[side]!].text}` } : {}),
    limites: L(`Máximo ${PRIMARY_CAP} PV de primaria y ${SECONDARY_CAP} de secundarias por bando en toda la partida (llevas ${g.ms.vpPrim[side]} y ${g.ms.vpSec[side]}).`, `Cap of ${PRIMARY_CAP} Primary VP and ${SECONDARY_CAP} Secondary VP total (currently ${g.ms.vpPrim[side]} and ${g.ms.vpSec[side]}).`),
  };
}
