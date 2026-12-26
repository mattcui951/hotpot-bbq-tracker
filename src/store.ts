import { NO_SCORES, PARTS, parseMoney, parsePeople, type Scores } from './rules';

export const KEY = 'hotpot-bbq-tracker';
export const BAD_KEY = `${KEY}.unreadable`;

export type Meal = 'lunch' | 'dinner';
/** One person, or everyone at the table. */
export type Who = 'me' | 'table';
/** The step after the four questions. */
export const BILL_STEP = PARTS.length;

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
  who: Who;
  type: 'hotpot';
  note: string;
  seconds: number;
}

/** Money is in cents, 0 while not typed. */
export interface Draft {
  way: Who;
  step: number;
  scores: Scores;
  bill: number;
  drinks: number;
  people: number | null;
  tip: number;
  date: string;
  meal: Meal;
  ms: number;
  /** The line for next time of a visit that was undone. */
  note: string;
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

/** A draft of the first screen with the pot: its fields were typed text. */
function convert(old: any): Draft {
  const scores: Scores = { ...NO_SCORES, ...old.scores };
  const first = PARTS.findIndex((p) => scores[p] === null);
  return {
    way: 'me',
    step: first < 0 ? BILL_STEP : first,
    scores,
    bill: parseMoney(old.bill) ?? 0,
    drinks: parseMoney(String(old.alcohol ?? '')) ?? 0,
    people: parsePeople(String(old.people ?? '')),
    tip: old.tip,
    date: old.date,
    meal: old.meal,
    ms: old.ms,
    note: '',
  };
}

function parse(text: string): Data {
  const d = JSON.parse(text);
  const old = hasScores(d?.draft) && typeof d.draft.bill === 'string';
  const ok =
    d?.v === 1 &&
    typeof d.tip === 'number' &&
    Array.isArray(d.visits) &&
    d.visits.every((v: any) => hasScores(v) && typeof v.date === 'string') &&
    (d.draft === null || old || (hasScores(d.draft) && typeof d.draft.bill === 'number' && typeof d.draft.step === 'number'));
  if (!ok) throw new Error('not tracker data');
  if (d.draft === null) return d;
  // A draft from before the line was kept has none.
  return { ...d, draft: old ? convert(d.draft) : { note: '', ...d.draft } };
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
