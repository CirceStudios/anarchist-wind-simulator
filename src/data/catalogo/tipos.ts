// Catálogo del creador de ejércitos (fase A): una ficha por datasheet, con los números de Wahapedia 11ª y las reglas
// parafraseadas en español (nunca texto copiado). El motor y la pantalla de creación leen de aquí.
import type { DiceExpr, UnitStats, WeaponAbility } from '../../types/warhammer';

export type Faccion = 'sm' | 'csm';

export type Rol = 'character' | 'epic' | 'battleline' | 'infantry' | 'mounted' | 'vehicle' | 'monster' | 'transport';

/** Cuántas miniaturas de la unidad llevan el arma. */
export type Reparto =
  | 'all' // todas
  | 'sgt' // solo el sargento o campeón
  | 'others' // todas menos el sargento
  | number // un número fijo (el arma de una miniatura única, por ejemplo)
  | { per: number; n?: number }; // n (por defecto 1) por cada `per` miniaturas

export interface ArmaFicha {
  id: string; // único dentro de la ficha
  name: string;
  type: 'RANGED' | 'MELEE';
  range: number; // 0 en melé
  attacks: DiceExpr;
  skill: number | null; // null = Torrent
  strength: number;
  ap: number; // negativo, como en WeaponProfile
  damage: DiceExpr;
  abilities: WeaponAbility[];
  extra?: string[]; // habilidades que el motor aún no conoce (p. ej. 'ANTI-VEHICLE 4+'), solo informativas
  count: Reparto;
  profileOf?: string; // perfil alternativo de la misma arma (frag/krak, normal/supercargado): id del arma principal
}

export interface OpcionEquipo {
  id: string;
  label: string; // resumen en español
  replaces?: string[]; // ids de armas que se quitan (si no hay, el arma se añade)
  alt?: boolean; // `replaces` son alternativas: cada miniatura cambia UNA de ellas (no todas a la vez)
  copies?: number; // cuántas copias del arma sustituida cambia cada miniatura (por defecto 1)
  gives: string[]; // ids de armas (definidas en `options`) que recibe
  max: Reparto; // cuántas miniaturas pueden tomarla
  points?: number; // coste extra por cada una
  group?: string; // opciones que comparten cupo: entre todas, no más miniaturas que el máximo
  pick?: 'one' | 'all'; // 'one' (por defecto): elige una de las armas; 'all': las recibe todas juntas
}

/** Una opción tomada en una lista: qué arma (o todas, si la opción es 'all') y cuántas miniaturas la llevan. */
export interface Eleccion {
  option: string; // id de la OpcionEquipo
  weapon?: string; // id del arma elegida (opciones 'one')
  models: number;
}

export interface Ficha {
  id: string; // 'sm_hellblasters', 'csm_chosen'...
  faction: Faccion;
  name: string;
  role: Rol;
  sizes: { models: number; points: number }[]; // tamaños permitidos y su coste
  baseMm: number;
  ovalMm?: [number, number];
  stats: UnitStats;
  keywords: string[]; // INFANTRY, CHARACTER, VEHICLE, FLY, TERMINATOR, PSYKER, GRENADES...
  abilities: string[]; // claves del motor: DEEP_STRIKE, SCOUTS_6, INFILTRATORS, STEALTH, LONE_OPERATIVE, LEADER, FIGHTS_FIRST...
  leads?: string[]; // ids de fichas a las que puede unirse como líder
  weapons: ArmaFicha[]; // equipo por defecto
  options?: { weapons: ArmaFicha[]; choices: OpcionEquipo[] };
  rules: [string, string][]; // nombre y paráfrasis breve en español
  maxCopies?: number; // límite de copias (por defecto 3; 1 para los personajes épicos)
  source: string; // URL de Wahapedia
  simId?: string; // id de la unidad en el simulador si ya existía (fotos, reglas propias del motor)
}
