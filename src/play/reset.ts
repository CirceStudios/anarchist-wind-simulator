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
