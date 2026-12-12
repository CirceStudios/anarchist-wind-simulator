// Batería de equilibrio del creador de ejércitos (fase F): listas aleatorias válidas de los dos bandos, motor contra
// motor, sin DeepSeek ni red. No toca data/ (la partida real) ni el navegador.
//   node node_modules/jiti/lib/jiti-cli.mjs scripts/equilibrio.ts [desde] [hasta] [base] [formato]
// «base» enfrenta además las listas base (Circe contra el Cogitador) con las mismas semillas; formato = 1000, 2000 o 3000.
// Imprime una línea JSON por partida y un resumen: victorias por bando y por ficha.
const store: Record<string, string> = {};
(globalThis as Record<string, unknown>).localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => void (store[k] = v), removeItem: (k: string) => void delete store[k] };
(globalThis as Record<string, unknown>).window = globalThis;

const { Session } = await import('../src/play/session');
const { DEFAULT_CONFIG } = await import('../src/play/battle');
const { listaAleatoria } = await import('../src/data/catalogo/aleatoria');
const { LISTAS_BASE_FORMATO, validarLista, puntosLista } = await import('../src/data/catalogo/listas');

// antes de nada: todas las listas base tienen que ser válidas (si no, la partida libre las descartaría en silencio)
for (const [f, ls] of Object.entries(LISTAS_BASE_FORMATO))
  for (const [k, l] of Object.entries(ls)) {
    const e = validarLista(l);
    if (e.length) {
      console.log(`LISTA BASE NO VÁLIDA: ${k} ${f} (${puntosLista(l)} pts): ${e.join(' · ')}`);
      process.exit(1);
    }
  }
const { CATALOGO } = await import('../src/data/catalogo/catalogo');

// las mismas reglas que una partida libre nueva (ver loadConfig en PlayMode.tsx)
const FLAGS = { heavyInRuins: true, aiSecondaries: true, scouts: true, rerolls: true, modelRange: true, codex11: true, altDeploy: true, secFill: true, surrender: true, stickyCultists: true, termBolters: true, stratCheck: true, smStrats: true, missionMarks: true, legionHits: true, aiFull: true, tsfFull: true, bloodAny: true, bigGuns: true, chargeWrap: true, freeForm: true, aiSurrender: true, eFallback: true, engage2: true, smKit: true, deployGap: true, voxAgil: true, coverLOS: true, splitLeader: true, mesa90: true };

const [desde, hasta] = [Number(process.argv[2] ?? 1), Number(process.argv[3] ?? 10)];
const conBase = process.argv[4] === 'base';
const formato = (Number(process.argv[5]) || 1000) as 1000 | 2000 | 3000;

function jugar(seed: number, listaP: unknown, listaE: unknown) {
  // modo película: el motor decide por los dos bandos (sin película, el bando P esperaría a un jugador)
  const cfg = { ...DEFAULT_CONFIG, ...FLAGS, film: true, brain: 'deepseek', deploy: false, formato, mission: { ...DEFAULT_CONFIG.mission, secMode: 'tactical', primary: 'random', twist: 'none', challenger: false }, listaP, listaE };
  const s = new Session(seed, 'Batería de equilibrio', 'veterano', cfg as never);
  let err = '';
  for (let i = 0; i < 12000 && !s.done; i++) {
    const st = s.step as { aiAsk?: unknown } | null;
    if (!st) break;
    try {
      s.next(st.aiAsk ? 'motor' : undefined); // respuesta no válida: decide el motor
    } catch (e) {
      err = String(e).slice(0, 160);
      break;
    }
  }
  const g = s.g;
  return { ganador: g.over?.winner ?? null, vp: g.vp, ronda: g.round, motivo: (g.over?.reason ?? '').slice(0, 70), err };
}

const tot = { P: 0, E: 0, empate: 0, errores: 0 };
const fichas: Record<string, { j: number; g: number }> = {};
for (let seed = desde; seed <= hasta; seed++) {
  const lp = listaAleatoria('csm', seed * 2 + 1, formato);
  const le = listaAleatoria('sm', seed * 2, formato);
  if (!lp || !le) continue;
  const r = jugar(seed, lp, le);
  if (r.err) tot.errores++;
  if (r.ganador === 'P') tot.P++;
  else if (r.ganador === 'E') tot.E++;
  else tot.empate++;
  for (const [l, side] of [
    [lp, 'P'],
    [le, 'E'],
  ] as const)
    for (const f of new Set(l.units.map((u) => u.ficha))) {
      const x = (fichas[f] ??= { j: 0, g: 0 });
      x.j++;
      if (r.ganador === side) x.g++;
    }
  const base = conBase ? jugar(seed, LISTAS_BASE_FORMATO[formato].circe, LISTAS_BASE_FORMATO[formato].cogitador) : null;
  console.log(JSON.stringify({ seed, ...r, caos: lp.units.length, marines: le.units.length, ...(base ? { base: `${base.ganador} ${base.vp.P}-${base.vp.E}` } : {}) }));
}
console.log('RESUMEN', JSON.stringify(tot));
console.log('FICHAS', JSON.stringify(Object.fromEntries(Object.entries(fichas).map(([k, v]) => [CATALOGO[k]?.name ?? k, `${v.g}/${v.j}`]))));
