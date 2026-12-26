import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { PARTS, PART_NAMES, alcoholTooBig, dollars, priceEach, type Part, type Scores } from '../rules';
import { THIS, land, pressKey } from './logic';

export const picture = (part: Part) => `${import.meta.env.BASE_URL}art/try-${part}.webp`;

export type Money = { bill: number; drinks: number; people: number | null };
export const NO_MONEY: Money = { bill: 0, drinks: 0, people: null };

/** "$58 each", the drinks message, or null while the bill or the people are missing. */
export function priceText({ bill, drinks, people }: Money): string | null {
  if (alcoholTooBig(bill || null, drinks || null, 15)) return 'The drinks are more than the bill';
  const each = priceEach(bill || null, people, drinks || null, 15);
  return each === null ? null : `${dollars(each)} each${drinks ? ', without drinks' : ''}`;
}

/** Seconds since the way was opened, counting only while the page is visible. */
export function useClock() {
  const clock = useRef({ total: 0, since: null as number | null });
  useEffect(() => {
    const c = clock.current;
    const change = () => {
      if (c.since !== null) c.total += performance.now() - c.since;
      c.since = document.visibilityState === 'visible' ? performance.now() : null;
    };
    change();
    document.addEventListener('visibilitychange', change);
    return () => document.removeEventListener('visibilitychange', change);
  }, []);
  return () => {
    const { total, since } = clock.current;
    return Math.round((total + (since === null ? 0 : performance.now() - since)) / 1000);
  };
}

export const Arrow = ({ onClick }: { onClick: () => void }) => (
  <button type="button" className="back" aria-label="Back" onClick={onClick}>
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
  </button>
);

type BillProps = { money: Money; onChange: (m: Money) => void; onSkip: () => void; done: ReactNode };

export function Bill({ money, onChange, onSkip, done }: BillProps) {
  const [drinks, setDrinks] = useState(false);
  const field = drinks ? 'drinks' : 'bill';
  return (
    <div className="bill">
      {drinks && <h2>Drinks, menu price</h2>}
      <output className="amount" aria-label={drinks ? 'Drinks' : 'Bill'}>${(money[field] / 100).toFixed(2)}</output>
      <div className="result">
        <p role="status">{priceText(money)}</p>
        <button type="button" className="text" onClick={() => setDrinks(!drinks)}>
          {drinks ? 'Back to the bill' : 'Take off drinks'}
        </button>
      </div>
      <p className="label">People</p>
      <div className="people" role="group" aria-label="People">
        {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
          <button key={n} type="button" aria-label={`${n} ${n === 1 ? 'person' : 'people'}`} aria-pressed={money.people === n} onClick={() => onChange({ ...money, people: n })}>
            {n}
          </button>
        ))}
      </div>
      <div className="pad">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', 'delete'].map((key) => (
          <button key={key} type="button" className="key" onClick={() => onChange({ ...money, [field]: pressKey(money[field], key) })}>
            {key === 'delete' ? 'Delete' : key}
          </button>
        ))}
      </div>
      <div className="bill-end">
        <button type="button" className="text" onClick={onSkip}>Skip the bill</button>
        {done}
      </div>
    </div>
  );
}

export type Result = { scores: Scores; money: Money; seconds: number };
export type EndProps = { result: Result; nextLabel: string; onNext: () => void; onAgain: () => void };

export function End({ result: { scores, money, seconds }, nextLabel, onNext, onAgain }: EndProps) {
  const price = priceText(money);
  const each = priceEach(money.bill || null, money.people, money.drinks || null, 15);
  return (
    <div className="end">
      <h1>Copper Crane</h1>
      <dl>
        {PARTS.map((p) => (
          <div key={p}>
            <dt>{PART_NAMES[p]}</dt>
            <dd aria-label={String(scores[p] ?? 'not answered')}>{scores[p] === 'none' ? '–' : (scores[p] ?? '?')}</dd>
          </div>
        ))}
      </dl>
      <p className="each">{each === null ? 'No price' : price}</p>
      <p>That took {seconds} {seconds === 1 ? 'second' : 'seconds'}</p>
      <Landing scores={scores} price={each === null ? null : Math.round(each / 100)} />
      <button type="button" className="primary" onClick={onNext}>{nextLabel}</button>
      <button type="button" className="outline" onClick={onAgain}>Do it again</button>
    </div>
  );
}

/** Where this dinner lands among the known places. */
function Landing({ scores, price }: { scores: Scores; price: number | null }) {
  const [part, setPart] = useState<Part>('broth');
  const [limit, setLimit] = useState(60);
  const [slider, setSlider] = useState(false);
  const { rows, money, missing } = land(part, limit, price, scores[part]);

  // Rows slide from where they were to where they are now.
  const list = useRef<HTMLUListElement>(null);
  const tops = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const now = new Map<string, number>();
    for (const row of list.current!.querySelectorAll('li')) {
      const name = row.dataset.name!;
      const before = tops.current.get(name);
      now.set(name, row.offsetTop);
      if (!still && before !== undefined && before !== row.offsetTop) {
        row.animate([{ transform: `translateY(${before - row.offsetTop}px)` }, { transform: 'none' }], { duration: 220, easing: 'ease-out' });
      }
    }
    tops.current = now;
  });

  return (
    <section className="landing">
      <h2>
        Best{' '}
        <button type="button" className="text" onClick={() => setPart(PARTS[(PARTS.indexOf(part) + 1) % PARTS.length])}>
          {PART_NAMES[part].toLowerCase()}
        </button>{' '}
        up to{' '}
        <button type="button" className="text" aria-expanded={slider} onClick={() => setSlider(!slider)}>${limit}</button>
      </h2>
      {slider && <input type="range" aria-label="Price limit" min={25} max={80} step={5} value={limit} onChange={(e) => setLimit(Number(e.target.value))} />}
      <ul ref={list}>
        {rows.map((r) => (
          <li key={r.name} data-name={r.name} className={r.name === THIS ? 'this' : undefined}>
            <span className="place">
              {r.name}
              {r.name === THIS && <small> this dinner</small>}
            </span>
            <span>${r.price}</span>
            <strong>{r.score}</strong>
          </li>
        ))}
      </ul>
      {money && <p>{money}</p>}
      {missing && <p>{missing}</p>}
    </section>
  );
}
