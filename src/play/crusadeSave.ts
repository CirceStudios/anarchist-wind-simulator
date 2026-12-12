export const isSaveRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
export const saveDeadline = () => AbortSignal.timeout(15_000);
export const isSlotId = (id: unknown): id is string => typeof id === 'string' && /^[a-z0-9-]{1,40}$/.test(id);
const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const strings = (v: unknown): boolean => Array.isArray(v) && v.every((x) => typeof x === 'string');

export type SlotSnapshot = {
  v: 1;
  rev: number;
  slot?: string;
  name?: string;
  updated?: number;
  generation?: string;
  writeId?: string;
  crusade?: Record<string, unknown>;
};

// Legacy version 1 saves can omit fields introduced after they were created.
export function isSlotSnapshot(value: unknown): value is SlotSnapshot {
  if (!isSaveRecord(value) || value.v !== 1 || !finite(value.rev) || !Number.isSafeInteger(value.rev) || value.rev < 0) return false;
  if (value.slot !== undefined && !isSlotId(value.slot)) return false;
  if (value.generation !== undefined && !isSlotId(value.generation)) return false;
  if (value.writeId !== undefined && !isSlotId(value.writeId)) return false;
  if (value.name !== undefined && typeof value.name !== 'string') return false;
  if (value.updated !== undefined && !finite(value.updated)) return false;
  for (const k of ['judged', 'blessings', 'recuerdos']) if (value[k] !== undefined && !strings(value[k])) return false;
  for (const k of ['verdicts', 'offenses', 'curses', 'chat', 'retos']) if (value[k] !== undefined && (!Array.isArray(value[k]) || !value[k].every(isSaveRecord))) return false;
  for (const k of ['favor', 'units', 'trato', 'juicio', 'almas']) if (value[k] !== undefined && !isSaveRecord(value[k])) return false;
  if (value.warp !== undefined && !finite(value.warp)) return false;
  const c = value.crusade;
  return c === undefined || (isSaveRecord(c) && c.v === 2 && finite(c.seed) && finite(c.turn) && finite(c.threat) &&
    isSaveRecord(c.owner) && isSaveRecord(c.garrison) && isSaveRecord(c.known) && isSaveRecord(c.res) &&
    strings(c.explored) && Array.isArray(c.probes) && c.probes.every(isSaveRecord) && Array.isArray(c.log) && c.log.every(isSaveRecord));
}
