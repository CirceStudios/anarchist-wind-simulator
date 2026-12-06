// ⚖ Escala de la economía de la Gran Cruzada: todo (recursos, costes, producción, consumo, mano de obra, bodegas)
// va multiplicado por 100 para reflejar una guerra estelar. Módulo sin dependencias para que cualquiera lo importe.
export const ECO = 100;
export type AnyBag = Partial<Record<string, number>>;
export const x100 = <T extends AnyBag>(b: T): T => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, Math.round((v ?? 0) * ECO)])) as T;
/** Números grandes legibles: 12.500 · 1,2 M. */
export const fmt = (n: number) => (Math.abs(n) >= 1e6 ? `${(n / 1e6).toFixed(1).replace('.', ',')} M` : Math.round(n).toLocaleString('es-ES'));
