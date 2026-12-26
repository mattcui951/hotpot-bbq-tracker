import { describe, expect, it } from 'vitest';
import {
  NO_SCORES, alcoholTooBig, dollars, land, latestScores, morePeople, ownPlace, parseMoney, parsePeople, pressKey, priceEach,
} from './rules';
import { BAD_KEY, KEY, load } from './store';

describe('price', () => {
  it('takes drinks with their tax and tip off the bill', () => {
    const each = priceEach(23140, 4, 3600, 15)!;
    expect(each).toBe(4633);
    expect(dollars(each)).toBe('$46');
    expect(priceEach(23140, 4, null, 15)).toBe(5785);
  });
  it('has no price when something is missing or the drinks are too big', () => {
    expect(priceEach(23140, null, null, 15)).toBeNull();
    expect(priceEach(null, 4, null, 15)).toBeNull();
    expect(alcoholTooBig(4607, 3600, 15)).toBe(true);
    expect(alcoholTooBig(4608, 3600, 15)).toBe(false);
    expect(priceEach(4607, 4, 3600, 15)).toBeNull();
  });
});

describe('parsing', () => {
  it.each([['231.4', 23140], ['231.40', 23140], ['231,40', 23140], ['$231.40', 23140], ['0.01', 1], ['99999.99', 9999999]])('money %s', (text, cents) => {
    expect(parseMoney(text)).toBe(cents);
  });
  it.each(['', '0', '100000', '1.234', 'abc', '-5'])('not money %s', (text) => expect(parseMoney(text)).toBeNull());
  it('people', () => {
    expect([parsePeople('1'), parsePeople('99')]).toEqual([1, 99]);
    for (const bad of ['', '0', '100', '2.5']) expect(parsePeople(bad)).toBeNull();
  });
});

it('takes digits from the right like a card machine', () => {
  const type = (keys: string[], from = 0) => keys.reduce(pressKey, from);
  expect(type(['2', '3', '1', '4', '0'])).toBe(23140);
  expect(type(['00', '0', '5'])).toBe(5);
  expect(type(['delete'], 23140)).toBe(2314);
  expect(type(['9'], 9_999_999)).toBe(9_999_999);
  expect(type(['00'], 123_456)).toBe(123_456);
});

it('counts people up from 8 to 20 on one button', () => {
  expect([null, 3, 8, 9, 19, 20].map(morePeople)).toEqual([8, 8, 9, 10, 20, 20]);
  expect(morePeople(25)).toBe(25);
});

it('takes the latest score of each part', () => {
  const visits = [
    { scores: { ...NO_SCORES, broth: 8, sauce: 'none' as const } },
    { scores: { broth: 2, meat: 5, sauce: 9, service: null } },
  ];
  expect(latestScores(visits)).toEqual({ broth: 8, meat: 5, sauce: 'none', service: null });
});

const names = (l: ReturnType<typeof land>) => l.rows.map((r) => r.name);

it('orders by score, then lower price, within the limit, with the money line', () => {
  const l = land('broth', 60, 58, 8);
  expect(names(l)).toEqual(['Copper Crane', 'Snow Lamb', 'Red Lantern']);
  expect(l.money).toBe('$6 over: Old Ferry, broth 9 instead of 8');
  expect(names(land('broth', 60, 58, 7))).toEqual(['Snow Lamb', 'Copper Crane', 'Red Lantern']);
  expect(land('broth', 25, 58, 8)).toMatchObject({ rows: [], money: 'Nothing up to $25. Cheapest: Red Lantern, $29' });
  expect(names(land('broth', Infinity, 95, 8))).toHaveLength(4);
  expect(land('broth', Infinity, 95, 8).money).toBeNull();
});

it('lands the place from several visits: latest score of each part, latest known price', () => {
  const visit = { bill: null as number | null, people: null as number | null, alcohol: null, tip: 15 };
  const place = ownPlace([
    { ...visit, scores: { ...NO_SCORES, meat: 4 } },
    { ...visit, scores: { ...NO_SCORES, broth: 8, sauce: 'none' as const }, bill: 23140, people: 4 },
    { ...visit, scores: { ...NO_SCORES, broth: 2, meat: 9 }, bill: 4000, people: 1 },
  ]);
  expect(place).toEqual({ scores: { broth: 8, meat: 4, sauce: 'none', service: null }, price: 58 });
  expect(names(land('broth', 60, place.price, place.scores.broth))).toContain('Copper Crane');
  expect(land('sauce', 60, place.price, place.scores.sauce).missing).toBe('No sauce bar here');
  expect(land('service', 60, place.price, place.scores.service).missing).toBe('Not scored');
  expect(land('broth', 60, null, 8).missing).toBe('No price yet, broth 8');
});

const memory = (text: string) => {
  const items = new Map([[KEY, text]]);
  return { items, storage: () => ({ getItem: (k: string) => items.get(k) ?? null, setItem: (k: string, v: string) => void items.set(k, v) }) };
};

it('converts a draft of the old form and keeps old visits', () => {
  const visit = { id: 'a', date: '2026-12-01', scores: { ...NO_SCORES, broth: 6 }, who: 'me', note: 'x' };
  const old = {
    date: '2026-12-26', meal: 'dinner', scores: { ...NO_SCORES, broth: 8 }, history: [NO_SCORES],
    bill: '231,40', people: '4', alcohol: '3x', tip: 18, note: 'dropped', ms: 5000,
  };
  const { data } = load(memory(JSON.stringify({ v: 1, tip: 15, visits: [visit], draft: old })).storage);
  expect(data.visits).toEqual([visit]);
  expect(data.draft).toEqual({
    note: '',
    way: 'me', step: 1, scores: old.scores, bill: 23140, drinks: 0, people: 4, tip: 18, date: '2026-12-26', meal: 'dinner', ms: 5000,
  });
  const full = { ...old, scores: { broth: 1, meat: 2, sauce: 'none', service: 3 }, bill: '', people: '0', alcohol: '36' };
  expect(load(memory(JSON.stringify({ v: 1, tip: 15, visits: [], draft: full })).storage).data.draft).toMatchObject({
    step: 4, bill: 0, people: null, drinks: 3600,
  });
  // A draft from before the line for next time was kept in it.
  const noLine = { ...data.draft, note: undefined };
  expect(load(memory(JSON.stringify({ v: 1, tip: 15, visits: [], draft: noLine })).storage).data.draft).toEqual(data.draft);
});

it('keeps a copy of unreadable storage and starts empty', () => {
  const { items, storage } = memory('{oops');
  expect(load(storage)).toMatchObject({ unreadable: true, writable: true, data: { visits: [], draft: null } });
  expect(items.get(BAD_KEY)).toBe('{oops');
});

it('does not allow writing over unreadable text it could not copy', () => {
  const result = load(() => ({
    getItem: () => '{"v":2}',
    setItem: () => {
      throw new Error('full');
    },
  }));
  expect(result.writable).toBe(false);
});
