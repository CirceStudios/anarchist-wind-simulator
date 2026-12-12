import type { GState } from './estado';

type Result = 'success' | 'failed' | 'captured' | 'aborted';
type Milestone = { destination?: string; completed?: { day: number; destination?: string; result?: Result } };
type Log = { next: number; entries: Record<string, Milestone> };
const ext = (g: GState) => g as GState & { hitosCirce?: Log };

export function watchMilestone(g: GState, destination?: string, key?: string): string {
  const log = ext(g).hitosCirce ??= { next: 0, entries: {} };
  const id = key ?? `op${++log.next}`;
  log.entries[id] ??= { destination };
  return id;
}

export function completeMilestone(g: GState, id?: string, destination?: string, result?: Result) {
  const entry = id && ext(g).hitosCirce?.entries[id];
  if (!entry || (entry.destination !== undefined && entry.destination !== destination)) return;
  entry.completed ??= { day: g.turn, destination, result };
}

export const milestoneOutcome = (g: GState, id: string) => ext(g).hitosCirce?.entries[id]?.completed;
export const researchMilestone = (id: string) => `tech:${id}`;
