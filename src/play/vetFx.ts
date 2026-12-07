// Efectos en el motor del árbol de mejoras y de las secuelas de resurrección (sin estado: datos y funciones puras).
// La partida los recibe en BattleConfig.vets (unidad → claves), así que las repeticiones siguen siendo idénticas.
import type { DiceExpr, UnitStats, WeaponProfile } from '../types/warhammer';

export type GodKey = 'khorne' | 'tzeentch' | 'nurgle' | 'slaanesh';

export interface Fx {
  name: string;
  text: string;
  stats?: (s: UnitStats) => UnitStats;
  weapon?: (w: WeaponProfile) => WeaponProfile;
  charge?: number;
}

const melee = (f: (w: WeaponProfile) => WeaponProfile) => (w: WeaponProfile) => (w.type === 'MELEE' ? f(w) : w);
const ranged = (f: (w: WeaponProfile) => WeaponProfile) => (w: WeaponProfile) => (w.type === 'RANGED' ? f(w) : w);
const PLUS: Record<string, DiceExpr> = { D3: 'D3', D6: 'D6+1', 'D6+1': 'D6+2', 'D6+2': 'D6+3', 'D6+3': 'D6+3' };
export const plusOne = (d: DiceExpr): DiceExpr => (typeof d === 'number' ? d + 1 : (PLUS[d] ?? d));
const better = (cur: number | undefined, to: number) => (cur === undefined ? to : Math.max(2, Math.min(cur - (cur <= to ? 1 : 0), to)));
const hit = (w: WeaponProfile) => (w.skill === null ? w : { ...w, skill: Math.max(2, w.skill - 1) });

/** El árbol: cuatro ramas (una por dios), cuatro niveles; el nivel N pide el rango N. */
export const TREE: Record<GodKey, string[]> = { khorne: ['k1', 'k2', 'k3', 'k4'], tzeentch: ['t1', 't2', 't3', 't4'], nurgle: ['n1', 'n2', 'n3', 'n4'], slaanesh: ['s1', 's2', 's3', 's4'] };

export const FX: Record<string, Fx> = {
  // Khorne: sangre y acero
  k1: { name: 'Furia sanguinaria', text: '+1 Ataque en cuerpo a cuerpo', weapon: melee((w) => ({ ...w, attacks: plusOne(w.attacks) })) },
  k2: { name: 'Carga imparable', text: '+1 a las tiradas de carga', charge: 1 },
  k3: { name: 'Golpe de cráneos', text: '+1 Fuerza en cuerpo a cuerpo', weapon: melee((w) => ({ ...w, strength: w.strength + 1 })) },
  k4: { name: 'Elegido de Khorne', text: '+1 Daño en cuerpo a cuerpo', weapon: melee((w) => ({ ...w, damage: plusOne(w.damage) })) },
  // Tzeentch: destino y engaño
  t1: { name: 'Velo del cambio', text: 'salvación invulnerable 5+ (o 1 mejor si ya la tenía)', stats: (s) => ({ ...s, invuln: better(s.invuln, 5) }) },
  t2: { name: 'Ojos del destino', text: '+1 a impactar a distancia', weapon: ranged(hit) },
  t3: { name: 'Fuego disforme', text: '+1 FP a distancia', weapon: ranged((w) => ({ ...w, ap: w.ap - 1 })) },
  t4: { name: 'Señor del cambio', text: 'salvación invulnerable 4+', stats: (s) => ({ ...s, invuln: Math.min(s.invuln ?? 7, 4) }) },
  // Nurgle: aguante y podredumbre
  n1: { name: 'Carne pútrida', text: '+1 Resistencia', stats: (s) => ({ ...s, toughness: s.toughness + 1 }) },
  n2: { name: 'Hedor nauseabundo', text: '+1 OC', stats: (s) => ({ ...s, oc: s.oc + 1 }) },
  n3: { name: 'Indiferencia repugnante', text: 'No hay dolor 6+ (o 1 mejor si ya lo tenía)', stats: (s) => ({ ...s, fnp: better(s.fnp, 6) }) },
  n4: { name: 'Bendición del Abuelo', text: 'No hay dolor 5+ y +1 Resistencia', stats: (s) => ({ ...s, fnp: Math.min(s.fnp ?? 7, 5), toughness: s.toughness + 1 }) },
  // Slaanesh: velocidad y perfección
  s1: { name: 'Gracia sobrenatural', text: '+1" de Movimiento', stats: (s) => ({ ...s, movement: s.movement + 1 }) },
  s2: { name: 'Estocada perfecta', text: '+1 a impactar en cuerpo a cuerpo', weapon: melee(hit) },
  s3: { name: 'Velocidad del deseo', text: '+1 a las tiradas de carga', charge: 1 },
  s4: {
    name: 'Perfección',
    text: '+1 Ataque con todas las armas y +1 al Liderazgo',
    weapon: (w) => ({ ...w, attacks: plusOne(w.attacks) }),
    stats: (s) => ({ ...s, leadership: Math.max(2, s.leadership - 1) }),
  },
  // secuelas de la resurrección (buenas)
  q_ojos: { name: 'Ojos de la Disformidad', text: '+1 a impactar a distancia', weapon: ranged(hit) },
  q_piel: { name: 'Piel de obsidiana', text: '+1 a la salvación', stats: (s) => ({ ...s, save: Math.max(2, s.save - 1) }) },
  q_hambre: { name: 'Hambre disforme', text: '+1 Ataque en cuerpo a cuerpo', weapon: melee((w) => ({ ...w, attacks: plusOne(w.attacks) })) },
  q_alas: { name: 'Zancada del vacío', text: '+1" de Movimiento', stats: (s) => ({ ...s, movement: s.movement + 1 }) },
  // secuelas de la resurrección (malas)
  q_carne: { name: 'Carne inestable', text: '−1 Resistencia', stats: (s) => ({ ...s, toughness: Math.max(1, s.toughness - 1) }) },
  q_locura: { name: 'Locura disforme', text: '−1 al Liderazgo', stats: (s) => ({ ...s, leadership: Math.min(10, s.leadership + 1) }) },
  q_miembro: { name: 'Miembro marchito', text: '−1" de Movimiento', stats: (s) => ({ ...s, movement: Math.max(1, s.movement - 1) }) },
  q_ecos: { name: 'Ecos del más allá', text: '−1 OC', stats: (s) => ({ ...s, oc: Math.max(0, s.oc - 1) }) },
  // equipo de la legión (se pierde si la unidad cae)
  e_ceramita: { name: 'Blindaje de ceramita', text: '+1 a la salvación', stats: (s) => ({ ...s, save: Math.max(2, s.save - 1) }) },
  e_adamant: { name: 'Placas de adamantium', text: '+1 Resistencia', stats: (s) => ({ ...s, toughness: s.toughness + 1 }) },
  e_municion: { name: 'Munición perforante', text: '+1 FP a distancia', weapon: ranged((w) => ({ ...w, ap: w.ap - 1 })) },
  e_filos: { name: 'Filos de energía', text: '+1 FP en cuerpo a cuerpo', weapon: melee((w) => ({ ...w, ap: w.ap - 1 })) },
  e_runas: { name: 'Runas de protección disforme', text: 'salvación invulnerable 5+ (o 1 mejor si ya la tenía)', stats: (s) => ({ ...s, invuln: better(s.invuln, 5) }) },
  e_auspex: { name: 'Auspex de puntería', text: '+1 a impactar a distancia', weapon: ranged(hit) },
  // la moral de Circe cuando dirige ella la batalla de la Cruzada
  c_moral_alta: { name: 'Moral alta (Circe)', text: '+1 OC y +1 al Liderazgo', stats: (s) => ({ ...s, oc: s.oc + 1, leadership: Math.max(2, s.leadership - 1) }) },
  c_moral_baja: { name: 'Moral baja (Circe)', text: '−1 al Liderazgo', stats: (s) => ({ ...s, leadership: Math.min(10, s.leadership + 1) }) },
  // armas nuevas de la Gran Cruzada (árbol tecnológico, equipadas en el Arsenal): todas tus unidades las llevan
  x_filo: { name: 'Filos monomoleculares', text: '+1 Fuerza en cuerpo a cuerpo', weapon: melee((w) => ({ ...w, strength: w.strength + 1 })) },
  x_sierra: { name: 'Hachas de choque térmico', text: '+1 FP en cuerpo a cuerpo', weapon: melee((w) => ({ ...w, ap: w.ap - 1 })) },
  x_canon: { name: 'Cañones de asalto', text: '+1 Fuerza a distancia', weapon: ranged((w) => ({ ...w, strength: w.strength + 1 })) },
  x_perfora: { name: 'Proyectiles de fractura', text: '+1 FP a distancia en armas de Fuerza 7 o más', weapon: ranged((w) => (w.strength >= 7 ? { ...w, ap: w.ap - 1 } : w)) },
};
export const SEQ_GOOD = ['q_ojos', 'q_piel', 'q_hambre', 'q_alas'];
export const SEQ_BAD = ['q_carne', 'q_locura', 'q_miembro', 'q_ecos'];

export function applyStats(s: UnitStats, keys: string[] | undefined): UnitStats {
  if (!keys?.length) return s;
  return keys.reduce((acc, k) => FX[k]?.stats?.(acc) ?? acc, s);
}
export function applyWeapon(w: WeaponProfile, keys: string[] | undefined): WeaponProfile {
  if (!keys?.length) return w;
  return keys.reduce((acc, k) => FX[k]?.weapon?.(acc) ?? acc, w);
}
export function chargeFx(keys: string[] | undefined): number {
  return (keys ?? []).reduce((a, k) => a + (FX[k]?.charge ?? 0), 0);
}
