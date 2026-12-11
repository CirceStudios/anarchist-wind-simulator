// Web Worker: varias partidas motor contra motor de una lista contra la lista base del rival (ver simular.ts).
const store: Record<string, string> = {};
(globalThis as Record<string, unknown>).localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => void (store[k] = v), removeItem: (k: string) => void delete store[k] };
(globalThis as Record<string, unknown>).window = globalThis;

self.onmessage = async (ev: MessageEvent<{ lista: unknown; n: number; lang: string }>) => {
  store['aw-lang'] = ev.data.lang;
  const { jugarSim } = await import('./simular');
  const { listaBase } = await import('../../data/catalogo/listas');
  const l = ev.data.lista as import('../../data/catalogo/listas').Lista;
  const fmt = l.format;
  const rival = listaBase(l.faction === 'csm' ? 'cogitador' : 'circe', fmt);
  const seed0 = Math.floor(Math.random() * 1e6);
  for (let i = 0; i < ev.data.n; i++) {
    const r = l.faction === 'csm' ? jugarSim(seed0 + i, l, rival, fmt) : jugarSim(seed0 + i, rival, l, fmt);
    (self as unknown as Worker).postMessage({ i, r });
  }
  (self as unknown as Worker).postMessage({ done: true });
};
