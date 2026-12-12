/** ¿Está el usuario escribiendo en un campo de texto? Los atajos de teclado globales (espacio, Enter, flechas, Ctrl+Z)
 *  no deben robarle la tecla a un chat o a un buscador. */
export function isTyping(e: KeyboardEvent): boolean {
  const t = (e.target ?? document.activeElement) as HTMLElement | null;
  if (!t) return false;
  const tag = t.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t.isContentEditable;
}

/** Enter o Espacio sobre un botón o enlace enfocado: es su clic nativo y ningún atajo global debe quitárselo. */
export function isActivatingControl(e: KeyboardEvent): boolean {
  if (e.key !== 'Enter' && e.key !== ' ') return false;
  const t = e.target as HTMLElement | null;
  return !!t?.closest?.('button, a[href], summary, [role="button"]');
}
