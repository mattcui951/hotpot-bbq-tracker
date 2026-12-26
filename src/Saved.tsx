import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { PARTS, PART_NAMES, THIS, land, ownPlace, priceEach, dollars, wholePrice, type Part } from './rules';
import type { Visit } from './store';

// The second tap of a double tap on Save must not reach anything here.
const DOUBLE_TAP_MS = 500;
const ANY_PRICE = 80;

type Props = { visit: Visit; visits: Visit[]; warnings: ReactNode; onUndo: () => void; onNote: (note: string) => void; onDone: () => void };

/** What follows saving: the dinner, where it lands, and a line for next time. */
export function Saved({ visit, visits, warnings, onUndo, onNote, onDone }: Props) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), DOUBLE_TAP_MS);
    return () => clearTimeout(timer);
  }, []);
  const each = priceEach(visit.bill, visit.people, visit.alcohol, visit.tip);
  const s = visit.seconds;

  return (
    <main className="screen end" style={ready ? undefined : { pointerEvents: 'none' }}>
      {warnings}
      <div className="saved">
        <p role="status">Saved</p>
        <button type="button" className="text" onClick={onUndo}>Undo</button>
      </div>
      <h1>{THIS}</h1>
      <dl>
        {PARTS.map((p) => (
          <div key={p}>
            <dt>{PART_NAMES[p]}</dt>
            <dd aria-label={String(visit.scores[p] ?? 'not answered')}>{visit.scores[p] === 'none' ? '–' : (visit.scores[p] ?? '?')}</dd>
          </div>
        ))}
      </dl>
      <p className="each">{each === null ? 'No price' : `${dollars(each)} each${visit.alcohol ? ', without drinks' : ''}`}</p>
      <p>That took {s} {s === 1 ? 'second' : 'seconds'}</p>
      <Landing visit={visit} visits={visits} />
      <label>
        For next time
        <input maxLength={120} value={visit.note} onChange={(e) => onNote(e.target.value)} />
      </label>
      <button type="button" className="primary" onClick={onDone}>Done</button>
    </main>
  );
}

/** Where this dinner lands among the known places. */
function Landing({ visit, visits }: { visit: Visit; visits: Visit[] }) {
  const [part, setPart] = useState<Part>('broth');
  const [limit, setLimit] = useState(() => Math.min(ANY_PRICE, Math.max(60, Math.ceil((wholePrice(visit) ?? 0) / 5) * 5)));
  const [slider, setSlider] = useState(false);
  const place = ownPlace(visits);
  const any = limit >= ANY_PRICE;
  const { rows, money, missing } = land(part, any ? Infinity : limit, place.price, place.scores[part]);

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
        </button>
        {any ? ', ' : ' up to '}
        <button type="button" className="text" aria-expanded={slider} onClick={() => setSlider(!slider)}>{any ? 'any price' : `$${limit}`}</button>
      </h2>
      {slider && (
        <input type="range" aria-label="Price limit" aria-valuetext={any ? 'any price' : `$${limit}`} min={25} max={ANY_PRICE} step={5} value={limit} onChange={(e) => setLimit(Number(e.target.value))} />
      )}
      <ul ref={list}>
        {rows.map((r) => (
          <li key={r.name} data-name={r.name} className={r.name === THIS ? 'this' : undefined}>
            <span className="place">
              {r.name}
              {r.name === THIS && visit.scores[part] !== null && <small> this dinner</small>}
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
