import { L } from '../../i18n';
import { allyOf } from './comercio';
import { colonyArrival, colonyTravel, settlementBlock } from './colonos';
import { buildersAt, colonyOpen, jobTiming, lackBag, queueOf, worksHere, type Job } from './economia';
import { emp, queueOf as researchQueue, researchBlock, researchNow, researchSources, techCost } from './empireo';
import { bagText, galaxy, ownerOf, probeScanTurns, type GState } from './estado';
import { chance, esp, SPY_HOPS } from './espionaje';
import { etaFrom, fl, fleetById, yardSchedule } from './flotas';
import { planGobierno } from './gobierno';
import { milestoneOutcome, researchMilestone, watchMilestone } from './hitosCirce';
import { frontierObsolete, lg } from './logistica';
import { DYSON_STAGES, mega, projectShare, projectShortage, RELAY_COST, RELAY_TURNS, TERRA } from './megaproyectos';
import type { CirceDraftItem } from './operacionesCirce';
import { techDef } from './tecnologia';

type Track =
  | { kind: 'sonda' | 'nave' | 'obra' | 'rele' | 'dyson' | 'frontera' | 'sitio' | 'colonia'; id: string; sys: string }
  | { kind: 'espia_viaje' | 'espia_mision'; id: string; sys: string; spy: string }
  | { kind: 'terra'; id: string; sys: string; body: string }
  | { kind: 'convoy'; id: string; fleet: string; destination?: string }
  | { kind: 'plan'; id: string }
  | { kind: 'ciencia'; id: string; tech: string };
export type OperationTracking = Track;

const noTrack = () => undefined;
type Linked = { operation?: string };

// Binds to a native order only when the confirmation actually created or changed it.
export function captureOperation(g: GState, item: CirceDraftItem): () => Track | undefined {
  const bind = <T>(entity: Linked, fields: T, destination?: string): T & { id: string } =>
    ({ ...fields, id: (entity.operation = watchMilestone(g, destination)) });
  const added = <T>(list: () => readonly T[]) => {
    const before = new Set(list());
    return () => list().find((v) => !before.has(v));
  };
  if (item.kind === 'plan') {
    const before = planGobierno(g);
    return () => {
      const plan = planGobierno(g);
      if (plan && plan !== before) return { kind: 'plan', id: (plan.operation = watchMilestone(g)) };
    };
  }
  if (item.kind !== 'orden') return noTrack;
  const o = item.p.order;
  if (o.kind === 'nave' || o.kind === 'obra' || o.kind === 'sonda') {
    const found = added<Linked>(() => o.kind === 'nave' ? fl(g).yards[o.sys]?.queue ?? []
      : o.kind === 'obra' ? queueOf(g) : g.probes.filter((p) => p.sys === o.sys));
    return () => {
      const entity = found();
      return entity && bind(entity, { kind: o.kind, sys: o.sys });
    };
  }
  if (o.kind === 'colonia') {
    const found = added(() => Object.values(fl(g).yards).flatMap((y) => y.queue.flatMap((b) => b.dest?.sys === o.sys && b.dest.body === o.body ? [b.dest] : [])));
    return () => {
      const dest = found();
      return dest && bind(dest, { kind: 'colonia' as const, sys: o.sys }, o.sys);
    };
  }
  if (o.kind === 'sitio_cientifico' || (o.kind === 'accion_sector' && (o.action.type === 'puesto' || o.action.type === 'atalaya' || o.action.type === 'avanzada'))) {
    const kind = o.kind === 'sitio_cientifico' ? 'sitio' : 'frontera';
    const found = added<Linked>(() => (kind === 'sitio' ? lg(g).tasks : lg(g).works).filter((x) => x.sys === o.sys));
    return () => {
      const entity = found();
      return entity && bind(entity, { kind, sys: o.sys }, o.sys);
    };
  }
  if (o.kind === 'inteligencia' && 'spy' in o.action) {
    const a = o.action;
    const spy = esp(g).spies.find((s) => s.id === a.spy);
    if (!spy) return noTrack;
    const { path, mission } = spy;
    return () => {
      if (a.type === 'viaje' && spy.path !== path && spy.path.at(-1) === a.to) {
        return { kind: 'espia_viaje', sys: o.sys, spy: spy.id, id: (spy.travelOperation = watchMilestone(g, o.sys)) };
      }
      if (a.type === 'mision' && spy.mission && spy.mission !== mission && spy.mission.kind === a.mission) {
        return bind(spy.mission, { kind: 'espia_mision' as const, sys: o.sys, spy: spy.id }, o.sys);
      }
    };
  }
  if (o.kind === 'investigar' || o.kind === 'encolar') {
    const has = () => emp(g).goal === o.id || researchQueue(g).includes(o.id);
    const before = has();
    return () => !before && has() ? { kind: 'ciencia', tech: o.id, id: watchMilestone(g, undefined, researchMilestone(o.id)) } : undefined;
  }
  const a = o.kind === 'accion_imperio' ? o.action : undefined;
  if (a?.type === 'dyson' || a?.type === 'rele' || a?.type === 'terraformar') {
    const current = () => a.type === 'dyson' ? mega(g).dyson : a.type === 'rele' ? mega(g).relays[a.sys] : mega(g).terra[`${a.sys}:${a.body}`];
    const before = current();
    return () => {
      const created = current();
      if (!created || created === before) return;
      if (a.type === 'terraformar') return { kind: 'terra', sys: a.sys, body: a.body, id: (created.operation = watchMilestone(g)) };
      return bind(created, { kind: a.type, sys: a.sys });
    };
  }
  const third = o.kind === 'accion_mapa' && o.action.type === 'parada' ? { fleet: o.action.fleet, sys: o.sys } : undefined;
  const fleet = o.kind === 'convoy' ? o.fleet : a?.type === 'convoy_aliado' ? a.fleet : third?.fleet;
  if (fleet) {
    const current = () => fleetById(g, fleet)?.convoy;
    const before = current();
    const oldThird = before?.c;
    const destination = a?.type === 'convoy_aliado' ? a.sys : third?.sys;
    return () => {
      const c = current();
      if (!c || (third ? c !== before || c.c !== third.sys || oldThird === third.sys : c === before)) return;
      return { kind: 'convoy', fleet, destination, id: (c.operation = watchMilestone(g, destination)) };
    };
  }
  return noTrack;
}

const estimate = (day: number) => L(`Fin estimado al abrir la jornada ${day} si se mantienen las condiciones.`, `Estimated finish at the start of day ${day} if conditions hold.`);
const absent = () => L('Ya no consta en ejecución; no se ha registrado su finalización.', 'No longer in progress; no completion was recorded.');

export function constructionProgress(g: GState, j: Job, proposed = false): string {
  if (!worksHere(g, j.sys)) return L('Bloqueada: ya no controlas el sector.', 'Blocked: you no longer control this sector.');
  if (j.wait) {
    const lack = bagText(lackBag(g, j.sys, j.wait));
    return lack ? L(`Espera suministros: faltan ${lack}. Sin fecha hasta que se financie.`, `Awaiting supplies: missing ${lack}. No date until funded.`)
      : L('Materiales disponibles; espera que el motor financie la obra al procesar el turno.', 'Supplies available; awaiting funding during turn processing.');
  }
  const timing = jobTiming(g, j, proposed);
  if (!timing) return L(`${j.left} t de trabajo base; sin fecha con los constructores y la cola actuales.`,
    `${j.left} base work turns left; no date with the current builders and queue.`);
  const queue = timing.wait ? L(`Espera estimada antes de iniciar: ${timing.wait} t.`, `Estimated wait before work: ${timing.wait} turns.`)
    : proposed ? L('Puede entrar en obra al procesar el turno.', 'Can start during turn processing.') : L('En condiciones de avanzar.', 'Ready to progress.');
  return `${queue} ${estimate(g.turn + timing.finish)}`;
}

export function scienceProgress(g: GState, id: string, proposal?: 'investigar' | 'encolar'): string | undefined {
  const t = techDef(id, g);
  if (!t) return;
  const e = emp(g);
  const active = researchNow(g);
  if (e.techs.includes(id)) return L('Tecnología disponible.', 'Technology available.');
  if (active?.tech.id === id) return `${L(`Investigando: ${active.prog}/${active.cost} puntos · ${active.inc} por turno.`, `Researching: ${active.prog}/${active.cost} points · ${active.inc} per turn.`)} ${
    active.eta === null ? L('Sin fecha al ritmo actual.', 'No date at the current rate.') : estimate(g.turn + active.eta)}`;
  const queue = researchQueue(g);
  const position = queue.indexOf(id);
  if (!proposal && position < 0) return absent();
  const ahead = proposal === 'investigar' ? [] : [...(active ? [active.tech.id] : []), ...queue.slice(0, position < 0 ? queue.length : position)];
  const names = ahead.map((k) => techDef(k, g)?.name ?? k).join(' → ');
  const blocker = researchBlock(g, id);
  if (ahead.length || blocker) {
    const parts = [
      names && L(`Espera a: ${names}.`, `Waiting for: ${names}.`),
      blocker && L(`Hoy no puede empezar: ${blocker}`, `Cannot start today: ${blocker}`),
      blocker && L('Si sigue bloqueada cuando le toque, el motor la saltará. Sin fecha confirmable aún.', 'If still blocked when reached, the game will skip it. No reliable date yet.'),
      !blocker && L('La fecha depende de las investigaciones anteriores y del coste al empezar.', 'The date depends on earlier research and on the cost when it starts.'),
    ];
    return parts.filter(Boolean).join(' ');
  }
  const inc = researchSources(g).total;
  const progress = proposal === 'investigar' && e.goal ? Math.floor((e.prog ?? 0) / 2) : e.prog ?? 0;
  const missing = Math.max(0, techCost(t, g) - progress);
  if (missing && inc <= 0) return L('Puede empezar, pero no genera conocimiento al ritmo actual.', 'Can start, but the current research income is zero.');
  const turns = Math.max(1, t.coste.turnos, missing ? Math.ceil(missing / inc) : 0);
  return `${L('Puede empezar sin esperar a otra investigación.', 'Can start without waiting for another project.')} ${estimate(g.turn + turns)}`;
}

export function operationProgress(g: GState, t: Track): string {
  const outcome = milestoneOutcome(g, t.id);
  if (outcome) {
    const dest = outcome.destination && galaxy(g).byId[outcome.destination]?.name;
    if (outcome.result === 'aborted') return L(`Abortada en la jornada ${outcome.day}: el objetivo o los medios ya no estaban disponibles.`, `Aborted on day ${outcome.day}: the target or means were no longer available.`);
    if (t.kind === 'espia_mision') {
      const result = outcome.result === 'captured' ? L('Agente capturado', 'Agent captured')
        : outcome.result === 'failed' ? L('Misión fallida; el agente escapó', 'Mission failed; the agent escaped')
          : L('Misión exitosa', 'Mission succeeded');
      return L(`${result} · jornada ${outcome.day}.`, `${result} · day ${outcome.day}.`);
    }
    return t.kind === 'convoy'
      ? L(`Primera entrega real${dest ? ` en ${dest}` : ''}: jornada ${outcome.day}.`, `First actual delivery${dest ? ` at ${dest}` : ''}: day ${outcome.day}.`)
      : L(`Cumplido en la jornada ${outcome.day}.`, `Completed on day ${outcome.day}.`);
  }
  switch (t.kind) {
    case 'colonia': {
      if (!colonyOpen(g, t.sys)) return L('El destino ya no admite la colonia. Sin fecha.', 'The destination no longer accepts the colony. No date.');
      const fleet = fl(g).fleets.find((f) => f.colon?.operation === t.id);
      const noFoundingDate = L('La fundación se comprueba al llegar.', 'Founding is checked on arrival.');
      if (fleet?.colon) {
        if (!(fleet.ships.colonia ?? 0)) return absent();
        if (fleet.at === t.sys && !fleet.prog) {
          const why = settlementBlock(g, fleet, fleet.colon);
          return why ? L(`Colonos en destino: ${why} Sin fecha de fundación.`, `Settlers have arrived: ${why} No founding date.`)
            : L('Colonos en destino; pueden fundar la colonia al cierre de esta jornada.', 'Settlers have arrived and can found the colony at the end of this day.');
        }
        const remaining = fleet.wait || !fleet.path.length ? null : etaFrom(g, fleet);
        return typeof remaining === 'number' && Number.isFinite(remaining)
          ? L(`Colonos en viaje: llegada estimada al abrir la jornada ${g.turn + remaining}. ${noFoundingDate}`, `Settlers in transit: estimated arrival at the start of day ${g.turn + remaining}. ${noFoundingDate}`)
          : L(`Colonos en ruta sin fecha fiable.${fleet.wait ? ` ${fleet.wait}` : ''}`, `Settlers in transit without a reliable date.${fleet.wait ? ` ${fleet.wait}` : ''}`);
      }
      for (const [sys, yard] of Object.entries(fl(g).yards)) {
        const index = yard.queue.findIndex((b) => b.dest?.operation === t.id);
        if (index < 0) continue;
        if (ownerOf(g, sys) !== 'anarquia') return L('Astillero perdido: no hay fecha de botadura.', 'Shipyard lost: no launch date.');
        const timing = yardSchedule(g, sys).jobs[index];
        if (!timing) return absent();
        const travel = colonyTravel(g, sys, t.sys);
        const arrival = travel === null ? L('Sin ruta ni fecha de llegada.', 'No route or arrival date.')
          : L(`Llegada estimada al abrir la jornada ${g.turn + colonyArrival(timing.finish, travel)}.`, `Estimated arrival at the start of day ${g.turn + colonyArrival(timing.finish, travel)}.`);
        return L(`Nave colonia en el puesto ${index + 1}; botadura estimada al abrir la jornada ${g.turn + timing.finish}. ${arrival} ${noFoundingDate}`, `Colony ship at position ${index + 1}; estimated launch at the start of day ${g.turn + timing.finish}. ${arrival} ${noFoundingDate}`);
      }
      return absent();
    }
    case 'frontera': {
      const work = lg(g).works.find((w) => w.operation === t.id);
      if (!work) return absent();
      if (frontierObsolete(g, work)) return L('El sector ha cambiado de dueño. La obra no puede completarse en estas condiciones.', 'The sector changed hands. Construction cannot finish under these conditions.');
      if (!buildersAt(g, work.sys)) return L(`Obra detenida: ${work.left} t de trabajo pendientes, sin constructora ni fecha.`, `Construction paused: ${work.left} turns of work left, without a builder or a date.`);
      return estimate(g.turn + work.left);
    }
    case 'sitio': {
      const task = lg(g).tasks.find((x) => x.operation === t.id);
      if (!task) return absent();
      const fleet = fleetById(g, task.fleet);
      if (!fleet || fleet.at !== task.sys || fleet.prog || !fleet.ships.cientifica || fleet.path.length) return L('Trabajo sin fecha: la nave científica debe quedarse en el sitio.', 'No date: the science ship must remain at the site.');
      return estimate(g.turn + task.left);
    }
    case 'espia_viaje': {
      const spy = esp(g).spies.find((s) => s.id === t.spy);
      if (spy?.travelOperation !== t.id || spy.path.at(-1) !== t.sys) return absent();
      const day = g.turn + Math.ceil(spy.path.length / SPY_HOPS);
      return L(`${spy.name} en tránsito: llegada estimada al abrir la jornada ${day}.`, `${spy.name} in transit: estimated arrival at the start of day ${day}.`);
    }
    case 'espia_mision': {
      const spy = esp(g).spies.find((s) => s.id === t.spy);
      if (spy?.mission?.operation !== t.id) return absent();
      const odds = Math.round(chance(g, spy, spy.mission.kind) * 100);
      return L(`${spy.name}: ${spy.mission.left} t pendientes · ${odds} % de éxito con las condiciones actuales.`, `${spy.name}: ${spy.mission.left} turns remaining · ${odds}% chance of success under current conditions.`);
    }
    case 'ciencia': return scienceProgress(g, t.tech) ?? absent();
    case 'obra': {
      const job = queueOf(g).find((j) => j.operation === t.id);
      return job ? constructionProgress(g, job) : absent();
    }
    case 'plan': {
      const plan = planGobierno(g);
      if (plan?.operation !== t.id) return absent();
      const base = L(`${plan.completed}/${plan.total} obras terminadas.`, `${plan.completed}/${plan.total} projects completed.`);
      const job = queueOf(g).find((j) => j.id === plan.job);
      if (plan.status === 'detenido') return `${base} ${L('Plan detenido; no se ordenarán más obras.', 'Plan stopped; no further projects will be ordered.')}`;
      if (plan.status === 'bloqueado') return `${base} ${plan.detail ?? L('Plan bloqueado.', 'Plan blocked.')}`;
      return `${base} ${job ? constructionProgress(g, job) : L('Espera al siguiente procesamiento del plan.', 'Awaiting the next plan update.')}`;
    }
    case 'nave': {
      const yard = fl(g).yards[t.sys], index = yard?.queue.findIndex((b) => b.operation === t.id) ?? -1;
      if (index < 0 || !yard) return absent();
      if (ownerOf(g, t.sys) !== 'anarquia') return L('Cola detenida: el astillero ya no está bajo tu control.', 'Queue paused: the shipyard is no longer under your control.');
      const timing = yardSchedule(g, t.sys).jobs[index];
      if (!timing) return absent();
      return `${L(`Puesto ${index + 1} · ${timing.wait ? `espera ${timing.wait} t` : 'en grada'} · ${yard.queue[index].left} t de construcción.`, `Position ${index + 1} · ${timing.wait ? `waiting ${timing.wait} turns` : 'on the slipway'} · ${yard.queue[index].left} build turns.`)} ${estimate(g.turn + timing.finish)}`;
    }
    case 'sonda': {
      const p = g.probes.find((p) => p.operation === t.id);
      if (!p) return absent();
      const arrive = p.arrive ?? g.turn;
      const earliest = Math.max(g.turn + 1, arrive + probeScanTurns());
      return L(`${g.turn < arrive ? `En viaje hasta la jornada ${arrive}` : 'En el sistema, sondeando'}; resultados estimados al abrir la jornada ${earliest}.`, `${g.turn < arrive ? `In transit until day ${arrive}` : 'In system, surveying'}; results estimated at the start of day ${earliest}.`);
    }
    case 'convoy': {
      const f = fleetById(g, t.fleet), c = f?.convoy;
      if (!f || c?.operation !== t.id) return absent();
      if (c.ally && (ownerOf(g, c.a) !== 'anarquia' || allyOf(g, c.b) !== c.ally))
        return L('El acuerdo ya no permite comerciar por esta ruta.', 'The agreement no longer permits trade on this route.');
      const waiting = L('Aún sin entrega acreditada.', 'No confirmed delivery yet.');
      if (c.ally && !c.deal?.ok) return `${waiting} ${L('Espera a que se cierre el trato en Embajadas.', 'Waiting for the deal to close in the Embassy Hall.')}`;
      if (f.wait) return `${waiting} ${f.wait}`;
      const dest = f.path.at(-1), eta = dest && etaFrom(g, f);
      return `${waiting} ${dest && typeof eta === 'number' && Number.isFinite(eta) ? L(`Trayecto actual: ${eta} t hasta ${galaxy(g).byId[dest].name}; llegar no garantiza descargar.`, `Current leg: ${eta} turns to ${galaxy(g).byId[dest].name}; arrival does not guarantee delivery.`) : L('Sin fecha de entrega: depende de la carga y la demanda.', 'No delivery date: depends on cargo and demand.')}`;
    }
    case 'dyson':
    case 'rele':
    case 'terra': {
      const m = mega(g);
      const d = t.kind === 'dyson' ? m.dyson : undefined;
      const r = t.kind === 'rele' ? m.relays[t.sys] : undefined;
      const terraform = t.kind === 'terra' ? m.terra[`${t.sys}:${t.body}`] : undefined;
      if ((d ?? r ?? terraform)?.operation !== t.id) return absent();
      if (ownerOf(g, t.sys) !== 'anarquia') return L('Proyecto bloqueado: sector fuera de control.', 'Project blocked: sector no longer controlled.');
      const stage = d && DYSON_STAGES[d.stage];
      const def = stage ?? (terraform ? TERRA[terraform.kind] : { cost: RELAY_COST, turns: RELAY_TURNS });
      const left = r?.left ?? (def.turns - (d?.prog ?? terraform?.prog ?? 0));
      const label = d ? L(`Etapa ${d.stage + 1}/${DYSON_STAGES.length}: quedan ${left} t de trabajo.`, `Stage ${d.stage + 1}/${DYSON_STAGES.length}: ${left} work turns left.`)
        : L(`Quedan ${left} t de trabajo.`, `${left} work turns left.`);
      if (!terraform && !buildersAt(g, t.sys)) return `${label} ${L('Parado: falta una constructora en órbita.', 'Stalled: no construction ship in orbit.')}`;
      const share = projectShare(def.cost, def.turns);
      const lack = bagText(projectShortage(g, t.sys, share));
      if (lack) return `${label} ${L(`Falta ${lack} para el próximo turno de obra.`, `Missing ${lack} for the next work turn.`)}`;
      const required = Object.fromEntries(Object.entries(share).map(([k, v]) => [k, (v ?? 0) * left]));
      if (Object.keys(projectShortage(g, t.sys, required)).length)
        return `${label} ${L('Puede avanzar, pero necesita más suministros para terminar. Sin fecha fiable.', 'Can progress, but needs more supplies to finish. No reliable date.')}`;
      return `${label} ${d ? L('Para cerrar esta etapa:', 'For this stage:') : ''} ${estimate(g.turn + left)}`;
    }
  }
}
