// Mapas de la Cruzada: abordajes en navíos espaciales y asaltos a ciudades y murallas. NO son simétricos: el
// atacante (tú, a la izquierda) entra por una brecha y el defensor guarda su puente, su cuartel o su bastión.
// Medidas en pulgadas sobre la mesa horizontal de la app (60" × 44"). Los mamparos y las grúas (BAR) y los
// contenedores no se atraviesan; los compartimentos en ruinas dan cobertura y se cruzan a pie.
import type { ObjectiveMarker, RuinWallStyle, TerrainZone } from '../types/warhammer';
import { L } from '../i18n';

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
    blurb: L('Abordaje a un carguero imperial: entras por la esclusa de popa y te abres paso entre las bodegas hasta el puente.', 'Boarding an Imperial freighter: you enter through the stern airlock and fight your way through the holds to the bridge.'),
    terrain: [
      wall('m1a', L('Mamparo de popa', 'Stern bulkhead'), 19.2, 0, 1.6, 12),
      wall('m1b', L('Mamparo de popa', 'Stern bulkhead'), 19.2, 18, 1.6, 12),
      wall('m1c', L('Mamparo de popa', 'Stern bulkhead'), 19.2, 36, 1.6, 8),
      wall('m2a', L('Mamparo de proa', 'Bow bulkhead'), 38.2, 0, 1.6, 8),
      wall('m2b', L('Mamparo de proa', 'Bow bulkhead'), 38.2, 14, 1.6, 12),
      wall('m2c', L('Mamparo de proa', 'Bow bulkhead'), 38.2, 32, 1.6, 12),
      ruin('camarotes', L('Camarotes de la tripulación', 'Crew quarters'), 2, 2, 10, 8, 'L_TOP_LEFT'),
      crate('c1', L('Contenedores de diezmo', 'Tithe containers'), 23, 1, 4, 5),
      crate('c2', L('Contenedores de diezmo', 'Tithe containers'), 31, 15, 6, 3.5),
      crate('c3', L('Contenedores de diezmo', 'Tithe containers'), 24, 36, 4, 6),
      crate('c4', L('Cajas de munición', 'Ammo crates'), 13, 10, 4, 4),
      ruin('grua', L('Grúa de carga', 'Cargo crane'), 24, 24, 8, 6, 'L_BOTTOM_LEFT'),
      ruin('reactor', L('Sala del reactor', 'Reactor room'), 45, 31, 10, 8, 'U_SHAPE'),
      ruin('puente', L('Puente de mando', 'Command bridge'), 49, 5, 8, 6, 'L_TOP_RIGHT'),
    ],
    objectives: [
      obj('obj_home', L('Esclusa de abordaje', 'Boarding airlock'), 8, 36, 'HOME_RED'),
      obj('obj_babor', L('Bodega de babor', 'Port hold'), 31, 7, 'DIAMOND'),
      obj('obj_center', 'Bodega central', 28, 27, 'CENTER', 'grua'),
      obj('obj_reactor', 'Reactor', 50, 35, 'DIAMOND', 'reactor'),
      obj('obj_enemy', L('Puente de mando', 'Command bridge'), 53, 8, 'HOME_BLUE', 'puente'),
    ],
    zone: { P: 'M0 16H16V44H0Z', E: 'M44 0H60V28H44Z', lp: { x: 8, y: 42.5 }, le: { x: 52, y: 26.5 } },
    inZone: (x, y, s) => (s === 'P' ? x <= 16 && y >= 16 : x >= 44 && y <= 28),
    zoneText: { P: L('esclusa de popa: x ≤ 16 e y ≥ 16', 'stern airlock: x ≤ 16 and y ≥ 16'), E: L('puente y bodega de proa: x ≥ 44 e y ≤ 28', 'bridge and bow hold: x ≥ 44 and y ≤ 28') },
  },
  // Escolta media: los corredores de un crucero ligero, tres cubiertas paralelas.
  'Crucero de Escolta': {
    blurb: L('Tres cubiertas paralelas unidas por escotillas: quien domine los cruces domina el navío.', 'Three parallel decks joined by hatches: whoever holds the crossings holds the ship.'),
    terrain: [
      wall('w1', L('Mamparo de cubierta', 'Deck bulkhead'), 12, 13.2, 14, 1.6),
      wall('w2', L('Mamparo de cubierta', 'Deck bulkhead'), 32, 13.2, 16, 1.6),
      wall('w3', L('Mamparo de cubierta', 'Deck bulkhead'), 16, 29.2, 14, 1.6),
      wall('w4', L('Mamparo de cubierta', 'Deck bulkhead'), 36, 29.2, 12, 1.6),
      ruin('armeria', L('Armería', 'Armoury'), 16, 2.5, 8, 6, 'L_TOP_LEFT'),
      ruin('capilla', L('Capilla del Emperador', 'Chapel of the Emperor'), 38, 34, 9, 7, 'U_SHAPE'),
      crate('c1', L('Cajas de proyectiles', 'Shell crates'), 19, 19, 4, 4),
      crate('c2', L('Cajas de proyectiles', 'Shell crates'), 39, 22, 4, 4),
      ruin('torreta', L('Torreta de defensa', 'Defence turret'), 43, 4, 6, 5, 'L_TOP_RIGHT', false),
    ],
    objectives: [
      obj('obj_home', L('Cápsula de abordaje', 'Boarding pod'), 5, 22, 'HOME_RED'),
      obj('obj_armeria', L('Armería', 'Armoury'), 20, 5.5, 'DIAMOND', 'armeria'),
      obj('obj_center', L('Nodo de mando', 'Command node'), 30, 22, 'CENTER'),
      obj('obj_capilla', 'Capilla', 42.5, 37.5, 'DIAMOND', 'capilla'),
      obj('obj_enemy', 'Puente', 55, 22, 'HOME_BLUE'),
    ],
    zone: { P: 'M0 0H10V44H0Z', E: 'M50 0H60V44H50Z', lp: { x: 5, y: 42.5 }, le: { x: 55, y: 42.5 } },
    inZone: (x, _y, s) => (s === 'P' ? x <= 10 : x >= 50),
    zoneText: { P: L('cápsula de abordaje a babor: x ≤ 10', 'port boarding pod: x ≤ 10'), E: 'puente a estribor: x ≥ 50' },
  },
  // Escolta pesada y barcazas del tesoro: un muelle orbital con naves atracadas.
  'Muelle Orbital': {
    blurb: L('Una estación de atraque: lanzaderas amarradas, grúas y almacenes. Bajas desde la pasarela superior.', 'A docking station: moored shuttles, cranes and warehouses. You come down from the upper walkway.'),
    terrain: [
      crate('lanz1', 'Lanzadera atracada', 10, 18, 10, 4),
      crate('lanz2', 'Lanzadera atracada', 40, 12, 9, 4),
      wall('grua1', L('Brazo de grúa', 'Crane arm'), 30, 2, 1.6, 9),
      wall('grua2', L('Brazo de grúa', 'Crane arm'), 24, 38, 10, 1.6),
      ruin('almacen', L('Almacenes del muelle', 'Dock warehouses'), 22, 24, 10, 8, 'L_BOTTOM_LEFT'),
      ruin('torre', L('Torre de control', 'Control tower'), 48, 20, 8, 6, 'L_TOP_RIGHT'),
      ruin('hangar', L('Hangar de carga', 'Cargo hangar'), 4, 28, 8, 7, 'U_SHAPE'),
      crate('c1', 'Contenedores', 52, 32, 3.5, 4),
    ],
    objectives: [
      obj('obj_home', 'Pasarela superior', 18, 5, 'HOME_RED'),
      obj('obj_lanzadera', 'Lanzadera', 15, 25.5, 'DIAMOND'),
      obj('obj_center', 'Almacenes', 27, 28, 'CENTER', 'almacen'),
      obj('obj_torre', L('Torre de control', 'Control tower'), 52, 23, 'DIAMOND', 'torre'),
      obj('obj_enemy', L('Cámara del tesoro', 'Treasure vault'), 46, 38, 'HOME_BLUE'),
    ],
    zone: { P: 'M0 0H40V10H0Z', E: 'M36 30H60V44H36Z', lp: { x: 20, y: 2.5 }, le: { x: 48, y: 42.5 } },
    inZone: (x, y, s) => (s === 'P' ? x <= 40 && y <= 10 : x >= 36 && y >= 30),
    zoneText: { P: L('pasarela superior: x ≤ 40 e y ≤ 10', 'upper walkway: x ≤ 40 and y ≤ 10'), E: L('cámara del tesoro: x ≥ 36 e y ≥ 30', 'treasure vault: x ≥ 36 and y ≥ 30') },
  },
  // Ciudades con baja guarnición: calles, manzanas en ruinas y un cuartel pequeño.
  'Distrito del Diezmo': {
    blurb: L('Un distrito colmena con poca guarnición: entras por el oeste y por las alcantarillas del sur; el cuartel está al noreste.', 'A lightly garrisoned hive district: you come in from the west and through the southern sewers; the barracks are to the north-east.'),
    terrain: [
      ruin('b1', L('Torre de vox', 'Vox tower'), 16, 4, 8, 6, 'L_TOP_LEFT'),
      ruin('b2', 'Manufactorum', 30, 4, 8, 6, 'L_TOP_RIGHT'),
      ruin('b3', L('Bloque de viviendas', 'Hab block'), 16, 16, 8, 6, 'L_BOTTOM_LEFT'),
      ruin('b5', L('Capilla del distrito', 'District chapel'), 44, 19, 7, 6, 'U_SHAPE'),
      ruin('b6', L('Bloque de viviendas', 'Hab block'), 16, 27, 8, 6, 'L_TOP_RIGHT'),
      ruin('b7', 'Mercado cubierto', 29, 28, 8, 6, 'L_BOTTOM_RIGHT'),
      ruin('b8', L('Almacén del Diezmo', 'Tithe warehouse'), 44, 30, 9, 7, 'L_BOTTOM_LEFT'),
      wall('bar1', 'Barricada imperial', 39, 11, 6, 1.5),
      wall('bar2', 'Barricada imperial', 42, 2, 1.5, 6),
      crate('c1', L('Carros de grano', 'Grain carts'), 37, 22, 3, 3),
    ],
    objectives: [
      obj('obj_home', 'Alcantarillas', 6, 40, 'HOME_RED'),
      obj('obj_vox', L('Torre de vox', 'Vox tower'), 20, 7, 'DIAMOND', 'b1'),
      obj('obj_center', L('Plaza del Diezmo', 'Tithe Square'), 33, 19, 'CENTER'),
      obj('obj_almacen', L('Almacén del Diezmo', 'Tithe warehouse'), 48.5, 33.5, 'DIAMOND', 'b8'),
      obj('obj_enemy', 'Cuartel', 53, 8, 'HOME_BLUE'),
    ],
    zone: { P: 'M0 0H12V36H36V44H0Z', E: 'M46 0H60V16H46Z', lp: { x: 6, y: 2.5 }, le: { x: 53, y: 14.5 } },
    inZone: (x, y, s) => (s === 'P' ? x <= 12 || (y >= 36 && x <= 36) : x >= 46 && y <= 16),
    zoneText: { P: L('oeste (x ≤ 12) y alcantarillas del sur (y ≥ 36 con x ≤ 36)', 'west (x ≤ 12) and southern sewers (y ≥ 36 with x ≤ 36)'), E: L('cuartel: x ≥ 46 e y ≤ 16', 'barracks: x ≥ 46 and y ≤ 16') },
  },
  // Guarniciones fuertes: asedio a una muralla con tres brechas.
  'Muralla de la Colmena': {
    blurb: L('La muralla de una colmena con tres brechas abiertas por la artillería de Circe. Detrás, el bastión.', 'A hive wall with three breaches blasted open by Circe\'s artillery. Behind it, the bastion.'),
    terrain: [
      wall('mu1', 'Muralla', 37, 0, 1.8, 8),
      wall('mu2', 'Muralla', 37, 13, 1.8, 10),
      wall('mu3', 'Muralla', 37, 28, 1.8, 9),
      wall('mu4', 'Muralla', 37, 41.5, 1.8, 2.5),
      ruin('r1', L('Escombros de la brecha', 'Breach rubble'), 18, 6, 8, 6, 'L_TOP_LEFT'),
      ruin('r2', L('Cráter de artillería', 'Artillery crater'), 22, 30, 8, 6, 'U_SHAPE', false),
      ruin('r3', 'Trinchera', 25, 17, 6, 4, 'OPEN', false),
      ruin('bastion', L('Bastión', 'Bastion'), 46, 3, 8, 7, 'L_TOP_RIGHT'),
      ruin('torre', L('Torre de defensa', 'Defence tower'), 40, 17, 4, 6, 'L_BOTTOM_RIGHT'),
      ruin('barracones', 'Barracones', 46, 32, 8, 7, 'L_BOTTOM_RIGHT'),
    ],
    objectives: [
      obj('obj_home', L('Campamento de asedio', 'Siege camp'), 7, 22, 'HOME_RED'),
      obj('obj_norte', 'Brecha norte', 33, 10.5, 'DIAMOND'),
      obj('obj_center', 'Puerta mayor', 33, 25.5, 'CENTER'),
      obj('obj_sur', 'Brecha sur', 33, 39, 'DIAMOND'),
      obj('obj_enemy', L('Bastión', 'Bastion'), 52, 22, 'HOME_BLUE'),
    ],
    zone: { P: 'M0 0H14V44H0Z', E: 'M44 0H60V44H44Z', lp: { x: 7, y: 42.5 }, le: { x: 52, y: 42.5 } },
    inZone: (x, _y, s) => (s === 'P' ? x <= 14 : x >= 44),
    zoneText: { P: L('campamento de asedio: x ≤ 14', 'siege camp: x ≤ 14'), E: L('tras la muralla: x ≥ 44', 'behind the wall: x ≥ 44') },
  },
  // Defensa rodeada: estás en el centro, en unas ruinas, y el enemigo te rodea por todos los lados. No hay retaguardia.
  'El Último Bastión': {
    blurb: L('Las ruinas de la asamblea de un mundo libre. El enemigo te rodea por los cuatro costados: no hay retirada posible.', 'The ruins of a free world\'s assembly. The enemy surrounds you on all four sides: there is no retreat.'),
    terrain: [
      ruin('asamblea', L('Salón de la asamblea', 'Assembly hall'), 27, 19.5, 6, 5, 'U_SHAPE'),
      ruin('b_no', L('Bastión noroeste', 'North-west bastion'), 19, 11, 6, 5, 'L_TOP_LEFT'),
      ruin('b_ne', L('Bastión noreste', 'North-east bastion'), 35, 11, 6, 5, 'L_TOP_RIGHT'),
      ruin('b_so', L('Bastión suroeste', 'South-west bastion'), 19, 28, 6, 5, 'L_BOTTOM_LEFT'),
      ruin('b_se', L('Bastión sureste', 'South-east bastion'), 35, 28, 6, 5, 'L_BOTTOM_RIGHT'),
      crate('barr_n', L('Barricada de chatarra', 'Scrap barricade'), 28, 7, 4, 2.5),
      crate('barr_s', L('Barricada de chatarra', 'Scrap barricade'), 28, 34.5, 4, 2.5),
      ruin('ext_1', L('Restos de la colmena', 'Hive remains'), 3, 4, 8, 6, 'L_TOP_LEFT'),
      ruin('ext_2', L('Restos de la colmena', 'Hive remains'), 49, 34, 8, 6, 'L_BOTTOM_RIGHT'),
      ruin('ext_3', L('Fábrica tomada', 'Seized factory'), 4, 33, 7, 7, 'U_SHAPE', false),
      ruin('ext_4', L('Torre de vox caída', 'Fallen vox tower'), 50, 4, 7, 6, 'OPEN', false),
    ],
    objectives: [
      obj('obj_home', 'Asamblea', 30, 22, 'HOME_RED', 'asamblea'),
      obj('obj_norte', 'Puerta norte', 30, 10, 'DIAMOND'),
      obj('obj_center', 'Puerta oeste', 16.5, 22, 'CENTER'),
      obj('obj_sur', 'Puerta sur', 30, 34, 'DIAMOND'),
      obj('obj_enemy', L('Puerta este', 'East gate'), 43.5, 22, 'HOME_BLUE'),
    ],
    zone: { P: 'M21 22A9 9 0 1 0 39 22A9 9 0 1 0 21 22Z', E: 'M0 0H60V44H0Z M11 22A19 19 0 1 0 49 22A19 19 0 1 0 11 22Z', lp: { x: 30, y: 32.5 }, le: { x: 52, y: 42.5 } },
    inZone: (x, y, s) => (s === 'P' ? Math.hypot(x - 30, y - 22) <= 9 : Math.hypot(x - 30, y - 22) >= 19),
    zoneText: { P: L('la asamblea: a 9" o menos del centro', 'the assembly: within 9" of the centre'), E: L('el cerco: a 19" o más del centro, por todos los lados', 'the siege ring: 19" or more from the centre, on every side') },
  },
};

export const isCrusadeMap = (m: string): m is CrusadeMapName => m in CRUSADE_MAPS;
