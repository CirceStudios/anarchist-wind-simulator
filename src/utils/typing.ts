/** ¿Está el usuario escribiendo en un campo de texto? Los atajos de teclado globales (espacio, Enter, flechas, Ctrl+Z)
 *  no deben robarle la tecla a un chat o a un buscador. */
export function isTyping(e: KeyboardEvent): boolean {
  const t = (e.target ?? document.activeElement) as HTMLElement | null;
  if (!t) return false;
  const tag = t.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t.isContentEditable;
}
