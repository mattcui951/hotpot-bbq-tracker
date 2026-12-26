import { describe, expect, it } from 'vitest';
import { NO_SCORES, alcoholTooBig, dollars, latestScores, parseMoney, parsePeople, priceEach, scoreAt } from './rules';
import { BAD_KEY, KEY, load } from './store';

describe('price', () => {
  it('takes alcohol with its tax and tip off the bill', () => {
    const each = priceEach(23140, 4, 3600, 15)!;
    expect(each).toBe(4633);
    expect(dollars(each)).toBe('$46');
    expect(priceEach(23140, 4, null, 15)).toBe(5785);
  });
  it('has no price when something is missing or the alcohol is too big', () => {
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

it('takes the latest score of each part', () => {
  const visits = [
    { scores: { ...NO_SCORES, broth: 8, sauce: 'none' as const } },
    { scores: { broth: 2, meat: 5, sauce: 9, service: null } },
  ];
  expect(latestScores(visits)).toEqual({ broth: 8, meat: 5, sauce: 'none', service: null });
});

it.each([[0, 1], [0.1, 1], [0.45, 5], [1, 10], [1.4, 10]])('distance %s gives %s', (d, score) => expect(scoreAt(d)).toBe(score));

it('keeps a copy of unreadable storage and starts empty', () => {
  const items = new Map([[KEY, '{oops']]);
  const result = load(() => ({ getItem: (k) => items.get(k) ?? null, setItem: (k, v) => void items.set(k, v) }));
  expect(result).toMatchObject({ unreadable: true, writable: true, data: { visits: [], draft: null } });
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
