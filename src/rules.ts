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

/** One key of a card machine's pad: digits come in from the right, at most 7 of them. */
export function pressKey(cents: number, key: string): number {
  if (key === 'delete') return Math.floor(cents / 10);
  const next = Number(`${cents}${key}`);
  return next <= 9_999_999 ? next : cents;
}

/** The "8+" button: 8 first, then one more each tap up to 20. A larger number from before stays. */
export function morePeople(people: number | null): number {
  return people === null || people < 8 ? 8 : Math.max(people, Math.min(people + 1, 20));
}

/** Drinks with 13% tax and the tip are more than the bill. Integer arithmetic, in hundredths of a cent. */
export function alcoholTooBig(bill: number | null, alcohol: number | null, tip: number): boolean {
  return bill !== null && alcohol !== null && alcohol * (113 + tip) > bill * 100;
}

/** Price per person in cents, without alcohol and its tax and tip. */
export function priceEach(bill: number | null, people: number | null, alcohol: number | null, tip: number): number | null {
  if (bill === null || people === null || alcoholTooBig(bill, alcohol, tip)) return null;
  return (bill * 100 - (alcohol ?? 0) * (113 + tip)) / (100 * people);
}

export const dollars = (cents: number) => `$${Math.round(cents / 100)}`;

type Rated = { scores: Scores; bill: number | null; people: number | null; alcohol: number | null; tip: number };

/** Visits newest first. A later visit replaces a part only if it scored it or said None. */
export function latestScores(visits: { scores: Scores }[]): Scores {
  const latest = { ...NO_SCORES };
  for (const part of PARTS) latest[part] = visits.find((v) => v.scores[part] !== null)?.scores[part] ?? null;
  return latest;
}

/** A visit's price each in whole dollars. */
export function wholePrice(v: Omit<Rated, 'scores'>): number | null {
  const each = priceEach(v.bill, v.people, v.alcohol, v.tip);
  return each === null ? null : Math.round(each / 100);
}

/** The place as it stands: latest score of each part, and the latest price that is known. */
export function ownPlace(visits: Rated[]) {
  return { scores: latestScores(visits), price: visits.map(wholePrice).find((p) => p !== null) ?? null };
}

/** The three made-up places that are already known. */
export const PLACES: { name: string; price: number; scores: Record<Part, number> }[] = [
  { name: 'Red Lantern', price: 29, scores: { broth: 5, meat: 7, sauce: 9, service: 5 } },
  { name: 'Snow Lamb', price: 35, scores: { broth: 7, meat: 9, sauce: 5, service: 9 } },
  { name: 'Old Ferry', price: 66, scores: { broth: 9, meat: 5, sauce: 7, service: 7 } },
];

export const THIS = 'Copper Crane';

/** The list for one part. `price` is in whole dollars; a `limit` of Infinity is any price. */
export function land(part: Part, limit: number, price: number | null, score: Score) {
  const word = PART_NAMES[part].toLowerCase();
  const all = PLACES.map((p) => ({ name: p.name, price: p.price, score: p.scores[part] }));
  if (typeof score === 'number' && price !== null) all.push({ name: THIS, price, score });
  const rows = all.filter((p) => p.price <= limit).sort((a, b) => b.score - a.score || a.price - b.price);
  const byPrice = [...all].sort((a, b) => a.price - b.price);
  let money: string | null = null;
  if (!rows.length) {
    money = `Nothing up to $${limit}. Cheapest: ${byPrice[0].name}, $${byPrice[0].price}`;
  } else {
    const better = byPrice.find((p) => p.price > limit && p.score > rows[0].score);
    if (better) money = `$${better.price - limit} over: ${better.name}, ${word} ${better.score} instead of ${rows[0].score}`;
  }
  const missing =
    score === 'none' ? `No ${word} here` : score === null ? 'Not scored' : price === null ? `No price yet, ${word} ${score}` : null;
  return { rows, money, missing };
}
