// 🧹 Borrón: cuando se borran todos los datos, el servidor guarda un sello (data/reset.json). Las escrituras que no
// lleven el sello vigente (pestañas abiertas desde antes del borrado) se rechazan; index.html vacía el navegador.
export const awHeaders = (): Record<string, string> => {
  let stamp = '';
  try {
    stamp = localStorage.getItem('aw-reset') ?? '';
  } catch {
    /* sin almacenamiento */
  }
  return { 'Content-Type': 'application/json', 'X-AW-Reset': stamp };
};

/** ¿Esta pestaña es de antes de un borrón? Entonces se recarga (index.html vacía el navegador y adopta el sello nuevo). */
let reloading = false;
export async function reloadIfStale(): Promise<boolean> {
  if (reloading) return true;
  try {
    const r = await fetch('/api/reset', { cache: 'no-store' });
    const e = r.ok ? String(((await r.json()) as { epoch?: string }).epoch ?? '') : '';
    if (e && localStorage.getItem('aw-reset') !== e) {
      reloading = true;
      location.reload();
      return true;
    }
  } catch {
    /* sin servidor */
  }
  return false;
}
/** Al volver a la pestaña, comprueba si mientras tanto se borró todo. */
export function watchReset() {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void reloadIfStale();
  });
}
