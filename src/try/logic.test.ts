import { expect, it } from 'vitest';
import { compare, land, pressKey } from './logic';

it('places every answer on the comparison scale', () => {
  expect(compare(7, 'same')).toEqual({ score: 7 });
  expect(compare(7, 'better')).toEqual({ ask: 9 });
  expect(compare(7, 'worse')).toEqual({ ask: 5 });
  expect((['worse', 'same', 'better'] as const).map((a) => compare(9, a))).toEqual([{ score: 8 }, { score: 9 }, { score: 10 }]);
  expect((['worse', 'same', 'better'] as const).map((a) => compare(5, a))).toEqual([{ score: 3 }, { score: 5 }, { score: 6 }]);
});

it('takes digits from the right like a card machine', () => {
  const type = (keys: string[], from = 0) => keys.reduce(pressKey, from);
  expect(type(['2', '3', '1', '4', '0'])).toBe(23140);
  expect(type(['00', '0', '5'])).toBe(5);
  expect(type(['delete'], 23140)).toBe(2314);
  expect(type(['9'], 9_999_999)).toBe(9_999_999);
  expect(type(['00'], 123_456)).toBe(123_456);
});

const names = (l: ReturnType<typeof land>) => l.rows.map((r) => r.name);

it('orders by score, then lower price, within the limit, with the money line', () => {
  const l = land('broth', 60, 58, 8);
  expect(names(l)).toEqual(['Copper Crane', 'Snow Lamb', 'Red Lantern']);
  expect(l.money).toBe('$6 over: Old Ferry, broth 9 instead of 8');
  expect(l.missing).toBeNull();
  expect(names(land('broth', 60, 58, 7))).toEqual(['Snow Lamb', 'Copper Crane', 'Red Lantern']);
});

it('has no money line without a better place over the limit, and names the cheapest when nothing fits', () => {
  expect(land('broth', 70, 58, 8).money).toBeNull();
  expect(land('broth', 25, 58, 8)).toMatchObject({ rows: [], money: 'Nothing up to $25. Cheapest: Red Lantern, $29' });
});

it('keeps a dinner without a score or a price under the list', () => {
  expect(land('sauce', 60, 58, 'none')).toMatchObject({ missing: 'No sauce bar here' });
  expect(land('broth', 60, 58, null).missing).toBe('Not scored');
  expect(land('broth', 60, null, 8).missing).toBe('No price yet, broth 8');
  expect(names(land('broth', 60, null, 8))).not.toContain('Copper Crane');
});
