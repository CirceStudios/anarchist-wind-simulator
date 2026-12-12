// Mapas oficiales trazados a partir de las imágenes de /assets.
//
// Las medidas están en pulgadas y en la orientación VERTICAL de las imágenes
// (44" de ancho × 60" de alto, rojo arriba / a la izquierda). Cada pieza se da por
// su centro (cx, cy), su tamaño (w × h) y su giro en grados (a).
// Todos los mapas son simétricos respecto al centro (22, 30): cada pieza tiene su
// gemela en (44 - cx, 60 - cy), lo que sirvió para comprobar las medidas.
//
// Luego se convierten a la mesa horizontal de la app (60" × 44"):
//  - Hammer and Anvil: giro de 90° (rojo a la izquierda).
//  - Dawn of War: giro de 90° (rojo arriba).
//  - Search and Destroy y Crucible of Battle: reflejo en diagonal. Con un giro el
//    rojo no quedaría arriba a la izquierda, que es donde el motor de la app pone
//    tu zona; por eso estos dos mapas se ven como la imagen en espejo del oficial.
import { DeploymentMapType, ObjectiveMarker, RuinWallStyle, TerrainZone } from '../types/warhammer';
import { CRUSADE_MAPS, isCrusadeMap } from './crusadeMaps';
import { L } from '../i18n';

type Corner = 'L_TOP_LEFT' | 'L_TOP_RIGHT' | 'L_BOTTOM_LEFT' | 'L_BOTTOM_RIGHT';

interface Piece {
  id: string;
  name: string;
  c: [number, number];
  w: number;
  h: number;
  a?: number;
  style: RuinWallStyle;
  size: TerrainZone['sizeCategory'];
  los?: boolean;
  split?: boolean;
  outline?: [number, number][];
}

interface Obj {
  id: string;
  label: string;
  p: [number, number];
  kind: NonNullable<ObjectiveMarker['kind']>;
  linked?: string;
}

interface PortraitMap {
  orient: 'ccw' | 'cw' | 'mirror';
  pieces: Piece[];
  objectives: Obj[];
}

// Pieza gemela (simetría central) con el estilo de muros girado 180°.
const OPP: Record<string, RuinWallStyle> = {
  L_TOP_LEFT: 'L_BOTTOM_RIGHT',
  L_BOTTOM_RIGHT: 'L_TOP_LEFT',
  L_TOP_RIGHT: 'L_BOTTOM_LEFT',
  L_BOTTOM_LEFT: 'L_TOP_RIGHT',
};
function twin(p: Piece, id: string, name: string): Piece {
  return {
    ...p,
    id,
    name,
    c: [44 - p.c[0], 60 - p.c[1]],
    style: OPP[p.style] ?? p.style,
    outline: p.outline?.map(([x, y]) => [44 - x, 60 - y]),
  };
}
function twinObj(o: Obj, id: string, label: string, kind = o.kind, linked?: string): Obj {
  return { id, label, p: [44 - o.p[0], 60 - o.p[1]], kind, linked };
}
const rect = (x: number, y: number, w: number, h: number): Pick<Piece, 'c' | 'w' | 'h'> => ({
  c: [x + w / 2, y + h / 2],
  w,
  h,
});

// ─────────── Hammer and Anvil (assets/mapa_hammer-and-anvil.jpeg) ───────────
const HA_HOME: Piece = { id: 'r_home_red', name: 'Ruina base roja 12"×6"', ...rect(13, 10.4, 12, 6.6), style: 'L_BOTTOM_LEFT', size: '12x6', los: true };
const HA_DIAMOND: Piece = { id: 'r_obj_a', name: L('Ruina objetivo 12"×6"', 'Objective ruin 12"×6"'), ...rect(32, 19.2, 12, 6.6), style: 'L_BOTTOM_LEFT', size: '12x6', los: true };
const HA_SMALL: Piece = { id: 'r_small_a', name: L('Ruina pequeña 6"×4"', 'Small ruin 6"×4"'), ...rect(0, 19.6, 6.4, 4.4), style: 'L_TOP_LEFT', size: '6x4' };
const HA_CONT: Piece = { id: 'c_a', name: 'Contenedores', ...rect(6.2, 23.6, 4, 6.2), style: 'CONTAINER', size: '6x4', los: true };
const HA_BAR: Piece = { id: 'b_long_a', name: 'Barricada 10"', ...rect(27, 12.2, 10, 2.5), style: 'BAR_H', size: '10x3' };
const HA_WALL: Piece = { id: 'w_a', name: 'Muro 7"', ...rect(4.8, 9.7, 2.3, 7.4), style: 'BAR_V', size: '10x3', los: true };
const HA_BAR_S: Piece = { id: 'b_short_a', name: 'Barricada 6"', ...rect(7, 17, 6, 2.2), style: 'BAR_H', size: '6x4' };
const HA_RED: Obj = { id: 'obj_home', label: 'Base Aliada', p: [19, 12.6], kind: 'HOME_RED', linked: 'r_home_red' };
const HA_DIA: Obj = { id: 'obj_diamond_a', label: L('Objetivo Flanco', 'Flank Objective'), p: [37.7, 22.3], kind: 'DIAMOND', linked: 'r_obj_a' };

const HAMMER_AND_ANVIL: PortraitMap = {
  orient: 'ccw',
  pieces: [
    HA_HOME,
    twin(HA_HOME, 'r_home_blue', 'Ruina base azul 12"×6"'),
    HA_DIAMOND,
    twin(HA_DIAMOND, 'r_obj_b', L('Ruina objetivo 12"×6"', 'Objective ruin 12"×6"')),
    { id: 'r_center', name: 'Ruina central', c: [22, 30], w: 11.6, h: 10.4, style: 'L_TOP_LEFT', size: '10x10', los: true, split: true },
    HA_SMALL,
    twin(HA_SMALL, 'r_small_b', L('Ruina pequeña 6"×4"', 'Small ruin 6"×4"')),
    HA_CONT,
    twin(HA_CONT, 'c_b', 'Contenedores'),
    HA_BAR,
    twin(HA_BAR, 'b_long_b', 'Barricada 10"'),
    HA_WALL,
    twin(HA_WALL, 'w_b', 'Muro 7"'),
    HA_BAR_S,
    twin(HA_BAR_S, 'b_short_b', 'Barricada 6"'),
  ],
  objectives: [
    HA_RED,
    twinObj(HA_RED, 'obj_enemy', L('Base Enemiga', 'Enemy Base'), 'HOME_BLUE', 'r_home_blue'),
    { id: 'obj_center', label: 'Nexo Central', p: [22, 30], kind: 'CENTER', linked: 'r_center' },
    HA_DIA,
    twinObj(HA_DIA, 'obj_diamond_b', L('Objetivo Flanco', 'Flank Objective'), 'DIAMOND', 'r_obj_b'),
  ],
};

// ─────────── Search and Destroy (assets/mapa_search-and-destroy.jpeg) ───────────
const SD_HOME: Piece = { id: 'r_home_red', name: 'Ruina base roja 12"×6"', ...rect(5, 5, 7, 11.5), style: 'L_BOTTOM_RIGHT', size: '12x6', los: true };
const SD_DIAMOND: Piece = { id: 'r_obj_a', name: L('Ruina objetivo 12"×6"', 'Objective ruin 12"×6"'), ...rect(28, 7, 12, 6.8), style: 'L_BOTTOM_LEFT', size: '12x6', los: true };
const SD_CONT: Piece = { id: 'c_a', name: 'Contenedores', ...rect(16, 15.1, 6.2, 3.9), style: 'CONTAINER', size: '6x4', los: true };
const SD_BAR: Piece = { id: 'b_short_a', name: 'Barricada 6"', ...rect(22.1, 9.1, 1.9, 5.6), style: 'BAR_V', size: '6x4' };
const SD_WALL: Piece = { id: 'w_a', name: 'Muro 7"', ...rect(10.2, 18.7, 1.9, 7.5), style: 'BAR_V', size: '10x3', los: true };
const SD_SMALL: Piece = { id: 'r_small_a', name: L('Ruina pequeña 6"×4"', 'Small ruin 6"×4"'), ...rect(4.1, 26, 6, 4), style: 'L_TOP_LEFT', size: '6x4' };
const SD_ANGLED: Piece = { id: 'b_long_a', name: L('Barricada 10" en diagonal', '10" diagonal barricade'), c: [34.6, 23.4], w: 10.5, h: 2.6, a: -42, style: 'BAR_H', size: '10x3' };
const SD_RED: Obj = { id: 'obj_home', label: 'Base Aliada', p: [8.5, 9.6], kind: 'HOME_RED', linked: 'r_home_red' };
const SD_DIA: Obj = { id: 'obj_diamond_a', label: L('Objetivo Flanco', 'Flank Objective'), p: [34.4, 10], kind: 'DIAMOND', linked: 'r_obj_a' };

const SEARCH_AND_DESTROY: PortraitMap = {
  orient: 'mirror',
  pieces: [
    SD_HOME,
    twin(SD_HOME, 'r_home_blue', 'Ruina base azul 12"×6"'),
    SD_DIAMOND,
    twin(SD_DIAMOND, 'r_obj_b', L('Ruina objetivo 12"×6"', 'Objective ruin 12"×6"')),
    { id: 'r_center', name: 'Ruina central', c: [22, 30], w: 10, h: 11.5, style: 'L_TOP_LEFT', size: '10x10', los: true, split: true },
    SD_CONT,
    twin(SD_CONT, 'c_b', 'Contenedores'),
    SD_BAR,
    twin(SD_BAR, 'b_short_b', 'Barricada 6"'),
    SD_WALL,
    twin(SD_WALL, 'w_b', 'Muro 7"'),
    SD_SMALL,
    twin(SD_SMALL, 'r_small_b', L('Ruina pequeña 6"×4"', 'Small ruin 6"×4"')),
    SD_ANGLED,
    twin(SD_ANGLED, 'b_long_b', L('Barricada 10" en diagonal', '10" diagonal barricade')),
  ],
  objectives: [
    SD_RED,
    twinObj(SD_RED, 'obj_enemy', L('Base Enemiga', 'Enemy Base'), 'HOME_BLUE', 'r_home_blue'),
    { id: 'obj_center', label: 'Nexo Central', p: [22, 30], kind: 'CENTER', linked: 'r_center' },
    SD_DIA,
    twinObj(SD_DIA, 'obj_diamond_b', L('Objetivo Flanco', 'Flank Objective'), 'DIAMOND', 'r_obj_b'),
  ],
};

// ─────────── Dawn of War (assets/mapa_dawn-of-war.jpeg) ───────────
const DW_HOME: Piece = { id: 'r_home_red', name: 'Ruina base roja 12"×6"', ...rect(3, 16, 7, 11.5), style: 'L_BOTTOM_RIGHT', size: '12x6', los: true };
const DW_DIAMOND: Piece = { id: 'r_obj_a', name: L('Ruina objetivo 12"×6"', 'Objective ruin 12"×6"'), ...rect(23, 4, 7, 11.5), style: 'L_TOP_LEFT', size: '12x6', los: true };
const DW_CENTER: Piece = {
  id: 'r_center_a',
  name: 'Ruina central (trapecio)',
  c: [22, 25],
  w: 13,
  h: 5.5,
  a: -14,
  style: 'L_TOP_RIGHT',
  size: '12x6',
  los: true,
  outline: [
    [15, 25],
    [25.9, 20.9],
    [29.1, 28.2],
    [15.9, 26.7],
  ],
};
const DW_BAR: Piece = { id: 'b_short_a', name: L('Barricada 6" en diagonal', '6" diagonal barricade'), c: [15.4, 7.9], w: 6, h: 2, a: 50, style: 'BAR_H', size: '6x4' };
const DW_CONT: Piece = { id: 'c_a', name: 'Contenedores', c: [14.75, 13.4], w: 6, h: 4, a: -36, style: 'CONTAINER', size: '6x4', los: true };
const DW_SMALL: Piece = { id: 'r_small_a', name: L('Ruina pequeña 6"×4"', 'Small ruin 6"×4"'), c: [37.7, 8.5], w: 6, h: 4, a: -50, style: 'L_TOP_RIGHT', size: '6x4' };
const DW_WALL: Piece = { id: 'w_a', name: 'Muro 7"', c: [37.35, 15.8], w: 7.6, h: 1.8, a: 64, style: 'BAR_H', size: '10x3', los: true };
const DW_LONG: Piece = { id: 'b_long_a', name: L('Barricada 9" en diagonal', '9" diagonal barricade'), c: [34.6, 26.05], w: 9, h: 2.2, a: -58, style: 'BAR_H', size: '10x3' };
const DW_RED: Obj = { id: 'obj_home', label: 'Base Aliada', p: [6.1, 22], kind: 'HOME_RED', linked: 'r_home_red' };
const DW_DIA: Obj = { id: 'obj_diamond_a', label: L('Objetivo Flanco', 'Flank Objective'), p: [26.1, 11.1], kind: 'DIAMOND', linked: 'r_obj_a' };
const DW_MID: Obj = { id: 'obj_center_a', label: 'Nexo Central A', p: [21.6, 25.4], kind: 'CENTER', linked: 'r_center_a' };

const DAWN_OF_WAR: PortraitMap = {
  orient: 'cw',
  pieces: [
    DW_HOME,
    twin(DW_HOME, 'r_home_blue', 'Ruina base azul 12"×6"'),
    DW_DIAMOND,
    twin(DW_DIAMOND, 'r_obj_b', L('Ruina objetivo 12"×6"', 'Objective ruin 12"×6"')),
    DW_CENTER,
    twin(DW_CENTER, 'r_center_b', 'Ruina central (trapecio)'),
    DW_BAR,
    twin(DW_BAR, 'b_short_b', L('Barricada 6" en diagonal', '6" diagonal barricade')),
    DW_CONT,
    twin(DW_CONT, 'c_b', 'Contenedores'),
    DW_SMALL,
    twin(DW_SMALL, 'r_small_b', L('Ruina pequeña 6"×4"', 'Small ruin 6"×4"')),
    DW_WALL,
    twin(DW_WALL, 'w_b', 'Muro 7"'),
    DW_LONG,
    twin(DW_LONG, 'b_long_b', L('Barricada 9" en diagonal', '9" diagonal barricade')),
  ],
  objectives: [
    DW_RED,
    twinObj(DW_RED, 'obj_enemy', L('Base Enemiga', 'Enemy Base'), 'HOME_BLUE', 'r_home_blue'),
    DW_DIA,
    twinObj(DW_DIA, 'obj_diamond_b', L('Objetivo Flanco', 'Flank Objective'), 'DIAMOND', 'r_obj_b'),
    DW_MID,
    twinObj(DW_MID, 'obj_center_b', 'Nexo Central B', 'CENTER', 'r_center_b'),
  ],
};

// ─────────── Crucible of Battle (assets/mapa_crucible-of-battle.jpeg) ───────────
const CB_HOME: Piece = { id: 'r_home_red', name: 'Ruina base roja 12"×6"', ...rect(5, 5, 12, 7), style: 'L_BOTTOM_RIGHT', size: '12x6', los: true };
const CB_DIAMOND: Piece = { id: 'r_obj_a', name: L('Ruina objetivo 12"×6"', 'Objective ruin 12"×6"'), c: [34.1, 15.1], w: 11.5, h: 6.8, a: -34, style: 'L_TOP_RIGHT', size: '12x6', los: true };
const CB_CENTER: Piece = {
  id: 'r_center_a',
  name: 'Ruina central (trapecio)',
  c: [20.5, 24.3],
  w: 12.5,
  h: 5,
  a: -18,
  style: 'L_TOP_RIGHT',
  size: '12x6',
  los: true,
  outline: [
    [14.2, 24.8],
    [26, 18.9],
    [26, 26.9],
    [14.2, 26.9],
  ],
};
const CB_BAR: Piece = { id: 'b_long_a', name: L('Barricada 10" en diagonal', '10" diagonal barricade'), c: [23.8, 10.75], w: 11, h: 2.6, a: -33, style: 'BAR_H', size: '10x3' };
const CB_WALL: Piece = { id: 'w_a', name: 'Muro 7"', c: [14.2, 18.8], w: 7.5, h: 1.8, a: -40, style: 'BAR_H', size: '10x3', los: true };
const CB_SMALL: Piece = { id: 'r_small_a', name: L('Ruina pequeña 6"×4"', 'Small ruin 6"×4"'), c: [8.3, 21.9], w: 6, h: 4, a: -38, style: 'L_BOTTOM_LEFT', size: '6x4' };
const CB_BAR_S: Piece = { id: 'b_short_a', name: 'Barricada 6"', ...rect(34.1, 24, 6, 2), style: 'BAR_H', size: '6x4' };
const CB_CONT: Piece = { id: 'c_a', name: 'Contenedores', ...rect(32.1, 26.1, 3.9, 6.1), style: 'CONTAINER', size: '6x4', los: true };
const CB_RED: Obj = { id: 'obj_home', label: 'Base Aliada', p: [11.2, 8.2], kind: 'HOME_RED', linked: 'r_home_red' };
const CB_DIA: Obj = { id: 'obj_diamond_a', label: L('Objetivo Flanco', 'Flank Objective'), p: [35.2, 14.4], kind: 'DIAMOND', linked: 'r_obj_a' };
const CB_MID: Obj = { id: 'obj_center_a', label: 'Nexo Central A', p: [19.9, 24.7], kind: 'CENTER', linked: 'r_center_a' };

const CRUCIBLE_OF_BATTLE: PortraitMap = {
  orient: 'mirror',
  pieces: [
    CB_HOME,
    twin(CB_HOME, 'r_home_blue', 'Ruina base azul 12"×6"'),
    CB_DIAMOND,
    twin(CB_DIAMOND, 'r_obj_b', L('Ruina objetivo 12"×6"', 'Objective ruin 12"×6"')),
    CB_CENTER,
    twin(CB_CENTER, 'r_center_b', 'Ruina central (trapecio)'),
    CB_BAR,
    twin(CB_BAR, 'b_long_b', L('Barricada 10" en diagonal', '10" diagonal barricade')),
    CB_WALL,
    twin(CB_WALL, 'w_b', 'Muro 7"'),
    CB_SMALL,
    twin(CB_SMALL, 'r_small_b', L('Ruina pequeña 6"×4"', 'Small ruin 6"×4"')),
    CB_BAR_S,
    twin(CB_BAR_S, 'b_short_b', 'Barricada 6"'),
    CB_CONT,
    twin(CB_CONT, 'c_b', 'Contenedores'),
  ],
  objectives: [
    CB_RED,
    twinObj(CB_RED, 'obj_enemy', L('Base Enemiga', 'Enemy Base'), 'HOME_BLUE', 'r_home_blue'),
    CB_DIA,
    twinObj(CB_DIA, 'obj_diamond_b', L('Objetivo Flanco', 'Flank Objective'), 'DIAMOND', 'r_obj_b'),
    CB_MID,
    twinObj(CB_MID, 'obj_center_b', 'Nexo Central B', 'CENTER', 'r_center_b'),
  ],
};

// ─────────── Conversión vertical → mesa horizontal 60" × 44" ───────────
const CORNER_MAP: Record<PortraitMap['orient'], Record<Corner, Corner>> = {
  // giro antihorario: arriba→izquierda, izquierda→abajo
  ccw: { L_TOP_LEFT: 'L_BOTTOM_LEFT', L_TOP_RIGHT: 'L_TOP_LEFT', L_BOTTOM_LEFT: 'L_BOTTOM_RIGHT', L_BOTTOM_RIGHT: 'L_TOP_RIGHT' },
  // giro horario: arriba→derecha, izquierda→arriba
  cw: { L_TOP_LEFT: 'L_TOP_RIGHT', L_TOP_RIGHT: 'L_BOTTOM_RIGHT', L_BOTTOM_LEFT: 'L_TOP_LEFT', L_BOTTOM_RIGHT: 'L_BOTTOM_LEFT' },
  // reflejo en la diagonal: arriba↔izquierda
  mirror: { L_TOP_LEFT: 'L_TOP_LEFT', L_TOP_RIGHT: 'L_BOTTOM_LEFT', L_BOTTOM_LEFT: 'L_TOP_RIGHT', L_BOTTOM_RIGHT: 'L_BOTTOM_RIGHT' },
};

function point(o: PortraitMap['orient'], [px, py]: [number, number]): { x: number; y: number } {
  const r = (v: number) => Number(v.toFixed(2));
  if (o === 'ccw') return { x: r(py), y: r(44 - px) };
  if (o === 'cw') return { x: r(60 - py), y: r(px) };
  return { x: r(py), y: r(px) };
}

function style(o: PortraitMap['orient'], s: RuinWallStyle): RuinWallStyle {
  if (s === 'BAR_H') return 'BAR_V';
  if (s === 'BAR_V') return 'BAR_H';
  if (s in CORNER_MAP[o]) return CORNER_MAP[o][s as Corner];
  return s;
}

function toLandscape(m: PortraitMap): { terrain: TerrainZone[]; objectives: ObjectiveMarker[] } {
  const terrain = m.pieces.map((p): TerrainZone => {
    const c = point(m.orient, p.c);
    // En los tres casos el ancho y el alto se intercambian.
    const width = p.h;
    const height = p.w;
    // Un giro conserva el ángulo de la pieza; un reflejo lo invierte.
    const angle = p.a ? (m.orient === 'mirror' ? -p.a : p.a) : undefined;
    // BAR_* en piezas giradas: el muro sigue el lado largo de la pieza.
    const s = p.a && (p.style === 'BAR_H' || p.style === 'BAR_V') ? (width >= height ? 'BAR_H' : 'BAR_V') : style(m.orient, p.style);
    return {
      id: p.id,
      name: p.name,
      sizeCategory: p.size,
      x: Number((c.x - width / 2).toFixed(2)),
      y: Number((c.y - height / 2).toFixed(2)),
      width,
      height,
      angleDeg: angle,
      losBlocked: p.los,
      splitDiagonal: p.split,
      providesCover: true,
      wallStyle: s,
      outline: p.outline?.map((q) => point(m.orient, q)),
    };
  });
  const objectives = m.objectives.map((o): ObjectiveMarker => {
    const c = point(m.orient, o.p);
    return { id: o.id, label: o.label, x: c.x, y: c.y, radiusInches: 3.79, kind: o.kind, linkedTerrainId: o.linked };
  });
  return { terrain, objectives };
}

const MAPS: Partial<Record<DeploymentMapType, PortraitMap>> = {
  'Hammer and Anvil': HAMMER_AND_ANVIL,
  'Sweeping Engagement': HAMMER_AND_ANVIL,
  'Dawn of War': DAWN_OF_WAR,
  'Search and Destroy': SEARCH_AND_DESTROY,
  'Crucible of Battle': CRUCIBLE_OF_BATTLE,
};

export function officialTerrain(map: DeploymentMapType, w = 60): TerrainZone[] {
  if (isCrusadeMap(map)) return CRUSADE_MAPS[map].terrain.map((t) => ({ ...t }));
  const base = toLandscape(MAPS[map] ?? HAMMER_AND_ANVIL);
  return w === 60 ? base.terrain : onslaught(base.terrain, base.objectives, w);
}

export function officialObjectives(map: DeploymentMapType, w = 60): ObjectiveMarker[] {
  if (isCrusadeMap(map)) return CRUSADE_MAPS[map].objectives.map((o) => ({ ...o }));
  const base = toLandscape(MAPS[map] ?? HAMMER_AND_ANVIL).objectives;
  const r = (v: number) => Number(v.toFixed(2));
  return w === 60 ? base : base.map((o) => ({ ...o, x: r((o.x * w) / 60) }));
}

/**
 * 📏 Onslaught (3000 pts): mesa de 90"×44". El reglamento cambia el tamaño de la mesa; las zonas, los objetivos y
 * las piezas del mapa de 60" se estiran a lo largo (×1,5: las distancias entre zonas y objetivos crecen en la misma
 * proporción) y las piezas conservan su tamaño. El hueco que queda se rellena con ruinas por parejas simétricas
 * respecto al centro (como los mapas oficiales), lejos de objetivos y de otras piezas.
 */
function onslaught(terrain: TerrainZone[], objs: ObjectiveMarker[], w: number): TerrainZone[] {
  const k = w / 60;
  const r = (v: number) => Number(v.toFixed(2));
  const out = terrain.map((t) => {
    const cx = t.x + t.width / 2;
    const dx = cx * k - cx;
    return { ...t, x: r(t.x + dx), ...(t.outline ? { outline: t.outline.map((p) => ({ x: r(p.x + dx), y: p.y })) } : {}) };
  });
  const box = (t: TerrainZone) => ({ x0: Math.min(t.x, ...(t.outline ?? []).map((p) => p.x)), x1: Math.max(t.x + t.width, ...(t.outline ?? []).map((p) => p.x)), y0: Math.min(t.y, ...(t.outline ?? []).map((p) => p.y)), y1: Math.max(t.y + t.height, ...(t.outline ?? []).map((p) => p.y)) });
  const libre = (c: TerrainZone) => {
    const a = box(c);
    if (objs.some((o) => {
      const ox = (o.x * w) / 60;
      return ox > a.x0 - 5 && ox < a.x1 + 5 && o.y > a.y0 - 5 && o.y < a.y1 + 5;
    })) return false;
    return out.every((t) => {
      const b = box(t);
      return a.x1 + 2.5 < b.x0 || b.x1 + 2.5 < a.x0 || a.y1 + 2.5 < b.y0 || b.y1 + 2.5 < a.y0;
    });
  };
  const C = { x: w / 2, y: 22 };
  const pieza = (n: number, cx: number, cy: number, horiz: boolean, wall: TerrainZone['wallStyle']): TerrainZone => {
    const [ww, hh] = horiz ? [10, 5] : [5, 10];
    return { id: `onslaught_${n}`, name: `Ruina de Onslaught ${n}`, sizeCategory: '10x5', x: r(cx - ww / 2), y: r(cy - hh / 2), width: ww, height: hh, losBlocked: true, providesCover: true, wallStyle: wall } as TerrainZone;
  };
  // candidatos en una rejilla de la mitad oeste (cada uno con su gemelo girado 180° alrededor del centro): se
  // eligen por turnos los que quedan más lejos de todo, hasta 3 parejas
  const gap = (c: TerrainZone) => {
    const a = box(c);
    return Math.min(...out.map((t) => {
      const b = box(t);
      return Math.hypot(Math.max(0, b.x0 - a.x1, a.x0 - b.x1), Math.max(0, b.y0 - a.y1, a.y0 - b.y1));
    }));
  };
  let n = 1;
  for (let k2 = 0; k2 < 3; k2++) {
    let best: [TerrainZone, TerrainZone, number] | null = null;
    for (let x = w * 0.14; x <= w * 0.46; x += 3)
      for (let y = 7; y <= 37; y += 3.5)
        for (const h of [true, false]) {
          const a = pieza(n, x, y, h, 'L_TOP_LEFT');
          const b = pieza(n + 1, 2 * C.x - x, 2 * C.y - y, h, 'L_BOTTOM_RIGHT');
          if (!libre(a) || !libre(b) || box(a).x1 > C.x - 1) continue;
          const d = Math.min(gap(a), gap(b));
          if (!best || d > best[2]) best = [a, b, d];
        }
    if (!best || best[2] < 4) break; // ya no queda un hueco de verdad
    out.push(best[0], best[1]);
    n += 2;
  }
  return out;
}
