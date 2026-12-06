// Mapas de la Cruzada: abordajes en navíos espaciales y asaltos a ciudades y murallas. NO son simétricos: el
// atacante (tú, a la izquierda) entra por una brecha y el defensor guarda su puente, su cuartel o su bastión.
// Medidas en pulgadas sobre la mesa horizontal de la app (60" × 44"). Los mamparos y las grúas (BAR) y los
// contenedores no se atraviesan; los compartimentos en ruinas dan cobertura y se cruzan a pie.
import type { ObjectiveMarker, RuinWallStyle, TerrainZone } from '../types/warhammer';

export type CrusadeMapName = 'Carguero Clase Gélida' | 'Crucero de Escolta' | 'Muelle Orbital' | 'Distrito del Diezmo' | 'Muralla de la Colmena' | 'El Último Bastión';

interface CrusadeMap {
  blurb: string;
  terrain: TerrainZone[];
  objectives: ObjectiveMarker[];
  zone: { P: string; E: string; lp: { x: number; y: number }; le: { x: number; y: number } }; // trazos SVG para el tablero
  inZone: (x: number, y: number, side: 'P' | 'E') => boolean;
  zoneText: { P: string; E: string };
}

const wall = (id: string, name: string, x: number, y: number, w: number, h: number): TerrainZone => ({
  id,
  name,
  sizeCategory: '10x3',
  x,
  y,
  width: w,
  height: h,
  losBlocked: true,
  providesCover: true,
  wallStyle: w >= h ? 'BAR_H' : 'BAR_V',
});
const crate = (id: string, name: string, x: number, y: number, w: number, h: number): TerrainZone => ({
  id,
  name,
  sizeCategory: '6x4',
  x,
  y,
  width: w,
  height: h,
  losBlocked: true,
  providesCover: true,
  wallStyle: 'CONTAINER',
});
const ruin = (id: string, name: string, x: number, y: number, w: number, h: number, style: RuinWallStyle, los = true): TerrainZone => ({
  id,
  name,
  sizeCategory: w * h >= 60 ? '12x6' : '6x4',
  x,
  y,
  width: w,
  height: h,
  losBlocked: los,
  providesCover: true,
  wallStyle: style,
});
const obj = (id: string, label: string, x: number, y: number, kind: ObjectiveMarker['kind'], linked?: string): ObjectiveMarker => ({
  id,
  label,
  x,
  y,
  radiusInches: 3.79,
  kind,
  linkedTerrainId: linked,
});

export const CRUSADE_MAPS: Record<CrusadeMapName, CrusadeMap> = {
  // Asalto a convoy con escolta ligera: un carguero lleno hasta los topes.
  'Carguero Clase Gélida': {
    blurb: 'Abordaje a un carguero imperial: entras por la esclusa de popa y te abres paso entre las bodegas hasta el puente.',
    terrain: [
      wall('m1a', 'Mamparo de popa', 19.2, 0, 1.6, 12),
      wall('m1b', 'Mamparo de popa', 19.2, 18, 1.6, 12),
      wall('m1c', 'Mamparo de popa', 19.2, 36, 1.6, 8),
      wall('m2a', 'Mamparo de proa', 38.2, 0, 1.6, 8),
      wall('m2b', 'Mamparo de proa', 38.2, 14, 1.6, 12),
      wall('m2c', 'Mamparo de proa', 38.2, 32, 1.6, 12),
      ruin('camarotes', 'Camarotes de la tripulación', 2, 2, 10, 8, 'L_TOP_LEFT'),
      crate('c1', 'Contenedores de diezmo', 23, 1, 4, 5),
      crate('c2', 'Contenedores de diezmo', 31, 15, 6, 3.5),
      crate('c3', 'Contenedores de diezmo', 24, 36, 4, 6),
      crate('c4', 'Cajas de munición', 13, 10, 4, 4),
      ruin('grua', 'Grúa de carga', 24, 24, 8, 6, 'L_BOTTOM_LEFT'),
      ruin('reactor', 'Sala del reactor', 45, 31, 10, 8, 'U_SHAPE'),
      ruin('puente', 'Puente de mando', 49, 5, 8, 6, 'L_TOP_RIGHT'),
    ],
    objectives: [
      obj('obj_home', 'Esclusa de abordaje', 8, 36, 'HOME_RED'),
      obj('obj_babor', 'Bodega de babor', 31, 7, 'DIAMOND'),
      obj('obj_center', 'Bodega central', 28, 27, 'CENTER', 'grua'),
      obj('obj_reactor', 'Reactor', 50, 35, 'DIAMOND', 'reactor'),
      obj('obj_enemy', 'Puente de mando', 53, 8, 'HOME_BLUE', 'puente'),
    ],
    zone: { P: 'M0 16H16V44H0Z', E: 'M44 0H60V28H44Z', lp: { x: 8, y: 42.5 }, le: { x: 52, y: 26.5 } },
    inZone: (x, y, s) => (s === 'P' ? x <= 16 && y >= 16 : x >= 44 && y <= 28),
    zoneText: { P: 'esclusa de popa: x ≤ 16 e y ≥ 16', E: 'puente y bodega de proa: x ≥ 44 e y ≤ 28' },
  },
  // Escolta media: los corredores de un crucero ligero, tres cubiertas paralelas.
  'Crucero de Escolta': {
    blurb: 'Tres cubiertas paralelas unidas por escotillas: quien domine los cruces domina el navío.',
    terrain: [
      wall('w1', 'Mamparo de cubierta', 12, 13.2, 14, 1.6),
      wall('w2', 'Mamparo de cubierta', 32, 13.2, 16, 1.6),
      wall('w3', 'Mamparo de cubierta', 16, 29.2, 14, 1.6),
      wall('w4', 'Mamparo de cubierta', 36, 29.2, 12, 1.6),
      ruin('armeria', 'Armería', 16, 2.5, 8, 6, 'L_TOP_LEFT'),
      ruin('capilla', 'Capilla del Emperador', 38, 34, 9, 7, 'U_SHAPE'),
      crate('c1', 'Cajas de proyectiles', 19, 19, 4, 4),
      crate('c2', 'Cajas de proyectiles', 39, 22, 4, 4),
      ruin('torreta', 'Torreta de defensa', 43, 4, 6, 5, 'L_TOP_RIGHT', false),
    ],
    objectives: [
      obj('obj_home', 'Cápsula de abordaje', 5, 22, 'HOME_RED'),
      obj('obj_armeria', 'Armería', 20, 5.5, 'DIAMOND', 'armeria'),
      obj('obj_center', 'Nodo de mando', 30, 22, 'CENTER'),
      obj('obj_capilla', 'Capilla', 42.5, 37.5, 'DIAMOND', 'capilla'),
      obj('obj_enemy', 'Puente', 55, 22, 'HOME_BLUE'),
    ],
    zone: { P: 'M0 0H10V44H0Z', E: 'M50 0H60V44H50Z', lp: { x: 5, y: 42.5 }, le: { x: 55, y: 42.5 } },
    inZone: (x, _y, s) => (s === 'P' ? x <= 10 : x >= 50),
    zoneText: { P: 'cápsula de abordaje a babor: x ≤ 10', E: 'puente a estribor: x ≥ 50' },
  },
  // Escolta pesada y barcazas del tesoro: un muelle orbital con naves atracadas.
  'Muelle Orbital': {
    blurb: 'Una estación de atraque: lanzaderas amarradas, grúas y almacenes. Bajas desde la pasarela superior.',
    terrain: [
      crate('lanz1', 'Lanzadera atracada', 10, 18, 10, 4),
      crate('lanz2', 'Lanzadera atracada', 40, 12, 9, 4),
      wall('grua1', 'Brazo de grúa', 30, 2, 1.6, 9),
      wall('grua2', 'Brazo de grúa', 24, 38, 10, 1.6),
      ruin('almacen', 'Almacenes del muelle', 22, 24, 10, 8, 'L_BOTTOM_LEFT'),
      ruin('torre', 'Torre de control', 48, 20, 8, 6, 'L_TOP_RIGHT'),
      ruin('hangar', 'Hangar de carga', 4, 28, 8, 7, 'U_SHAPE'),
      crate('c1', 'Contenedores', 52, 32, 3.5, 4),
    ],
    objectives: [
      obj('obj_home', 'Pasarela superior', 18, 5, 'HOME_RED'),
      obj('obj_lanzadera', 'Lanzadera', 15, 25.5, 'DIAMOND'),
      obj('obj_center', 'Almacenes', 27, 28, 'CENTER', 'almacen'),
      obj('obj_torre', 'Torre de control', 52, 23, 'DIAMOND', 'torre'),
      obj('obj_enemy', 'Cámara del tesoro', 46, 38, 'HOME_BLUE'),
    ],
    zone: { P: 'M0 0H40V10H0Z', E: 'M36 30H60V44H36Z', lp: { x: 20, y: 2.5 }, le: { x: 48, y: 42.5 } },
    inZone: (x, y, s) => (s === 'P' ? x <= 40 && y <= 10 : x >= 36 && y >= 30),
    zoneText: { P: 'pasarela superior: x ≤ 40 e y ≤ 10', E: 'cámara del tesoro: x ≥ 36 e y ≥ 30' },
  },
  // Ciudades con baja guarnición: calles, manzanas en ruinas y un cuartel pequeño.
  'Distrito del Diezmo': {
    blurb: 'Un distrito colmena con poca guarnición: entras por el oeste y por las alcantarillas del sur; el cuartel está al noreste.',
    terrain: [
      ruin('b1', 'Torre de vox', 16, 4, 8, 6, 'L_TOP_LEFT'),
      ruin('b2', 'Manufactorum', 30, 4, 8, 6, 'L_TOP_RIGHT'),
      ruin('b3', 'Bloque de viviendas', 16, 16, 8, 6, 'L_BOTTOM_LEFT'),
      ruin('b5', 'Capilla del distrito', 44, 19, 7, 6, 'U_SHAPE'),
      ruin('b6', 'Bloque de viviendas', 16, 27, 8, 6, 'L_TOP_RIGHT'),
      ruin('b7', 'Mercado cubierto', 29, 28, 8, 6, 'L_BOTTOM_RIGHT'),
      ruin('b8', 'Almacén del Diezmo', 44, 30, 9, 7, 'L_BOTTOM_LEFT'),
      wall('bar1', 'Barricada imperial', 39, 11, 6, 1.5),
      wall('bar2', 'Barricada imperial', 42, 2, 1.5, 6),
      crate('c1', 'Carros de grano', 37, 22, 3, 3),
    ],
    objectives: [
      obj('obj_home', 'Alcantarillas', 6, 40, 'HOME_RED'),
      obj('obj_vox', 'Torre de vox', 20, 7, 'DIAMOND', 'b1'),
      obj('obj_center', 'Plaza del Diezmo', 33, 19, 'CENTER'),
      obj('obj_almacen', 'Almacén del Diezmo', 48.5, 33.5, 'DIAMOND', 'b8'),
      obj('obj_enemy', 'Cuartel', 53, 8, 'HOME_BLUE'),
    ],
    zone: { P: 'M0 0H12V36H36V44H0Z', E: 'M46 0H60V16H46Z', lp: { x: 6, y: 2.5 }, le: { x: 53, y: 14.5 } },
    inZone: (x, y, s) => (s === 'P' ? x <= 12 || (y >= 36 && x <= 36) : x >= 46 && y <= 16),
    zoneText: { P: 'oeste (x ≤ 12) y alcantarillas del sur (y ≥ 36 con x ≤ 36)', E: 'cuartel: x ≥ 46 e y ≤ 16' },
  },
  // Guarniciones fuertes: asedio a una muralla con tres brechas.
  'Muralla de la Colmena': {
    blurb: 'La muralla de una colmena con tres brechas abiertas por la artillería de Circe. Detrás, el bastión.',
    terrain: [
      wall('mu1', 'Muralla', 37, 0, 1.8, 8),
      wall('mu2', 'Muralla', 37, 13, 1.8, 10),
      wall('mu3', 'Muralla', 37, 28, 1.8, 9),
      wall('mu4', 'Muralla', 37, 41.5, 1.8, 2.5),
      ruin('r1', 'Escombros de la brecha', 18, 6, 8, 6, 'L_TOP_LEFT'),
      ruin('r2', 'Cráter de artillería', 22, 30, 8, 6, 'U_SHAPE', false),
      ruin('r3', 'Trinchera', 25, 17, 6, 4, 'OPEN', false),
      ruin('bastion', 'Bastión', 46, 3, 8, 7, 'L_TOP_RIGHT'),
      ruin('torre', 'Torre de defensa', 40, 17, 4, 6, 'L_BOTTOM_RIGHT'),
      ruin('barracones', 'Barracones', 46, 32, 8, 7, 'L_BOTTOM_RIGHT'),
    ],
    objectives: [
      obj('obj_home', 'Campamento de asedio', 7, 22, 'HOME_RED'),
      obj('obj_norte', 'Brecha norte', 33, 10.5, 'DIAMOND'),
      obj('obj_center', 'Puerta mayor', 33, 25.5, 'CENTER'),
      obj('obj_sur', 'Brecha sur', 33, 39, 'DIAMOND'),
      obj('obj_enemy', 'Bastión', 52, 22, 'HOME_BLUE'),
    ],
    zone: { P: 'M0 0H14V44H0Z', E: 'M44 0H60V44H44Z', lp: { x: 7, y: 42.5 }, le: { x: 52, y: 42.5 } },
    inZone: (x, _y, s) => (s === 'P' ? x <= 14 : x >= 44),
    zoneText: { P: 'campamento de asedio: x ≤ 14', E: 'tras la muralla: x ≥ 44' },
  },
  // El final: La Última Resistencia. Estás en el centro, en las ruinas de tu primer mundo libre, y la Cruzada Imperial
  // te rodea por todos los lados. No hay retaguardia: solo aguantar.
  'El Último Bastión': {
    blurb: 'Las ruinas de la asamblea de tu primer mundo libre. La Cruzada Imperial te rodea por los cuatro costados: no hay retirada posible. Aguanta hasta el final… y quizá no estés solo.',
    terrain: [
      ruin('asamblea', 'Salón de la asamblea', 27, 19.5, 6, 5, 'U_SHAPE'),
      ruin('b_no', 'Bastión noroeste', 19, 11, 6, 5, 'L_TOP_LEFT'),
      ruin('b_ne', 'Bastión noreste', 35, 11, 6, 5, 'L_TOP_RIGHT'),
      ruin('b_so', 'Bastión suroeste', 19, 28, 6, 5, 'L_BOTTOM_LEFT'),
      ruin('b_se', 'Bastión sureste', 35, 28, 6, 5, 'L_BOTTOM_RIGHT'),
      crate('barr_n', 'Barricada de chatarra', 28, 7, 4, 2.5),
      crate('barr_s', 'Barricada de chatarra', 28, 34.5, 4, 2.5),
      ruin('ext_1', 'Restos de la colmena', 3, 4, 8, 6, 'L_TOP_LEFT'),
      ruin('ext_2', 'Restos de la colmena', 49, 34, 8, 6, 'L_BOTTOM_RIGHT'),
      ruin('ext_3', 'Fábrica tomada', 4, 33, 7, 7, 'U_SHAPE', false),
      ruin('ext_4', 'Torre de vox caída', 50, 4, 7, 6, 'OPEN', false),
    ],
    objectives: [
      obj('obj_home', 'Asamblea', 30, 22, 'HOME_RED', 'asamblea'),
      obj('obj_norte', 'Puerta norte', 30, 10, 'DIAMOND'),
      obj('obj_center', 'Puerta oeste', 16.5, 22, 'CENTER'),
      obj('obj_sur', 'Puerta sur', 30, 34, 'DIAMOND'),
      obj('obj_enemy', 'Puerta este', 43.5, 22, 'HOME_BLUE'),
    ],
    zone: { P: 'M21 22A9 9 0 1 0 39 22A9 9 0 1 0 21 22Z', E: 'M0 0H60V44H0Z M11 22A19 19 0 1 0 49 22A19 19 0 1 0 11 22Z', lp: { x: 30, y: 32.5 }, le: { x: 52, y: 42.5 } },
    inZone: (x, y, s) => (s === 'P' ? Math.hypot(x - 30, y - 22) <= 9 : Math.hypot(x - 30, y - 22) >= 19),
    zoneText: { P: 'la asamblea: a 9" o menos del centro', E: 'el cerco: a 19" o más del centro, por todos los lados' },
  },
};

export const isCrusadeMap = (m: string): m is CrusadeMapName => m in CRUSADE_MAPS;
