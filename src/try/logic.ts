import { PART_NAMES, type Part, type Score } from '../rules';

/** One key of a card machine's pad: digits come in from the right, at most 7 of them. */
export function pressKey(cents: number, key: string): number {
  if (key === 'delete') return Math.floor(cents / 10);
  const next = Number(`${cents}${key}`);
  return next <= 9_999_999 ? next : cents;
}

export type Answer = 'better' | 'same' | 'worse';
/** The three known places score each part 5, 7 and 9 between them. */
export type Level = 5 | 7 | 9;

export const PLACES: { name: string; price: number; scores: Record<Part, Level> }[] = [
  { name: 'Red Lantern', price: 29, scores: { broth: 5, meat: 7, sauce: 9, service: 5 } },
  { name: 'Snow Lamb', price: 35, scores: { broth: 7, meat: 9, sauce: 5, service: 9 } },
  { name: 'Old Ferry', price: 66, scores: { broth: 9, meat: 5, sauce: 7, service: 7 } },
];

/** A score, or the level of the place to ask about next. The first question is about the 7. */
export function compare(level: Level, answer: Answer): { score: number } | { ask: Level } {
  if (level === 7) return answer === 'same' ? { score: 7 } : { ask: answer === 'better' ? 9 : 5 };
  const scores = level === 9 ? { worse: 8, same: 9, better: 10 } : { worse: 3, same: 5, better: 6 };
  return { score: scores[answer] };
}

export const THIS = 'Copper Crane';

/** Where this dinner lands: `price` is in whole dollars, `score` is of the one part being compared. */
export function land(part: Part, limit: number, price: number | null, score: Score) {
  const word = PART_NAMES[part].toLowerCase();
  const all = PLACES.map((p) => ({ name: p.name, price: p.price, score: p.scores[part] as number }));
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
