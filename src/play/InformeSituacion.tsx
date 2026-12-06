// 📋 INFORME DE SITUACIÓN: cada vez que cargas una cruzada empezada, la Cogitadora te pone al día. Datos exactos
// (tropas, flotas, moral, economía, amenazas, encargos) y, encima, su parte narrado con DeepSeek y su voz (Polly).
import { useEffect, useState } from 'react';
import Foto from './Foto';
import { speak } from './voice';
import { galaxy, GRES, GRES_INFO, mineSys, ownerOf, type GState } from './galaxia/estado';
import { fmt } from './galaxia/escala';
import { economy } from './galaxia/economia';
import { fl, shipCount, SHIPS, SHIP_ORDER, type ShipCls } from './galaxia/flotas';
import { pol, AGENDA } from './galaxia/politica';
import { lg } from './galaxia/logistica';
import { emp, techById } from './galaxia/empireo';
import { dip, LEADER, RIVALS } from './galaxia/diplomacia';
import { gu, legionPts } from './galaxia/guerra';
import { st as llamaSt, llamaSystems } from './galaxia/llama';

/** Todos los datos del informe (los mismos que lee DeepSeek para narrarlo). */
export function situacion(g: GState) {
  const gal = galaxy(g);
  const mine = mineSys(g);
  const mineIds = new Set(mine.map((s) => s.id));
  const near = new Set<string>(mineIds);
  for (const id of mineIds) for (const l of gal.adj[id]) near.add(l.a === id ? l.b : l.a);
  const e = economy(g);
  const p = pol(g);
  const L = lg(g);
  const fleets = fl(g).fleets.filter((f) => shipCount(f));
  const ships: Partial<Record<ShipCls, number>> = {};
  for (const f of fleets) for (const c of SHIP_ORDER) if (f.ships[c]) ships[c] = (ships[c] ?? 0) + (f.ships[c] ?? 0);
  const legs = gu(g).legions.filter((l) => l.recruited);
  const govs = Object.entries(p.gov);
  const visible = new Set(g.explored);
  return {
    turno: g.turn,
    mundos: mine.length,
    amenaza: g.threat,
    respeto: p.respect,
    fuerzas: {
      flotas: fleets.length,
      naves: ships,
      escuadras_en_roca_negra: fl(g).troops,
      escuadras_embarcadas: fleets.reduce((a, f) => a + f.troops, 0),
      legiones: legs.map((l) => ({ nombre: l.name, puntos: legionPts(l), donde: l.fleet ? 'embarcada' : l.at ? gal.byId[l.at].name : '—' })),
      cascos_danados: fleets.filter((f) => (f.hull ?? 100) < 100).map((f) => `${f.name} ${f.hull}%`),
    },
    moral: {
      gobernadores: govs.length,
      leales: govs.filter(([, gv]) => gv.loyalty >= 50).length,
      agendas_incumplidas: govs.filter(([, gv]) => gv.ok === false).map(([sys, gv]) => `${gal.byId[sys].name}: ${AGENDA[gv.agenda].name}`),
      descontento: Object.entries(L.unrest)
        .filter(([sys, v]) => v > 0 && mineIds.has(sys))
        .map(([sys, v]) => `${gal.byId[sys].name} ${v}/4`),
    },
    economia: {
      por_turno: Object.fromEntries(GRES.filter((k) => e.net[k]).map((k) => [k, e.net[k]!])),
      reservas: Object.fromEntries(GRES.map((k) => [k, Math.round(g.res[k] ?? 0)])),
      mantenimiento_oro: e.upkeep,
      mano_de_obra_libre: e.laborFree,
      investigacion: emp(g).goal ? (techById[emp(g).goal!]?.name ?? emp(g).goal) : null,
    },
    amenazas: {
      patrullas_cerca: fl(g)
        .patrols.filter((x) => near.has(x.at) && visible.has(x.at) && x.fac !== 'llama' && x.fac !== 'anarquia')
        .map((x) => `${x.fac} (fuerza ${x.str}) en ${gal.byId[x.at].name}`),
      fronteras: [...near].filter((id) => !mineIds.has(id) && ['imperio', 'tau', 'orkos'].includes(ownerOf(g, id))).length,
    },
    pendientes: {
      sindicatos: p.synd.map((d) => `${d.synd}: ${d.text} (${d.until - g.turn} t)`),
      misiones: p.missions.filter((m) => m.state === 'activa').map((m) => `${m.title} (${m.until - g.turn} t)`),
      llamadas: dip(g)
        .calls.filter((c) => c.state === 'pendiente' && !c.mine)
        .map((c) => LEADER[c.fac].name),
      contactos: RIVALS.filter((f) => dip(g).rel[f].contact).map((f) => LEADER[f].name),
    },
    aliada: { favor: llamaSt(g).favor, mundos: llamaSystems(g).length },
  };
}
export interface Parte {
  resumen: string;
  secciones: { titulo: string; texto: string }[];
}
async function narrar(data: unknown): Promise<Parte | null> {
  try {
    const r = await fetch('/api/cogitador', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system:
          'Eres la Cogitadora Maldita, comisaria y maestra del Rey Anarquista en una campaña de Warhammer 40.000 (el jugador es el Rey; TUTÉALE SIEMPRE: tú, tu, te, tienes; NUNCA usted, su, le; con sarcasmo, autoridad y lealtad retorcida). Te pasan TODOS los datos de su cruzada. Escribe un INFORME DE SITUACIÓN lo más extenso, detallado y útil posible, en español de España, citando números concretos de los datos y nombres de sistemas, flotas, legiones y líderes. Analiza causas y consecuencias, compara reservas con consumo (cuántos turnos aguanta cada recurso en negativo), señala riesgos y oportunidades, y termina con órdenes concretas priorizadas para este turno y los próximos. ' +
          'Responde SOLO con JSON: {"resumen": "parte hablado de 60-90 palabras con lo más urgente", "secciones": [{"titulo": "...", "texto": "varios párrafos"}]}. Secciones obligatorias, en este orden: "Estado general", "Fuerzas armadas", "Moral y gobierno", "Economía", "Amenazas", "Diplomacia y aliados", "Encargos pendientes", "Órdenes recomendadas". Cada sección con al menos 80 palabras.',
        user: JSON.stringify(data),
        max: 4000,
      }),
      signal: AbortSignal.timeout(120000),
    });
    const d = (await r.json()) as { content?: string };
    if (!r.ok || !d.content) return null;
    const j = JSON.parse(d.content) as Partial<Parte>;
    const secciones = Array.isArray(j.secciones) ? j.secciones.filter((x) => x && x.titulo && x.texto).map((x) => ({ titulo: String(x.titulo), texto: String(x.texto) })) : [];
    return j.resumen || secciones.length ? { resumen: String(j.resumen ?? ''), secciones } : null;
  } catch {
    return null;
  }
}

export default function InformeSituacion({ g, onClose }: { g: GState; onClose: () => void }) {
  const [s] = useState(() => situacion(g));
  const [parte, setParte] = useState<Parte | null>(null);
  const [datos, setDatos] = useState(false);
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    let live = true;
    void narrar(s).then((t) => {
      if (!live) return;
      setBusy(false);
      setParte(t);
      if (t?.resumen) speak(t.resumen, 'cogitador');
    });
    return () => {
      live = false;
    };
  }, []);
  const neg = (v: number) => (v < 0 ? 'text-red-400' : 'text-emerald-300');
  const box = 'rounded-lg border border-white/10 bg-black/30 p-2';
  const head = 'mb-1 text-[11px] font-bold uppercase tracking-wider text-red-300';
  const list = (xs: string[], none: string) => (xs.length ? xs.map((x) => <div key={x}>· {x}</div>) : <div className="text-slate-500">{none}</div>);
  return (
    <div className="fixed inset-0 z-[170] flex items-center justify-center bg-black/75 p-3" onClick={onClose}>
      <div className="flex max-h-[92vh] w-[min(980px,100%)] flex-col rounded-xl border border-red-700/60 bg-[#0D0607] text-slate-100 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-white/10 px-4 py-2">
          <Foto dir="retratos" k="cogitadora" sign="☩" name="La Cogitadora" className="h-12 w-12" round />
          <div>
            <div className="font-display text-lg font-bold uppercase tracking-widest text-red-300">📋 Informe de situación</div>
            <div className="text-[12px] text-slate-400">
              Turno {s.turno} · {s.mundos} mundos · 👑 Respeto {s.respeto}/100 · ⚠ Amenaza {s.amenaza}
            </div>
          </div>
          <button onClick={onClose} className="ml-auto rounded px-2 py-0.5 text-slate-400 hover:bg-white/10">
            ✕
          </button>
        </div>
        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3 text-[12px]">
          <div className="rounded-lg border border-red-700/50 bg-red-950/20 p-3 text-[14px] italic leading-snug text-red-50">
            {busy
              ? 'La Cogitadora repasa todos los partes del sector… (un informe largo tarda un poco)'
              : parte?.resumen || (parte ? '' : 'La vox de la Cogitadora no responde: aquí tienes los datos exactos, mi Rey.')}
            {parte?.resumen && (
              <button onClick={() => speak(parte.resumen, 'cogitador')} className="ml-2 not-italic text-slate-400 hover:text-white" title="Escuchar">
                🔊
              </button>
            )}
          </div>
          {parte?.secciones.map((x) => (
            <div key={x.titulo} className="rounded-lg border border-white/10 bg-black/30 p-3">
              <div className="mb-1 flex items-center font-display text-[13px] font-bold uppercase tracking-wider text-red-300">
                {x.titulo}
                <button onClick={() => speak(x.texto, 'cogitador')} className="ml-2 text-slate-500 hover:text-white" title="Escuchar esta sección">
                  🔊
                </button>
              </div>
              <div className="whitespace-pre-line text-[13px] leading-relaxed text-slate-200">{x.texto}</div>
            </div>
          ))}
          {parte && (
            <button onClick={() => setDatos(!datos)} className="text-[12px] text-slate-400 hover:text-white">
              {datos ? '▾' : '▸'} 📊 Datos exactos
            </button>
          )}
          {(datos || (!busy && !parte)) && (
            <div className="grid gap-2 md:grid-cols-2">
              <div className={box}>
                <div className={head}>⚔ Fuerzas</div>
                <div>
                  {s.fuerzas.flotas} flotas:{' '}
                  {Object.entries(s.fuerzas.naves)
                    .map(([c, n]) => `${n} ${SHIPS[c as ShipCls].name.toLowerCase()}`)
                    .join(', ') || 'ninguna nave'}
                </div>
                <div>
                  🪖 Escuadras: {s.fuerzas.escuadras_en_roca_negra} en Roca Negra · {s.fuerzas.escuadras_embarcadas} embarcadas
                </div>
                {s.fuerzas.legiones.map((l) => (
                  <div key={l.nombre}>
                    ⚔ {l.nombre}: {l.puntos} pts ({l.donde})
                  </div>
                ))}
                {s.fuerzas.cascos_danados.length > 0 && <div className="text-amber-300">🔧 Cascos dañados: {s.fuerzas.cascos_danados.join(', ')}</div>}
              </div>
              <div className={box}>
                <div className={head}>😠 Moral</div>
                <div>
                  👑 Respeto al Rey: <b className={s.respeto >= 60 ? 'text-emerald-300' : s.respeto < 30 ? 'text-red-400' : 'text-amber-200'}>{s.respeto}</b>/100
                </div>
                <div>
                  Gobernadores: {s.moral.leales} leales de {s.moral.gobernadores}
                </div>
                {s.moral.agendas_incumplidas.length > 0 && <div className="text-amber-300">Agendas incumplidas: {s.moral.agendas_incumplidas.join(' · ')}</div>}
                <div>Descontento: {s.moral.descontento.join(' · ') || <span className="text-slate-500">ninguno</span>}</div>
              </div>
              <div className={box}>
                <div className={head}>🪙 Economía</div>
                <div className="grid grid-cols-2 gap-x-3">
                  {GRES.map((k) => (
                    <div key={k} className="flex justify-between">
                      <span>
                        {GRES_INFO[k].sign} {fmt(s.economia.reservas[k] ?? 0)}
                      </span>
                      {s.economia.por_turno[k] ? (
                        <span className={`font-mono ${neg(s.economia.por_turno[k])}`}>
                          {s.economia.por_turno[k] > 0 ? '+' : ''}
                          {fmt(s.economia.por_turno[k])}
                        </span>
                      ) : null}
                    </div>
                  ))}
                </div>
                <div className="mt-1 text-slate-400">
                  Mantenimiento: {fmt(s.economia.mantenimiento_oro)} 🪙/turno · mano de obra libre {fmt(s.economia.mano_de_obra_libre)} 👥
                </div>
                <div className={s.economia.investigacion ? '' : 'text-amber-300'}>🔮 {s.economia.investigacion ? `Investigando: ${s.economia.investigacion}` : 'Sin investigación en curso'}</div>
              </div>
              <div className={box}>
                <div className={head}>☠ Amenazas</div>
                {list(s.amenazas.patrullas_cerca, 'Ninguna patrulla enemiga a la vista cerca de tus mundos.')}
                <div className="text-slate-400">Sistemas enemigos en tus fronteras: {s.amenazas.fronteras}</div>
              </div>
              <div className={`${box} md:col-span-2`}>
                <div className={head}>📜 Pendiente</div>
                {s.pendientes.llamadas.length > 0 && <div className="text-amber-300">📡 Te llaman: {s.pendientes.llamadas.join(', ')}</div>}
                {s.pendientes.sindicatos.length > 0 && <div>⛓ {s.pendientes.sindicatos.join(' · ')}</div>}
                <div>{s.pendientes.misiones.length ? `📜 Misiones: ${s.pendientes.misiones.join(' · ')}` : <span className="text-slate-500">Sin misiones activas.</span>}</div>
                <div className="text-slate-400">
                  🔥 Aliada: favor {s.aliada.favor} · {s.aliada.mundos} mundos · 📡 contactos: {s.pendientes.contactos.join(', ') || 'ninguno'}
                </div>
              </div>
            </div>
          )}
        </div>
        <div className="border-t border-white/10 px-4 py-2 text-right">
          <button onClick={onClose} className="rounded-lg bg-red-700 px-4 py-1.5 font-bold hover:bg-red-600">
            A tus órdenes ▶
          </button>
        </div>
      </div>
    </div>
  );
}
