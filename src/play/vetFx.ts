// Efectos en el motor del árbol de mejoras y de las secuelas de resurrección (sin estado: datos y funciones puras).
// La partida los recibe en BattleConfig.vets (unidad → claves), así que las repeticiones siguen siendo idénticas.
import type { DiceExpr, UnitStats, WeaponProfile } from '../types/warhammer';
import { L } from '../i18n';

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
  k1: { get name() { return L('Furia sanguinaria', 'Blood Fury'); }, get text() { return L('+1 Ataque en cuerpo a cuerpo', '+1 Attack in melee'); }, weapon: melee((w) => ({ ...w, attacks: plusOne(w.attacks) })) },
  k2: { get name() { return L('Carga imparable', 'Unstoppable Charge'); }, get text() { return L('+1 a las tiradas de carga', '+1 to Charge rolls'); }, charge: 1 },
  k3: { get name() { return L('Golpe de cráneos', 'Skull Cleaver'); }, get text() { return L('+1 Fuerza en cuerpo a cuerpo', '+1 Strength in melee'); }, weapon: melee((w) => ({ ...w, strength: w.strength + 1 })) },
  k4: { get name() { return L('Elegido de Khorne', 'Chosen of Khorne'); }, get text() { return L('+1 Daño en cuerpo a cuerpo', '+1 Damage in melee'); }, weapon: melee((w) => ({ ...w, damage: plusOne(w.damage) })) },
  // Tzeentch: destino y engaño
  t1: { get name() { return L('Velo del cambio', 'Veil of Change'); }, get text() { return L('salvación invulnerable 5+ (o 1 mejor si ya la tenía)', '5+ invulnerable save (or +1 better if already present)'); }, stats: (s) => ({ ...s, invuln: better(s.invuln, 5) }) },
  t2: { get name() { return L('Ojos del destino', 'Eyes of Fate'); }, get text() { return L('+1 a impactar a distancia', '+1 to Hit with ranged attacks'); }, weapon: ranged(hit) },
  t3: { get name() { return L('Fuego disforme', 'Warpflame'); }, get text() { return L('+1 FP a distancia', '+1 AP on ranged attacks'); }, weapon: ranged((w) => ({ ...w, ap: w.ap - 1 })) },
  t4: { get name() { return L('Señor del cambio', 'Lord of Change'); }, get text() { return L('salvación invulnerable 4+', '4+ invulnerable save'); }, stats: (s) => ({ ...s, invuln: Math.min(s.invuln ?? 7, 4) }) },
  // Nurgle: aguante y podredumbre
  n1: { get name() { return L('Carne pútrida', 'Putrid Flesh'); }, get text() { return L('+1 Resistencia', '+1 Toughness'); }, stats: (s) => ({ ...s, toughness: s.toughness + 1 }) },
  n2: { get name() { return L('Hedor nauseabundo', 'Nauseating Stench'); }, get text() { return L('+1 OC', '+1 OC'); }, stats: (s) => ({ ...s, oc: s.oc + 1 }) },
  n3: { get name() { return L('Indiferencia repugnante', 'Disgusting Resilience'); }, get text() { return L('No hay dolor 6+ (o 1 mejor si ya lo tenía)', 'Feel No Pain 6+ (or +1 better if already present)'); }, stats: (s) => ({ ...s, fnp: better(s.fnp, 6) }) },
  n4: { get name() { return L('Bendición del Abuelo', "Grandfather's Blessing"); }, get text() { return L('No hay dolor 5+ y +1 Resistencia', 'Feel No Pain 5+ and +1 Toughness'); }, stats: (s) => ({ ...s, fnp: Math.min(s.fnp ?? 7, 5), toughness: s.toughness + 1 }) },
  // Slaanesh: velocidad y perfección
  s1: { get name() { return L('Gracia sobrenatural', 'Quicksilver Grace'); }, get text() { return L('+1" de Movimiento', '+1" Movement'); }, stats: (s) => ({ ...s, movement: s.movement + 1 }) },
  s2: { get name() { return L('Estocada perfecta', 'Flawless Strike'); }, get text() { return L('+1 a impactar en cuerpo a cuerpo', '+1 to Hit in melee'); }, weapon: melee(hit) },
  s3: { get name() { return L('Velocidad del deseo', 'Swiftness of Desire'); }, get text() { return L('+1 a las tiradas de carga', '+1 to Charge rolls'); }, charge: 1 },
  s4: {
    get name() { return L('Perfección', 'Perfection'); },
    get text() { return L('+1 Ataque con todas las armas y +1 al Liderazgo', '+1 Attack with all weapons and +1 Leadership'); },
    weapon: (w) => ({ ...w, attacks: plusOne(w.attacks) }),
    stats: (s) => ({ ...s, leadership: Math.max(2, s.leadership - 1) }),
  },
  // secuelas de la resurrección (buenas)
  q_ojos: { get name() { return L('Ojos de la Disformidad', 'Eyes of the Warp'); }, get text() { return L('+1 a impactar a distancia', '+1 to Hit with ranged attacks'); }, weapon: ranged(hit) },
  q_piel: { get name() { return L('Piel de obsidiana', 'Obsidian Hide'); }, get text() { return L('+1 a la salvación', '+1 to Save'); }, stats: (s) => ({ ...s, save: Math.max(2, s.save - 1) }) },
  q_hambre: { get name() { return L('Hambre disforme', 'Warp Hunger'); }, get text() { return L('+1 Ataque en cuerpo a cuerpo', '+1 Attack in melee'); }, weapon: melee((w) => ({ ...w, attacks: plusOne(w.attacks) })) },
  q_alas: { get name() { return L('Zancada del vacío', 'Void Stride'); }, get text() { return L('+1" de Movimiento', '+1" Movement'); }, stats: (s) => ({ ...s, movement: s.movement + 1 }) },
  // secuelas de la resurrección (malas)
  q_carne: { get name() { return L('Carne inestable', 'Unstable Flesh'); }, get text() { return L('−1 Resistencia', '−1 Toughness'); }, stats: (s) => ({ ...s, toughness: Math.max(1, s.toughness - 1) }) },
  q_locura: { get name() { return L('Locura disforme', 'Warp Madness'); }, get text() { return L('−1 al Liderazgo', '−1 Leadership'); }, stats: (s) => ({ ...s, leadership: Math.min(10, s.leadership + 1) }) },
  q_miembro: { get name() { return L('Miembro marchito', 'Withered Limb'); }, get text() { return L('−1" de Movimiento', '−1" Movement'); }, stats: (s) => ({ ...s, movement: Math.max(1, s.movement - 1) }) },
  q_ecos: { get name() { return L('Ecos del más allá', 'Echoes from Beyond'); }, get text() { return L('−1 OC', '−1 OC'); }, stats: (s) => ({ ...s, oc: Math.max(0, s.oc - 1) }) },
  // equipo de la legión (se pierde si la unidad cae)
  e_ceramita: { get name() { return L('Blindaje de ceramita', 'Ceramite Plating'); }, get text() { return L('+1 a la salvación', '+1 to Save'); }, stats: (s) => ({ ...s, save: Math.max(2, s.save - 1) }) },
  e_adamant: { get name() { return L('Placas de adamantium', 'Adamantium Plates'); }, get text() { return L('+1 Resistencia', '+1 Toughness'); }, stats: (s) => ({ ...s, toughness: s.toughness + 1 }) },
  e_municion: { get name() { return L('Munición perforante', 'Armor-Piercing Rounds'); }, get text() { return L('+1 FP a distancia', '+1 AP on ranged attacks'); }, weapon: ranged((w) => ({ ...w, ap: w.ap - 1 })) },
  e_filos: { get name() { return L('Filos de energía', 'Power Blades'); }, get text() { return L('+1 FP en cuerpo a cuerpo', '+1 AP in melee'); }, weapon: melee((w) => ({ ...w, ap: w.ap - 1 })) },
  e_runas: { get name() { return L('Runas de protección disforme', 'Runes of Warp Warding'); }, get text() { return L('salvación invulnerable 5+ (o 1 mejor si ya la tenía)', '5+ invulnerable save (or +1 better if already present)'); }, stats: (s) => ({ ...s, invuln: better(s.invuln, 5) }) },
  e_auspex: { get name() { return L('Auspex de puntería', 'Targeting Auspex'); }, get text() { return L('+1 a impactar a distancia', '+1 to Hit with ranged attacks'); }, weapon: ranged(hit) },
  // la moral de Circe cuando dirige ella la batalla de la Cruzada
  c_moral_alta: { get name() { return L('Moral alta (Circe)', 'High Morale (Circe)'); }, get text() { return L('+1 OC y +1 al Liderazgo', '+1 OC and +1 Leadership'); }, stats: (s) => ({ ...s, oc: s.oc + 1, leadership: Math.max(2, s.leadership - 1) }) },
  c_moral_baja: { get name() { return L('Moral baja (Circe)', 'Low Morale (Circe)'); }, get text() { return L('−1 al Liderazgo', '−1 Leadership'); }, stats: (s) => ({ ...s, leadership: Math.min(10, s.leadership + 1) }) },
  // armas nuevas de la Gran Cruzada (árbol tecnológico, equipadas en el Arsenal): todas tus unidades las llevan
  x_filo: { get name() { return L('Filos monomoleculares', 'Monomolecular Blades'); }, get text() { return L('+1 Fuerza en cuerpo a cuerpo', '+1 Strength in melee'); }, weapon: melee((w) => ({ ...w, strength: w.strength + 1 })) },
  x_sierra: { get name() { return L('Hachas de choque térmico', 'Thermal Shock Axes'); }, get text() { return L('+1 FP en cuerpo a cuerpo', '+1 AP in melee'); }, weapon: melee((w) => ({ ...w, ap: w.ap - 1 })) },
  x_canon: { get name() { return L('Cañones de asalto', 'Assault Cannons'); }, get text() { return L('+1 Fuerza a distancia', '+1 Strength on ranged attacks'); }, weapon: ranged((w) => ({ ...w, strength: w.strength + 1 })) },
  x_perfora: { get name() { return L('Proyectiles de fractura', 'Fracture Shells'); }, get text() { return L('+1 FP a distancia en armas de Fuerza 7 o más', '+1 AP on ranged weapons with Strength 7+'); }, weapon: ranged((w) => (w.strength >= 7 ? { ...w, ap: w.ap - 1 } : w)) },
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
