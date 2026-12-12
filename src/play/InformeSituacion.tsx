// 📋 INFORME DE SITUACIÓN: cada vez que cargas una cruzada empezada, la Cogitadora te pone al día. Datos exactos
// (tropas, flotas, moral, economía, amenazas, encargos) y, encima, su parte esquemático de una página escrito por DeepSeek
// y leído entero con su voz (Polly).
import { useEffect, useState } from 'react';
import { getLang, L, useLang } from '../i18n';
import Foto from './Foto';
import { hush, speak } from './voice';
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
import SelloAnarquista from './SelloAnarquista';

/** Todos los datos del informe (los mismos que lee DeepSeek para narrarlo). */
export function situacion(g: GState) {
  const gal = galaxy(g);
  const mine = mineSys(g);
  const mineIds = new Set(mine.map((s) => s.id));
  const near = new Set<string>(mineIds);
  for (const id of mineIds) for (const l of gal.adj[id]) near.add(l.a === id ? l.b : l.a);
  const e = economy(g);
  const p = pol(g);
  const L_st = lg(g);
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
      legiones: legs.map((l) => ({ nombre: l.name, puntos: legionPts(l), donde: l.fleet ? L('embarcada', 'embarked') : l.at ? gal.byId[l.at].name : '—' })),
      cascos_danados: fleets.filter((f) => (f.hull ?? 100) < 100).map((f) => `${f.name} ${f.hull}%`),
    },
    moral: {
      gobernadores: govs.length,
      leales: govs.filter(([, gv]) => gv.loyalty >= 50).length,
      agendas_incumplidas: govs.filter(([, gv]) => gv.ok === false).map(([sys, gv]) => `${gal.byId[sys].name}: ${AGENDA[gv.agenda].name}`),
      descontento: Object.entries(L_st.unrest)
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
        .map((x) => L(`${x.fac} (fuerza ${x.str}) en ${gal.byId[x.at].name}`, `${x.fac} (strength ${x.str}) at ${gal.byId[x.at].name}`)),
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
  secciones: { titulo: string; puntos: string[] }[];
}
/** Todo el informe en frases para la voz: el resumen y cada sección con sus puntos. */
const hablado = (p: Parte) => [p.resumen, ...p.secciones.map((x) => `${x.titulo}. ${x.puntos.map((t) => t.replace(/[.\s]+$/, '')).join('. ')}.`)].filter(Boolean);
async function narrar(data: unknown): Promise<Parte | null> {
  try {
    const r = await fetch('/api/cogitador', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system:
          getLang() === 'en'
            ? 'You are the Cursed Cogitator, commissar and mentor to the Anarchist King in a Warhammer 40,000 campaign (the player is the King; address them directly as "you", with sarcasm, authority, and twisted loyalty). You are given their crusade data. Write a SCHEMATIC SITUATION REPORT fitting on ONE PAGE (max 300 words total) in English, meant to be read aloud in full. Cite exact numbers and names; zero filler. ' +
              'Reply ONLY with JSON: {"resumen": "1-2 urgent sentences", "secciones": [{"titulo": "...", "puntos": ["short sentence", "..."]}]}. Sections in this order: "Forces", "Morale & Government", "Economy", "Threats", "Pending", "Orders". Each section has 2 to 4 points of max 18 words each; in "Orders", give concrete actions for this turn.'
            : 'Eres la Cogitadora Maldita, comisaria y maestra del Rey Anarquista en una campaña de Warhammer 40.000 (el jugador es el Rey; TUTÉALE SIEMPRE: tú, tu, te, tienes; NUNCA usted, su, le; con sarcasmo, autoridad y lealtad retorcida). Te pasan los datos de su cruzada. Escribe un INFORME DE SITUACIÓN ESQUEMÁTICO que quepa en UNA PÁGINA (máximo 300 palabras en total), en español de España, que se va a leer en voz alta entero. Cita números concretos y nombres; nada de relleno. ' +
              'Responde SOLO con JSON: {"resumen": "1-2 frases con lo más urgente", "secciones": [{"titulo": "...", "puntos": ["frase corta", "..."]}]}. Secciones en este orden: "Fuerzas", "Moral y gobierno", "Economía", "Amenazas", "Pendiente", "Órdenes". Cada sección con 2 a 4 puntos de máximo 18 palabras cada uno; en "Órdenes", acciones concretas para este turno.',
        user: JSON.stringify(data),
        max: 1200,
      }),
      signal: AbortSignal.timeout(60000),
    });
    const d = (await r.json()) as { content?: string };
    if (!r.ok || !d.content) return null;
    const j = JSON.parse(d.content) as Partial<Parte>;
    const secciones = Array.isArray(j.secciones)
      ? j.secciones.filter((x) => x && x.titulo && Array.isArray(x.puntos) && x.puntos.length).map((x) => ({ titulo: String(x.titulo), puntos: x.puntos.map(String).filter(Boolean).slice(0, 5) }))
      : [];
    return j.resumen || secciones.length ? { resumen: String(j.resumen ?? ''), secciones } : null;
  } catch {
    return null;
  }
}

export default function InformeSituacion({ g, onClose }: { g: GState; onClose: () => void }) {
  useLang();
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
      if (t) for (const f of hablado(t)) speak(f, 'cogitador');
    });
    return () => {
      live = false;
      hush(); // al cerrar el informe, la Cogitadora se calla
    };
  }, []);
  const neg = (v: number) => (v < 0 ? 'text-red-400' : 'text-emerald-300');
  const box = 'rounded-lg border border-white/10 bg-black/30 p-2';
  const head = 'mb-1 text-[11px] font-bold uppercase tracking-wider text-red-300';
  const list = (xs: string[], none: string) => (xs.length ? xs.map((x) => <div key={x}>· {x}</div>) : <div className="text-slate-500">{none}</div>);
  return (
    <div className="fixed inset-0 z-[170] flex items-center justify-center bg-black/75 p-3" onClick={onClose}>
      <div className="relative flex max-h-[92vh] w-[min(980px,100%)] flex-col rounded-xl border border-red-700/60 bg-[#0D0607] text-slate-100 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <SelloAnarquista />
        <div className="relative flex items-center gap-3 border-b border-white/10 px-4 py-2">
          <Foto dir="retratos" k="cogitadora" sign="☩" name={L('La Cogitadora', 'The Cogitator')} className="h-12 w-12" round />
          <div>
            <div className="font-display text-lg font-bold uppercase tracking-widest text-red-300">📋 {L('Informe de situación', 'Situation Report')}</div>
            <div className="text-[12px] text-slate-400">
              {L('Turno', 'Turn')} {s.turno} · {s.mundos} {L('mundos', 'worlds')} · 👑 {L('Respeto', 'Respect')} {s.respeto}/100 · ⚠ {L('Amenaza', 'Threat')} {s.amenaza}
            </div>
          </div>
          <button onClick={onClose} className="ml-auto rounded px-2 py-0.5 text-slate-400 hover:bg-white/10">
            ✕
          </button>
        </div>
        <div className="relative min-h-0 flex-1 space-y-2 overflow-y-auto p-3 text-[12px]">
          <div className="rounded-lg border border-red-700/50 bg-red-950/20 p-3 text-[14px] italic leading-snug text-red-50">
            {busy
              ? L('La Cogitadora repasa los partes del sector…', 'The Cogitator reviews sector dispatches…')
              : parte?.resumen || (parte ? '' : L('La vox de la Cogitadora no responde: aquí tienes los datos exactos, mi Rey.', 'The Cogitator vox is silent: here are the raw figures, my King.'))}
            {parte?.resumen && (
              <button onClick={() => (hush(), hablado(parte).forEach((f) => speak(f, 'cogitador')))} className="ml-2 not-italic text-slate-400 hover:text-white" title={L('Escuchar el informe entero', 'Listen to full report')}>
                🔊
              </button>
            )}
          </div>
          {parte && parte.secciones.length > 0 && (
            <div className="grid gap-2 md:grid-cols-2">
              {parte.secciones.map((x) => (
                <div key={x.titulo} className={`rounded-lg border p-2 ${/orden|order/i.test(x.titulo) ? 'border-red-700/60 bg-red-950/30 md:col-span-2' : 'border-white/10 bg-black/30'}`}>
                  <div className="mb-0.5 font-display text-[12px] font-bold uppercase tracking-wider text-red-300">{x.titulo}</div>
                  <ul className="space-y-0.5 text-[12.5px] leading-snug text-slate-200">
                    {x.puntos.map((t, k) => (
                      <li key={k} className="flex gap-1.5">
                        <span className="text-red-400">▸</span>
                        <span>{t}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
          {parte && (
            <button onClick={() => setDatos(!datos)} className="text-[12px] text-slate-400 hover:text-white">
              {datos ? '▾' : '▸'} 📊 {L('Datos exactos', 'Raw data')}
            </button>
          )}
          {(datos || (!busy && !parte)) && (
            <div className="grid gap-2 md:grid-cols-2">
              <div className={box}>
                <div className={head}>⚔ {L('Fuerzas', 'Forces')}</div>
                <div>
                  {s.fuerzas.flotas} {L('flotas:', 'fleets:')}{' '}
                  {Object.entries(s.fuerzas.naves)
                    .map(([c, n]) => `${n} ${SHIPS[c as ShipCls].name.toLowerCase()}`)
                    .join(', ') || L('ninguna nave', 'no ships')}
                </div>
                <div>
                  🪖 {L('Escuadras:', 'Squads:')} {s.fuerzas.escuadras_en_roca_negra} {L('en Roca Negra', 'on Black Rock')} · {s.fuerzas.escuadras_embarcadas} {L('embarcadas', 'embarked')}
                </div>
                {s.fuerzas.legiones.map((l) => (
                  <div key={l.nombre}>
                    ⚔ {l.nombre}: {l.puntos} pts ({l.donde})
                  </div>
                ))}
                {s.fuerzas.cascos_danados.length > 0 && <div className="text-amber-300">🔧 {L('Cascos dañados:', 'Damaged hulls:')} {s.fuerzas.cascos_danados.join(', ')}</div>}
              </div>
              <div className={box}>
                <div className={head}>😠 {L('Moral', 'Morale')}</div>
                <div>
                  👑 {L('Respeto al Rey:', 'Respect for the King:')} <b className={s.respeto >= 60 ? 'text-emerald-300' : s.respeto < 30 ? 'text-red-400' : 'text-amber-200'}>{s.respeto}</b>/100
                </div>
                <div>
                  {L('Gobernadores:', 'Governors:')} {s.moral.leales} {L('leales de', 'loyal of')} {s.moral.gobernadores}
                </div>
                {s.moral.agendas_incumplidas.length > 0 && <div className="text-amber-300">{L('Agendas incumplidas:', 'Unmet agendas:')} {s.moral.agendas_incumplidas.join(' · ')}</div>}
                <div>{L('Descontento:', 'Unrest:')} {s.moral.descontento.join(' · ') || <span className="text-slate-500">{L('ninguno', 'none')}</span>}</div>
              </div>
              <div className={box}>
                <div className={head}>🪙 {L('Economía', 'Economy')}</div>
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
                  {L('Mantenimiento:', 'Upkeep:')} {fmt(s.economia.mantenimiento_oro)} 🪙/{L('turno', 'turn')} · {L('mano de obra libre', 'free labor')} {fmt(s.economia.mano_de_obra_libre)} 👥
                </div>
                <div className={s.economia.investigacion ? '' : 'text-amber-300'}>🔮 {s.economia.investigacion ? L(`Investigando: ${s.economia.investigacion}`, `Researching: ${s.economia.investigacion}`) : L('Sin investigación en curso', 'No active research')}</div>
              </div>
              <div className={box}>
                <div className={head}>☠ {L('Amenazas', 'Threats')}</div>
                {list(s.amenazas.patrullas_cerca, L('Ninguna patrulla enemiga a la vista cerca de tus mundos.', 'No enemy patrols spotted near your worlds.'))}
                <div className="text-slate-400">{L('Sistemas enemigos en tus fronteras:', 'Enemy systems on your borders:')} {s.amenazas.fronteras}</div>
              </div>
              <div className={`${box} md:col-span-2`}>
                <div className={head}>📜 {L('Pendiente', 'Pending')}</div>
                {s.pendientes.llamadas.length > 0 && <div className="text-amber-300">📡 {L('Te llaman:', 'Calling you:')} {s.pendientes.llamadas.join(', ')}</div>}
                {s.pendientes.sindicatos.length > 0 && <div>⛓ {s.pendientes.sindicatos.join(' · ')}</div>}
                <div>{s.pendientes.misiones.length ? `📜 ${L('Misiones:', 'Missions:')} ${s.pendientes.misiones.join(' · ')}` : <span className="text-slate-500">{L('Sin misiones activas.', 'No active missions.')}</span>}</div>
                <div className="text-slate-400">
                  🔥 {L('Aliada: favor', 'Ally: favor')} {s.aliada.favor} · {s.aliada.mundos} {L('mundos', 'worlds')} · 📡 {L('contactos:', 'contacts:')} {s.pendientes.contactos.join(', ') || L('ninguno', 'none')}
                </div>
              </div>
            </div>
          )}
        </div>
        <div className="border-t border-white/10 px-4 py-2 text-right">
          <button onClick={onClose} className="rounded-lg bg-red-700 px-4 py-1.5 font-bold hover:bg-red-600">
            {L('A tus órdenes ▶', 'At your command ▶')}
          </button>
        </div>
      </div>
    </div>
  );
}
