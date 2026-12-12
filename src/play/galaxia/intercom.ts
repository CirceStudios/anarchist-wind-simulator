import { L } from '../../i18n';
import type { GState } from './estado';

type Raid = {
  day: number;
  fleet: string;
  name: string;
  site: string;
  destination: string;
  percent: number;
  delivery?: number;
};
type PromiseOfProbe = { destination: string; until: number; launched?: number };
type State = { raid?: Raid; promise?: PromiseOfProbe; appointments: Record<string, number | 'seen'> };
export type Meeting = {
  id: string;
  who: 'Circe' | 'Ysolda' | 'Dama';
  room: 'cuartel' | 'asamblea' | 'aposentos-dama' | 'biblioteca';
  title: string;
  text: string;
  expires?: number;
  destination?: string;
  regular?: boolean;
};

export const DAWN_MEETING = 'first-dawn';
export const meetingDoor = (m: Meeting) => m.room === 'aposentos-dama' ? 'aposentos' : m.room;
const ext = (g: GState) => g as GState & { intercom?: State };
const state = (g: GState) => (ext(g).intercom ??= { appointments: {} });
const windowOf = (raid: Raid) => raid.day + 3;

export function promiseProbe(g: GState, destination: string): PromiseOfProbe | null {
  const s = state(g);
  if (s.promise || g.turn > 2) return null;
  s.appointments[DAWN_MEETING] = 'seen';
  return (s.promise = { destination, until: g.turn + 2 });
}

export function reportPromisedProbe(g: GState, destination: string) {
  const p = ext(g).intercom?.promise;
  if (p?.destination === destination && g.turn <= p.until) p.launched ??= g.turn;
}
export const promisedProbe = (g: GState): Readonly<PromiseOfProbe> | undefined => ext(g).intercom?.promise;

export function openingMeetings(g: GState, nameOf: (id: string) => string, lead?: string): Meeting[] {
  const s = ext(g).intercom;
  const meetings: Meeting[] = [];
  if (g.turn <= 2) {
    if (s?.appointments[DAWN_MEETING] !== 'seen') {
      meetings.push({
        id: DAWN_MEETING, who: 'Dama', room: 'aposentos-dama', expires: 2, destination: lead,
        title: L('Las dos versiones de la aclamación', 'Two accounts of the acclamation'),
        text: L(
          'Ven a mis aposentos antes de bajar a la mesa de mando. Tengo dos versiones de tu aclamación: la que aplaudieron todos y la que me pidió que guardara la gente del muelle.',
          'Come to my chambers before you go down to the command table. I have two accounts of your acclamation: the one everyone cheered for, and the one the dockworkers asked me to keep.',
        ),
      });
    } else {
      meetings.push({
        id: 'first-briefing', who: 'Circe', room: 'cuartel', expires: 2,
        title: L('El primer mapa', 'The first map'),
        text: L(
          'Padre, ya tienes una galaxia y apenas unas naves. Ven al cuartel: he extendido las cartas de navegación y quiero saber qué frontera miramos primero.',
          'Father, you have a galaxy now and barely a handful of ships. Come to the quarters: I have laid out the navigation charts and want to know which frontier we look at first.',
        ),
      });
    }
  }
  const p = s?.promise;
  if (p && (p.launched !== undefined ? g.turn > p.launched : g.turn > p.until) && g.turn <= p.until + 3) {
    const name = nameOf(p.destination);
    meetings.push({
      id: 'first-promise-reckoning', who: 'Dama', room: 'biblioteca', expires: p.until + 3,
      title: L('La hoja que guardé', 'The page I kept'),
      text: p.launched !== undefined
        ? L(`La sonda de ${name} salió en la jornada ${p.launched}. He añadido la fecha junto a tu palabra. No he escrito que ya haya ruta: lo que cumpliste fue dar el primer paso.`, `The probe for ${name} left on day ${p.launched}. I wrote the date alongside your word. I didn't write that the route was open: the promise you kept was to take the first step.`)
        : L(`Ha pasado el plazo y no salió la sonda de ${name}. No he llevado la hoja a la Asamblea; la palabra me la diste a mí. Ven, y dime si quieres que la guarde todavía.`, `The deadline passed and the probe for ${name} never left. I haven't taken the page to the Assembly; you gave your word to me. Come and tell me whether you still want me to keep it.`),
    });
  }
  return meetings;
}

export function reportConvoyRaid(g: GState, fleet: string, name: string, site: string, destination: string, percent: number) {
  const s = state(g);
  if (s.raid && g.turn <= windowOf(s.raid) + 2) return;
  s.raid = { day: g.turn, fleet, name, site, destination, percent };
}

export function reportConvoyDelivery(g: GState, fleet: string, destination: string) {
  const raid = ext(g).intercom?.raid;
  if (raid && raid.fleet === fleet && raid.destination === destination && g.turn >= raid.day && g.turn < windowOf(raid)) raid.delivery ??= g.turn; // NARR-01: una descarga el mismo día, tras el asalto, también cuenta
}

export function convoyMeetings(g: GState, nameOf: (id: string) => string): Meeting[] {
  const raid = ext(g).intercom?.raid;
  if (!raid || g.turn <= raid.day) return [];
  const id = `convoy-${raid.day}`;
  const site = nameOf(raid.site);
  const destination = nameOf(raid.destination);
  const deadline = windowOf(raid);
  const meetings: Meeting[] = [];
  if (g.turn <= deadline && raid.delivery === undefined) meetings.push({
    id: `${id}-circe`, who: 'Circe', room: 'cuartel', destination: raid.destination, expires: deadline,
    title: L('Una ruta bajo fuego', 'A route under fire'),
    text: L(
      `Padre, el ${raid.name} perdió un ${raid.percent} % de su carga en ${site}. El destino era ${destination}. Ven al cuartel: quiero que miremos la ruta antes de decidir si apartamos naves de combate para escoltarla.`,
      `Father, the ${raid.name} lost ${raid.percent}% of its cargo at ${site}. It was bound for ${destination}. Come to the quarters: I want us to look at the route before we pull warships away to escort it.`,
    ),
  });
  if ((raid.delivery !== undefined || g.turn >= deadline) && g.turn <= deadline + 2) meetings.push({
    id: `${id}-ysolda`, who: 'Ysolda', room: 'asamblea', destination: raid.destination, expires: deadline + 2,
    title: L('La palabra de los muelles', 'Word from the docks'),
    text: raid.delivery !== undefined
      ? L(`Rey, los muelles de ${destination} registraron una nueva descarga del ${raid.name} después del asalto. Ven a contárselo a los delegados. Que haya llegado una vez no significa que la ruta sea segura.`, `King, the docks at ${destination} recorded another delivery from the ${raid.name} after the raid. Come tell the delegates. One arrival does not make the route safe.`)
      : L(`Rey, tras el asalto al ${raid.name} no consta otra descarga suya en ${destination} dentro de las dos jornadas siguientes. Los delegados quieren oír qué piensas hacer. No les prometas otra fecha si aún no la tienes.`, `King, there was no recorded delivery from the ${raid.name} at ${destination} in the two days after the raid. The delegates want to hear what you will do. Don't promise another date unless you have one.`),
  });
  return meetings;
}

export function pendingMeetings(g: GState, meetings: Meeting[]): Meeting[] {
  const appointments = ext(g).intercom?.appointments;
  return meetings.filter(({ id, expires }) => {
    const status = appointments?.[id];
    return status !== 'seen' && (status ?? 0) <= g.turn && (expires === undefined || g.turn <= expires);
  });
}

export function updateMeeting(g: GState, id: string, action: 'later' | 'seen') {
  const s = state(g);
  const entries = Object.entries(s.appointments).filter(([key]) => key !== id).slice(-23);
  s.appointments = Object.fromEntries([...entries, [id, action === 'later' ? g.turn + 1 : 'seen']]);
}
