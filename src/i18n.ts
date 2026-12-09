import { useSyncExternalStore } from 'react';

export type Lang = 'en' | 'es';

const KEY = 'aw-lang';

function readInitial(): Lang {
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'es' || v === 'en') return v;
  } catch {
    /* ignore storage errors */
  }
  return 'en';
}

let current: Lang = readInitial();
const listeners = new Set<() => void>();

function syncDocument(lang: Lang) {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = lang;
  // el servidor (DeepSeek, voces) sabe el idioma por esta cookie: va sola en cada petición
  document.cookie = `aw-lang=${lang}; path=/; max-age=31536000; SameSite=Lax`;
  document.title =
    lang === 'es'
      ? 'The Anarchist Wind — Campo Táctico WH40K 11ª Ed.'
      : 'The Anarchist Wind — WH40K 11th Ed. Tactical Field';
}

syncDocument(current);

export function getLang(): Lang {
  return current;
}

export function setLang(next: Lang) {
  if (next === current) return;
  current = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    /* ignore storage errors */
  }
  syncDocument(next);
  listeners.forEach((fn) => fn());
  // los textos de las tablas (tecnologías, reglas, mapas…) se leen al cargar: recargar los deja todos en el idioma nuevo
  if (typeof window !== 'undefined') setTimeout(() => window.location.reload(), 50);
}

export function subscribeLang(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function useLang(): Lang {
  return useSyncExternalStore(subscribeLang, getLang, () => 'en');
}

/** Returns Spanish or English text (or JSX, or a list) based on the active language. */
export function L<T = string>(es: T, en: T): T {
  return current === 'es' ? es : en;
}

/** Returns Spanish or English value based on the active language. */
export function pick<T>(es: T, en: T): T {
  return current === 'es' ? es : en;
}
