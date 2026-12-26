export const PARTS = ['broth', 'meat', 'sauce', 'service'] as const;
export type Part = (typeof PARTS)[number];
export const PART_NAMES: Record<Part, string> = { broth: 'Broth', meat: 'Meat', sauce: 'Sauce bar', service: 'Service' };
export type Score = number | 'none' | null;
export type Scores = Record<Part, Score>;
export const NO_SCORES: Scores = { broth: null, meat: null, sauce: null, service: null };
export const TIPS = [0, 12, 15, 18, 20];

/** Whole cents from "231.4", "231.40", "231,40" or "$231.40"; null if not 0.01 to 99,999.99. */
export function parseMoney(text: string): number | null {
  const m = /^\$?\s*(\d+)(?:[.,](\d{1,2}))?$/.exec(text.trim());
  if (!m) return null;
  const cents = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
  return cents >= 1 && cents <= 9_999_999 ? cents : null;
}

export function parsePeople(text: string): number | null {
  const n = /^\d+$/.test(text.trim()) ? Number(text) : 0;
  return n >= 1 && n <= 99 ? n : null;
}

/** Alcohol with 13% tax and the tip is more than the bill. Integer arithmetic, in hundredths of a cent. */
export function alcoholTooBig(bill: number | null, alcohol: number | null, tip: number): boolean {
  return bill !== null && alcohol !== null && alcohol * (113 + tip) > bill * 100;
}

/** Price per person in cents, without alcohol and its tax and tip. */
export function priceEach(bill: number | null, people: number | null, alcohol: number | null, tip: number): number | null {
  if (bill === null || people === null || alcoholTooBig(bill, alcohol, tip)) return null;
  return (bill * 100 - (alcohol ?? 0) * (113 + tip)) / (100 * people);
}

export const dollars = (cents: number) => `$${Math.round(cents / 100)}`;

/** `distance` is from the pot's centre, as a fraction of the inner radius. */
export function scoreAt(distance: number): number {
  return Math.min(10, Math.max(1, Math.ceil(distance * 10 - 1e-9)));
}

/** Visits newest first. A later visit replaces a part only if it scored it or said None. */
export function latestScores(visits: { scores: Scores }[]): Scores {
  const latest = { ...NO_SCORES };
  for (const part of PARTS) latest[part] = visits.find((v) => v.scores[part] !== null)?.scores[part] ?? null;
  return latest;
}

export const scoreText = (s: Score) => (s === null ? 'not scored' : s === 'none' ? 'none' : `${s} out of 10`);
