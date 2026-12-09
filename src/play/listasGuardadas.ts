// Creador de ejércitos, fase D: las listas del jugador, guardadas en el navegador.
import { LISTAS_BASE, type Lista } from '../data/catalogo/listas';
import type { Faccion } from '../data/catalogo/tipos';
import { L } from '../i18n';

const KEY = 'aw-listas-v1';

export function cargarListas(): Lista[] {
  try {
    const l = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(l) ? l.filter((x) => x && typeof x.id === 'string' && Array.isArray(x.units)) : [];
  } catch {
    return [];
  }
}

function escribir(ls: Lista[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(ls));
  } catch {
    /* sin espacio o modo privado */
  }
}

export function guardarLista(l: Lista): Lista[] {
  const ls = cargarListas();
  const i = ls.findIndex((x) => x.id === l.id);
  const v = { ...l, savedAt: Date.now() };
  if (i >= 0) ls[i] = v;
  else ls.unshift(v);
  escribir(ls);
  return ls;
}

export function borrarLista(id: string): Lista[] {
  const ls = cargarListas().filter((x) => x.id !== id);
  escribir(ls);
  return ls;
}

export const nuevoId = () => `lista_${Date.now().toString(36)}_${Math.floor(Math.random() * 1e4).toString(36)}`;

export function duplicarLista(l: Lista): Lista {
  return { ...structuredClone(l), id: nuevoId(), name: `${l.name} ${L('(copia)', '(copy)')}`, author: 'jugador', savedAt: undefined };
}

export function listaVacia(faction: Faccion): Lista {
  return { id: nuevoId(), name: faction === 'csm' ? L('Nueva banda del Caos', 'New Chaos Warband') : L('Nueva fuerza Astartes', 'New Astartes Force'), faction, format: 1000, detachments: [faction === 'csm' ? 'renegade_raiders' : 'devastator_b'], units: [], author: 'jugador' };
}

/** Punto de partida: copia editable de la lista base (tu Anarchist Wind o la del Cogitador). */
export const desdeBase = (k: 'circe' | 'cogitador'): Lista => ({ ...structuredClone(LISTAS_BASE[k]), id: nuevoId(), name: `${LISTAS_BASE[k].name} ${L('(mi versión)', '(my version)')}`, author: 'jugador' });
