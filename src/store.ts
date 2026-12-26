import { PARTS, type Scores } from './rules';

export const KEY = 'hotpot-bbq-tracker';
export const BAD_KEY = `${KEY}.unreadable`;

export type Meal = 'lunch' | 'dinner';

export interface Visit {
  id: string;
  savedAt: string;
  date: string;
  meal: Meal;
  scores: Scores;
  bill: number | null;
  people: number | null;
  alcohol: number | null;
  tip: number;
  currency: 'CAD';
  who: 'me';
  type: 'hotpot';
  note: string;
  seconds: number;
}

export interface Draft {
  date: string;
  meal: Meal;
  scores: Scores;
  history: Scores[];
  bill: string;
  people: string;
  alcohol: string;
  tip: number;
  note: string;
  ms: number;
}

/** `visits` is newest first. */
export interface Data {
  v: 1;
  visits: Visit[];
  draft: Draft | null;
  tip: number;
}

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;

const empty = (): Data => ({ v: 1, visits: [], draft: null, tip: 15 });

const hasScores = (x: any) => PARTS.every((p) => x?.scores?.[p] !== undefined);

function parse(text: string): Data {
  const d = JSON.parse(text);
  const ok =
    d?.v === 1 &&
    typeof d.tip === 'number' &&
    Array.isArray(d.visits) &&
    d.visits.every((v: any) => hasScores(v) && typeof v.date === 'string') &&
    (d.draft === null || (hasScores(d.draft) && Array.isArray(d.draft.history) && typeof d.draft.bill === 'string'));
  if (!ok) throw new Error('not tracker data');
  return d;
}

/** `writable` is false when unreadable text could not be copied, so that it is never overwritten. */
export function load(storage: () => Storage): { data: Data; unreadable: boolean; writable: boolean } {
  let text: string | null = null;
  try {
    text = storage().getItem(KEY);
    return { data: text === null ? empty() : parse(text), unreadable: false, writable: true };
  } catch {
    let writable = true;
    if (text !== null) {
      try {
        storage().setItem(BAD_KEY, text);
      } catch {
        writable = false;
      }
    }
    return { data: empty(), unreadable: text !== null && writable, writable };
  }
}

export function save(storage: () => Storage, data: Data): boolean {
  try {
    storage().setItem(KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}
