import { isSaveRecord } from './crusadeSave.ts';

export type Visibility = Record<string, { hidden: boolean; at: number; id: string }>;

export function archiveVisibility(legacy: unknown, operations: unknown): Visibility {
  const out: Visibility = Object.create(null);
  if (Array.isArray(legacy)) for (const key of legacy) if (typeof key === 'string') out[key] = { hidden: true, at: 0, id: '' };
  if (isSaveRecord(operations)) for (const [key, op] of Object.entries(operations))
    if (isSaveRecord(op) && typeof op.hidden === 'boolean' && typeof op.at === 'number' && Number.isFinite(op.at) && typeof op.id === 'string')
      out[key] = { hidden: op.hidden, at: op.at, id: op.id };
  return out;
}

export const visibilityKey = (entry: { id: string; about: string; key?: string }) => entry.key ? `${entry.about}:${entry.key}` : `entry:${entry.id}`;

export const hiddenKeysOf = (visibility: Visibility) => Object.keys(visibility).filter((key) => visibility[key].hidden);
