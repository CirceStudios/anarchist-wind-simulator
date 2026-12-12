import { useEffect, useRef, useState } from 'react';
import { L } from '../i18n';
import Foto from './Foto';
import { alerts } from './galaxia/asesor';
import { buildersAt, buildTurns, INST, jobStalled, jobWaiting, levelCost, needsShip, queueOf, type InstKind } from './galaxia/economia';
import { bagText, galaxy, gstate, type GState } from './galaxia/estado';
import { fmt } from './galaxia/escala';
import { detenerPlan, iniciarPlan, opcionesGobierno, planGobierno, type RecursoGobierno } from './galaxia/gobierno';
import { dip, LEADER, PKIND, RIVALS, TREATY_INFO, type Rival } from './galaxia/diplomacia';
import { ejecutarOrden, interpretarOrden, pareceOrden, soloEnSala, traducirLote, type PropuestaOrden } from './galaxia/ordenesChat';
import { pidePlan } from './consejo';
import { briefInFlight, circeDossier, publishCirceDossier, reviewableOperation, type CirceDraftItem } from './galaxia/operacionesCirce';

const resources: { resource: RecursoGobierno; words: RegExp; kind: InstKind }[] = [
  { resource: 'oro', words: /\b(oro|gold)\b/i, kind: 'oro' },
  { resource: 'diamantes', words: /\b(diamantes?|diamonds?)\b/i, kind: 'diamantes' },
  { resource: 'agua', words: /\b(agua|water)\b/i, kind: 'agua' },
  { resource: 'alimentos', words: /\b(alimentos?|comida|food)\b/i, kind: 'granja' },
  { resource: 'ceramita', words: /\b(ceramita|ceramite)\b/i, kind: 'mina' },
  { resource: 'adamantium', words: /\badamantium\b/i, kind: 'mina' },
];
const nextOrder = /(?:[.;,\n]|\s+(?:y|and|luego|then)\s+)\s*(?:(?:que|tambien|also)\s+)*(?:construy\w*|ampli\w*|levanta|mejora|encarga|lanza|sondea|mueve|manda|envia|investiga|encola|desencola|pon|sube|baja|cancela|para|avanza|deshaz|acepta|rechaza|coloniza|asigna|inicia|terraformar|salta|aplaca|reprime|celebra|paga|ofrece|propone|rompe|negocia|build|upgrade|launch|survey|move|send|research|queue|unqueue|set|raise|lower|cancel|stop|advance|undo|accept|decline|colonize|assign|start|terraform|relay jump|appease|suppress|perform|pay|offer|break|negotiate)\b/;
// NARR-01: si el Rey cierra la sala mientras Circe prepara las órdenes, el borrador queda congelado (ni se cancela ni se publica
// por detrás) y la sala le recuerda al volver que debe terminar la conversación.
type Congelado = { g: GState; turn: number; items: CirceDraftItem[]; enSala: boolean };
let congelado: Congelado | null = null;
let avisaRetenido: ((c: Congelado) => void) | null = null; // la sala abierta ahora, si la hay
const requiresRoom = ({ order }: PropuestaOrden) => soloEnSala(order);

export default function SalaGobierno({ g, onDiscuss, onDelegation, onOperations, busy, big, dialogue }: {
  g: GState; onDiscuss: (text: string) => void; onDelegation: (fac: Rival) => void; busy: boolean; big?: boolean;
  onOperations: () => void;
  dialogue: readonly { who: 'rey' | 'circe'; text: string }[];
}) {
  const [text, setText] = useState('');
  const [proposal, setProposal] = useState<{ objective: string; resource: RecursoGobierno | null; options: ReturnType<typeof opcionesGobierno>; turn: number } | null>(null);
  const [order, setOrder] = useState<PropuestaOrden | null>(null);
  const [total, setTotal] = useState(1);
  const [result, setResult] = useState('');
  const [thinking, setThinking] = useState(false); // DeepSeek traduciendo una orden libre
  const [lote, setLote] = useState<CirceDraftItem[] | null>(null);
  const [, refresh] = useState(0);
  const mounted = useRef(false);
  const [retenido, setRetenido] = useState<Congelado | null>(null);
  useEffect(() => {
    mounted.current = true;
    if (congelado && congelado.g === g && congelado.turn === g.turn) setRetenido(congelado);
    else congelado = null;
    avisaRetenido = setRetenido;
    return () => {
      mounted.current = false;
      if (avisaRetenido === setRetenido) avisaRetenido = null;
    };
  }, []);
  const warnings = alerts(g).filter((a) => a.sev !== 'idea').slice(0, 3);
  const plan = planGobierno(g);
  const dossier = circeDossier(g);
  const dossierPending = dossier && dossier.items.some((it) => reviewableOperation(g, dossier, it));
  const running = !!plan && (plan.status === 'activo' || plan.status === 'bloqueado');
  const job = plan?.job && queueOf(g).find((j) => j.id === plan.job);
  const sendToRooms = (items: CirceDraftItem[]) => {
    const current = circeDossier(g);
    if (briefInFlight(g) || (current && current.items.some((it) => reviewableOperation(g, current, it)))) {
      setResult(L('Ya hay un parte pendiente. Revísalo antes de preparar otro.', 'A brief is already pending. Review it before drafting another.'));
    } else publishCirceDossier(g, items);
    if (mounted.current) onOperations();
  };
  const accept = (option: ReturnType<typeof opcionesGobierno>[number]) => {
    if (!proposal?.resource) return;
    setResult(proposal.turn === g.turn ? iniciarPlan(g, proposal.resource, option, total) : L('El turno ha cambiado. Solicita el plan otra vez.', 'The turn has changed. Request the plan again.'));
    setProposal(null);
    refresh((n) => n + 1);
  };
  const submit = async () => {
    const objective = text.trim();
    if (!objective || busy || thinking) return;
    setText('');
    const simple = objective.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/[.!]/g, '');
    if (/^(cancelar|cancela|rechazo|no|cancel|decline)$/.test(simple) && (order || proposal || lote)) {
      setOrder(null);
      setProposal(null);
      setLote(null);
      setResult(L('Propuestas pendientes descartadas.', 'Pending proposals discarded.'));
      return;
    }
    if (/^(si|acepto|confirmo|confirmar|todas|yes|accept|confirm|all)$/.test(simple) && lote && !order) {
      confirmAll();
      return;
    }
    if (/^(si|acepto|confirmo|confirmar|yes|accept|confirm)$/.test(simple) && order) {
      setResult(ejecutarOrden(g, order));
      setOrder(null);
      refresh((n) => n + 1);
      return;
    }
    const count = simple.match(/^([1-5])\s+(?:obras?|projects?)$/);
    if (proposal && count) {
      setTotal(Number(count[1]));
      setResult(L(`Límite cambiado a ${count[1]} obras. Elige una opción.`, `Limit changed to ${count[1]} projects. Choose an option.`));
      return;
    }
    const chosen = simple.match(/^(?:(?:acepto|elige|elegir|accept|choose)\s+)?(?:la\s+)?(?:opcion|option)\s+([1-4])$/);
    if (proposal && chosen) {
      const option = proposal.options[Number(chosen[1]) - 1];
      if (option && !running) accept(option);
      else setResult(L('Esa opción no está disponible o ya hay un plan activo.', 'That option is unavailable or a plan is already active.'));
      return;
    }
    // Los lectores locales reconocen una sola orden y sus búsquedas aproximadas pueden tragarse el final.
    const compound = nextOrder.test(objective.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
    const parsed = compound ? { handled: false } : interpretarOrden(g, objective);
    if (parsed.handled) {
      setProposal(null);
      setLote(null);
      if (parsed.proposal && requiresRoom(parsed.proposal)) {
        setOrder(null);
        setResult('');
        sendToRooms([{ kind: 'orden', t: objective, p: parsed.proposal }]);
        return;
      }
      setOrder(parsed.proposal ?? null);
      setResult(parsed.message ?? '');
      return;
    }
    setOrder(null);
    setResult('');
    const mining = !/[?¿]/.test(objective) && simple.match(/^(?:(?:quiero|necesito|i want)(?: to)?\s+)?(?:(?:minar|mina|extraer|extrae|producir|produce|mine)\s+)?(oro|gold|diamantes?|diamonds?|agua|water|alimentos?|comida|food|ceramita|ceramite|adamantium)$/);
    const resource = mining && mining[0] !== mining[1] ? resources.find((r) => r.words.test(mining[1]))?.resource : null;
    if (resource) {
      setLote(null);
      setProposal({ objective, resource, options: opcionesGobierno(g, resource).slice(0, 4), turn: g.turn });
      onDiscuss(objective);
      return;
    }
    setProposal(null);
    // Circe contesta y, a la vez, DeepSeek saca de lo que pides las órdenes concretas (nada se ejecuta sin confirmar)
    onDiscuss(objective);
    if (/[?¿]\s*$/.test(objective) && !pidePlan(objective)) return; // una pregunta: solo charla
    await prepareBatch(objective, compound || pareceOrden(objective, g));
  };
  const prepareBatch = async (source: string | typeof dialogue, showEmpty: boolean) => {
    const turn = g.turn;
    congelado = null;
    setRetenido(null);
    setOrder(null);
    setProposal(null);
    setLote(null);
    setResult('');
    setThinking(true);
    const draft = await traducirLote(g, source).finally(() => setThinking(false));
    if (gstate() !== g || g.turn !== turn) {
      setResult(L('La partida o el turno han cambiado. Solicita de nuevo las órdenes.', 'The campaign or turn has changed. Request the orders again.'));
      return;
    }
    if (!draft) {
      if (showEmpty) setResult(L('No se pudieron preparar las órdenes. No se ha ejecutado nada.', 'Orders could not be drafted. Nothing was executed.'));
      return;
    }
    const items: CirceDraftItem[] = [];
    for (const t of draft.orders) {
      const m = t.match(/^quiero minar\s+(.+)$/i);
      if (m) {
        const r = resources.find((x) => x.words.test(m[1]));
        if (r && !items.some((x) => x.kind === 'plan' && x.resource === r.resource)) items.push({ kind: 'plan', resource: r.resource, t });
        else if (!r) items.push({ kind: 'fallo', t, msg: L('Recurso no reconocido.', 'Unrecognized resource.') });
        continue;
      }
      const pr = interpretarOrden(g, t);
      const same = pr.proposal?.description.match(/(\d+) % (?:al|to) (\d+) %/); // presupuesto que no cambia nada
      if (pr.proposal && !(same && same[1] === same[2]) && !items.some((x) => x.kind === 'orden' && x.p.description === pr.proposal!.description)) items.push({ kind: 'orden', p: pr.proposal, t });
      // lo que no se puede hacer también se ve, con el porqué (antes se perdía en silencio)
      else if (!pr.proposal) items.push({ kind: 'fallo', msg: pr.message ?? L('No sé convertir esto en una orden del juego.', 'I cannot turn this into a game order.'), t });
    }
    for (const msg of draft.blocked) items.push({ kind: 'fallo', t: '', msg });
    const enSala = items.length > 0 && (typeof source !== 'string' || items.some((it) => it.kind === 'orden' && requiresRoom(it.p)));
    if (items.length && !mounted.current) {
      congelado = { g, turn, items, enSala };
      avisaRetenido?.(congelado);
      return;
    }
    if (enSala) {
      sendToRooms(items);
      return;
    }
    setLote(items.length ? items : null);
    if (!items.length && (draft.orders.length || showEmpty)) setResult(L('Circe no encontró órdenes concretas para confirmar.', 'Circe found no concrete orders to confirm.'));
  };
  // (las órdenes se ejecutan aquí, fuera del setState: un actualizador puede llamarse dos veces)
  const runItem = (k: number) => {
    const it = lote?.[k];
    if (!lote || !it || it.done || it.kind !== 'orden') return;
    const done = ejecutarOrden(g, it.p);
    setLote(lote.map((x, n) => (n === k ? { ...x, done } : x)));
  };
  const dropItem = (k: number) => setLote((l) => l?.map((it, n) => n === k && !it.done ? { ...it, done: L('Descartada.', 'Discarded.') } : it) ?? null);
  const confirmAll = () => {
    if (!lote) return;
    setLote(lote.map((it) => it.done || it.kind !== 'orden' ? it : { ...it, done: ejecutarOrden(g, it.p) }));
    refresh((n) => n + 1);
  };
  const gal = galaxy(g);
  const RES_NAME: Record<RecursoGobierno, () => string> = {
    oro: () => L('oro', 'gold'),
    diamantes: () => L('diamantes', 'diamonds'),
    agua: () => L('agua', 'water'),
    alimentos: () => L('alimentos', 'food'),
    ceramita: () => L('ceramita', 'ceramite'),
    adamantium: () => 'adamantium',
  };
  const contacts = RIVALS.filter((f) => dip(g).rel[f].contact);
  const pending = contacts.reduce((a, f) => a + dip(g).calls.filter((c) => c.fac === f && c.state === 'pendiente' && !c.mine).length, 0);
  return (
    <section className={`space-y-1.5 rounded-lg border border-red-800/60 bg-black/50 ${big ? 'flex h-full flex-col p-4 text-[14px]' : 'p-2 text-[12px]'}`}>
      {/* la sala: avisos, delegaciones, plan y ayuda, plegados para que el chat respire */}
      <details className={`group ${big ? 'min-h-0 flex-1 overflow-y-auto' : ''}`} open={big || undefined}>
        <summary className="flex cursor-pointer items-center gap-2 font-display font-bold uppercase tracking-wider text-red-300">
          🏛 {L('Sala de gobierno', 'Government chamber')}
          {warnings.length > 0 && <span className="rounded bg-red-900/70 px-1 text-[10px] text-red-100">☩ {warnings.length}</span>}
          {pending > 0 && <span className="animate-pulse rounded bg-red-700 px-1 text-[10px] text-white">📡 {pending}</span>}
          {plan && running && <span className="rounded border border-red-600/60 px-1 text-[10px] text-red-200">🜏 {RES_NAME[plan.resource]()} {plan.completed}/{plan.total}</span>}
          <span className="ml-auto text-[10px] text-slate-500 group-open:hidden">▸</span>
          <span className="ml-auto hidden text-[10px] text-slate-500 group-open:inline">▾</span>
        </summary>
        <div className={`mt-1.5 space-y-2 pr-1 ${big ? '' : 'max-h-[38vh] overflow-y-auto'}`}>
          <div className="flex items-center gap-2 text-slate-300">
            <Foto dir="retratos" k="circe" sign="🜏" name="Circe" className="h-8 w-8" round label={false} />
            <Foto dir="retratos" k="cogitadora" sign="☩" name={L('Cogitadora', 'Cogitator')} className="h-8 w-8" round label={false} />
            <span>{L('Circe y la Cogitadora esperan tus órdenes.', 'Circe and the Cogitator await your orders.')}</span>
          </div>
          <div className="text-slate-300">
            <b className="text-red-200">☩ {L('La Cogitadora advierte:', 'The Cogitator advises:')}</b>{' '}
            {warnings.length ? warnings.map((a) => a.text).join(' ') : L('No hay avisos urgentes por ahora.', 'There are no urgent warnings right now.')}
          </div>
          <div className="rounded border border-white/10 p-2">
            <b className="text-red-200">{L('Delegaciones', 'Delegations')}</b>
            {contacts.length === 0 ? (
              <div className="text-slate-400">{L('Aún no hay delegaciones: establece contacto explorando.', 'No delegations yet: make contact by exploring.')}</div>
            ) : (
              contacts.map((f) => (
                <div key={f} className="mt-1 flex items-center gap-1">
                  <span className="flex-1">
                    {LEADER[f].sign} {LEADER[f].name} · {TREATY_INFO[dip(g).rel[f].treaty].name}
                    {dip(g)
                      .calls.filter((c) => c.fac === f && c.state === 'pendiente' && !c.mine)
                      .map((c) => (
                        <span key={c.id} className="block text-red-200">
                          {L('Propuesta pendiente', 'Pending offer')}: {PKIND[c.p.kind]}
                        </span>
                      ))}
                  </span>
                  <button onClick={() => onDelegation(f)} className="rounded border border-red-700/60 px-1.5 hover:bg-red-950/60">
                    {L('Recibir', 'Receive')}
                  </button>
                </div>
              ))
            )}
          </div>
          {plan && (
            <div className="rounded border border-red-700/50 p-2">
              <b>
                {L('Plan de Circe', "Circe's plan")}: {RES_NAME[plan.resource]()} · {plan.completed}/{plan.total}
              </b>
              <div>{plan.status === 'activo' ? L('En marcha', 'Active') : plan.status === 'bloqueado' ? L('Bloqueado', 'Blocked') : plan.status === 'detenido' ? L('Detenido', 'Stopped') : L('Terminado', 'Completed')}</div>
              {job && (
                <div className="text-slate-400">
                  {job.wait ? L('Esperando materiales.', 'Waiting for materials.') : jobWaiting(g, job) ? L('Esperando turno en la cola.', 'Waiting in the queue.') : jobStalled(g, job) ? L('Esperando nave de construcción.', 'Waiting for a construction ship.') : L(`Obra en marcha: ${job.left} turnos restantes.`, `Construction underway: ${job.left} turns remaining.`)}
                </div>
              )}
              {plan.detail && <div className="text-red-200">{plan.detail}</div>}
              {running && (
                <button onClick={() => (detenerPlan(g), refresh((n) => n + 1))} className="mt-1 rounded border border-red-500/60 px-2 py-1">
                  {L('Detener plan', 'Stop plan')}
                </button>
              )}
              {running && <div className="text-slate-400">{L('Detener no cancela ni reembolsa la obra ya encargada.', 'Stopping does not cancel or refund the project already ordered.')}</div>}
            </div>
          )}
          <details className="text-slate-400">
            <summary className="cursor-pointer text-red-200">{L('Qué órdenes entiende la sala', 'Orders the chamber understands')}</summary>
            <div className="mt-1 space-y-1">
              <div>{L('Dilo con tus palabras («manda la Martillo a Barricada», «cancela la mina de Barricada II»): si no encaja en una forma conocida, Circe la traduce y te pide confirmación. Los nombres valen aproximados si no hay duda.', 'Say it in your own words (“send the Hammer to Barricada”, “cancel the mine on Barricada II”): if it fits no known form, Circe translates it and asks you to confirm. Approximate names work when unambiguous.')}</div>
              <div>{L('Formas: «quiero minar oro», «lanza una sonda a [sistema]», «mueve flota [nombre] a [sistema]», «pon presupuesto de ciencia al 100», «detén el plan», «investiga / encola / desencola [tecnología]», «cancela / sube / baja obra [nombre o id]», «para / avanza / deshaz flota [nombre]», «acepta / rechaza propuesta de [facción o líder]», «coloniza [planeta] en [sistema]», «asigna convoy flota [nombre] entre [sistema] y [sistema]».', 'Forms: “I want to mine gold”, “launch a probe to [system]”, “move fleet [name] to [system]”, “set budget for science to 100”, “stop plan”, “research / queue / unqueue [technology]”, “cancel / raise / lower project [name or id]”, “stop / advance / undo fleet [name]”, “accept / decline offer from [faction or leader]”, “colonize [planet] in [system]”, “assign convoy fleet [name] between [system] and [system]”.')}</div>
              <div>{L('También: «elige opción 2 de expedición en [sistema]», «levanta atalaya en [sistema]», «construye astillero en [sistema]» o «sube nave 2 de cola en [sistema]».', 'Also: “choose option 2 of expedition at [system]”, “build watchtower at [system]”, “build shipyard at [system]”, or “raise ship 2 in queue at [system]”.')}</div>
              <div>{L('Logística: «cancela pedido de suministros en [sistema]». Se revisa en la Asamblea y no anula las obras en cola.', 'Logistics: “cancel supply request at [system]”. Review it in the Assembly; it does not cancel queued construction.')}</div>
              <div>{L('En el mapa: «aprueba política [nombre] en [sistema]», «añade parada [sistema] al convoy [flota]» o «une flota [nombre] a [flota al mando]».', 'On the map: “enact policy [name] at [system]”, “add stop [system] to convoy [fleet]”, or “merge fleet [name] into [command fleet]”.')}</div>
              <div>{L('Imperio: «paga exigencia [sindicato]», «ofrece tratado comercio a [facción]» o «construye relé de transporte en [sistema]». Se revisan en sus salas.', 'Empire: “pay demand [syndicate]”, “offer treaty trade to [faction]”, or “build transport relay at [system]”. Review them in their own rooms.')}</div>
              {queueOf(g).length > 0 && (
                <div>
                  {L('Obras en curso', 'Current projects')}:{' '}
                  {queueOf(g)
                    .map((j) => `${j.id}: ${INST[j.k].name} · ${gal.byId[j.sys]?.bodies.find((b) => b.id === j.body)?.name ?? j.body}`)
                    .join(' · ')}
                </div>
              )}
            </div>
          </details>
        </div>
      </details>
      {(dialogue.length > 0 || dossier) && (
        <div className="flex flex-wrap gap-2">
          {dialogue.length > 0 && !dossierPending && (
            <button disabled={busy || thinking || Boolean(order || proposal || lote)} onClick={() => void prepareBatch(dialogue, true)} className="rounded border border-amber-700 px-3 py-1 text-amber-200 hover:bg-amber-950 disabled:opacity-40">
              {L('Preparar órdenes del mapa con lo hablado', 'Draft map orders from the conversation')}
            </button>
          )}
          {dossier && <button onClick={onOperations} className="rounded border border-amber-700 px-3 py-1 text-amber-200 hover:bg-amber-950">{L('Abrir el parte de Circe', 'Open Circe’s operations brief')}</button>}
        </div>
      )}
      {lote && (
        <div className="max-h-[42vh] space-y-1 overflow-y-auto rounded border border-red-600/60 bg-red-950/25 p-2">
          <div className="flex items-center gap-2">
            <b className="text-red-200">🜏 {L('Órdenes que Circe ha formulado', 'Orders Circe has drafted')}</b>
            <span className="ml-auto text-[11px] text-slate-400">{L('nada se ejecuta sin tu confirmación', 'nothing runs without your confirmation')}</span>
          </div>
          {lote.map((it, k) => (
            <div key={k} className="flex items-start gap-2 border-t border-white/10 pt-1">
              <span className="font-mono text-[11px] text-red-400">{k + 1}.</span>
              <span className="min-w-0 flex-1">
                {it.kind === 'orden' ? (
                  it.p.description
                ) : it.kind === 'fallo' ? (
                  <span className="text-slate-400">
                    {it.t && <s>{it.t}</s>} <span className="block text-[11px] text-red-300">⚠ {it.msg}</span>
                  </span>
                ) : (
                  `⛏ ${L('Plan de minería', 'Mining plan')}: ${RES_NAME[it.resource]()} — ${L('elige la obra y cuántas', 'choose the project and how many')}`
                )}
                {it.done && <span className="block text-[11px] text-emerald-300">{it.done}</span>}
              </span>
              {!it.done &&
                it.kind !== 'fallo' &&
                (it.kind === 'orden' ? (
                  <span className="flex shrink-0 gap-1">
                    <button onClick={() => (runItem(k), refresh((n) => n + 1))} className="rounded bg-red-700 px-2 py-0.5 font-bold hover:bg-red-600">
                      ✓
                    </button>
                    <button onClick={() => dropItem(k)} className="rounded border border-white/20 px-2 py-0.5">
                      ✕
                    </button>
                  </span>
                ) : (
                  <button
                    onClick={() => (setProposal({ objective: it.t, resource: it.resource, options: opcionesGobierno(g, it.resource).slice(0, 4), turn: g.turn }), setLote((l) => l?.map((x, n) => n === k ? { ...x, done: L('Opciones abajo ↓', 'Options below ↓') } : x) ?? null))}
                    className="shrink-0 rounded border border-red-600/60 px-2 py-0.5 hover:bg-red-900/40"
                  >
                    {L('Ver opciones', 'See options')}
                  </button>
                ))}
            </div>
          ))}
          <div className="flex gap-1 border-t border-white/10 pt-1.5">
            {lote.some((it) => !it.done && it.kind === 'orden') && (
              <button onClick={confirmAll} className="rounded bg-red-700 px-3 py-1 font-bold hover:bg-red-600">
                {L('Confirmar todas', 'Confirm all')}
              </button>
            )}
            <button onClick={() => setLote(null)} className="rounded border border-white/20 px-3 py-1">
              {lote.every((it) => it.done || it.kind === 'fallo') ? L('Cerrar', 'Close') : L('Descartar el resto', 'Discard the rest')}
            </button>
          </div>
        </div>
      )}
      {order && (
        <div className="rounded border border-red-600/60 bg-red-950/30 p-2">
          <div className="text-red-100">{order.description}</div>
          <div className="text-slate-400">{L('Escribe «confirmo» o «cancelar», o usa los botones.', 'Write “confirm” or “cancel”, or use the buttons.')}</div>
          <button onClick={() => (setResult(ejecutarOrden(g, order)), setOrder(null), refresh((n) => n + 1))} className="mr-1 rounded bg-red-700 px-2 py-1 font-bold hover:bg-red-600">
            {L('Confirmar', 'Confirm')}
          </button>
          <button onClick={() => (setOrder(null), setResult(L('Propuesta descartada.', 'Proposal discarded.')))} className="rounded border border-white/20 px-2 py-1">
            {L('Cancelar', 'Cancel')}
          </button>
        </div>
      )}
      {proposal && (
        <div className="max-h-[34vh] space-y-1.5 overflow-y-auto border-t border-white/10 pt-2">
          <div className="text-red-200">
            {L('Objetivo:', 'Objective:')} {proposal.objective}
          </div>
          <div className="text-slate-400">{L('Elige la primera obra y el límite total («2 obras», «acepto opción 1» o los controles). Circe encargará las demás una por una si hay materiales y nave.', 'Choose the first project and total limit (“2 projects”, “accept option 1” or the controls). Circe orders the rest one at a time if materials and ships are available.')}</div>
          {proposal.resource && (
            <label className="block">
              {L('Máximo de obras', 'Maximum projects')}{' '}
              <select value={total} onChange={(e) => setTotal(Number(e.target.value))} className="rounded bg-black p-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          )}
          {!proposal.options.length && !result && <div>{L('No encuentro obras viables ahora. Revisa tecnología, territorio sondeado, huecos y mano de obra.', 'I cannot find a feasible project now. Check technology, surveyed territory, slots, and labor.')}</div>}
          {proposal.options.map((o, index) => {
            const body = gal.byId[o.sys]?.bodies.find((b) => b.id === o.body);
            if (!body) return null;
            const d = INST[o.kind];
            const ship = needsShip(g, o);
            return (
              <div key={`${o.sys}:${o.body}:${o.kind}:${o.slot ?? 'new'}`} className="rounded border border-white/10 bg-black/30 p-2">
                <b>
                  {L('Opción', 'Option')} {index + 1}: {d.sign} {d.name} · {body.name}, {gal.byId[o.sys].name}
                </b>
                <div>
                  {L('Nivel', 'Level')} {o.level} · {L('coste', 'cost')} {bagText(levelCost(d, o.level))} · {L('mano de obra', 'labor')} {fmt(d.labor)}
                </div>
                <div>
                  {L('Producción base al terminar, por turno', 'Base output per turn when finished')}: {bagText(d.out(body, o.level))} · {L('obra', 'construction')}: {buildTurns(g, o.sys, o.level)} {L('turnos', 'turns')}
                </div>
                <div className="text-slate-400">
                  {L('El rendimiento real depende de la economía. La obra puede esperar materiales', 'Actual output depends on the economy. Construction may wait for materials')}
                  {ship ? (buildersAt(g, o.sys) ? L(' y una nave disponible.', ' and an available ship.') : L(' y necesita una nave de construcción en el sistema.', ' and requires a construction ship in the system.')) : '.'}
                </div>
                <button disabled={running} onClick={() => accept(o)} className="mt-1 rounded bg-red-700 px-2 py-1 font-bold hover:bg-red-600 disabled:opacity-40">
                  {L('Aceptar y encargar', 'Accept and order')}
                </button>
              </div>
            );
          })}
        </div>
      )}
      {retenido && !lote && (
        <div role="status" className="rounded border border-amber-500/40 bg-amber-950/40 p-2 text-amber-100">
          {L('Circe dejó las órdenes preparadas cuando saliste, pero la conversación no había terminado: debes terminarla antes de que pasen a las salas.', 'Circe left the orders drafted when you walked out, but the conversation was not finished: you must finish it before they go to the rooms.')}
          <button
            onClick={() => {
              congelado = null;
              setRetenido(null);
              if (retenido.enSala) sendToRooms(retenido.items);
              else setLote(retenido.items);
            }}
            className="ml-2 rounded border border-amber-400/60 px-2 py-0.5 text-[11px] font-bold hover:bg-amber-900/50"
          >
            {L('Terminar la conversación', 'Finish the conversation')}
          </button>
        </div>
      )}
      {result && (
        <div role="status" className="text-red-100">
          {result}
        </div>
      )}
      {thinking && <div className="text-[11px] italic text-slate-400">{L('🜏 Circe interpreta tu orden…', '🜏 Circe interprets your order…')}</div>}
      {/* la caja de escribir, siempre abajo: Enter envía, Mayús+Enter salta de línea */}
      <div className="flex gap-1">
        <textarea
          id="objetivo-gobierno"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void submit();
            }
          }}
          maxLength={1500}
          rows={big ? 3 : 1}
          autoFocus={big}
          placeholder={big ? L('Escribe tus órdenes, mi Rey: «manda la Aurora a Barricada», «investiga Pozos Hondos», «quiero minar oro»… o simplemente habla con Circe.', 'Write your orders, my King: “send the Aurora to Barricada”, “research Deep Wells”, “I want to mine gold”… or just talk to Circe.') : L('Habla con Circe o dale una orden…', 'Talk to Circe or give an order…')}
          className={`flex-1 resize-none rounded border border-white/15 bg-black/60 ${big ? 'px-3 py-2 text-[16px]' : 'px-2 py-1 text-[12px]'}`}
        />
        <button onClick={() => void submit()} disabled={busy || thinking || !text.trim()} className="rounded bg-red-800 px-3 text-[12px] font-bold hover:bg-red-700 disabled:opacity-40">
          ➤
        </button>
      </div>
    </section>
  );
}
