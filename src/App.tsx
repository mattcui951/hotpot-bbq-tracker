import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Pot } from './Pot';
import {
  NO_SCORES, PARTS, PART_NAMES, TIPS, alcoholTooBig, dollars, latestScores, parseMoney, parsePeople, priceEach,
  type Part, type Score,
} from './rules';
import { KEY, load, save, type Data, type Draft, type Visit } from './store';

const storage = () => window.localStorage;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const SAVED_BAR_MS = 10_000;
// A second tap of a double tap on Save must not reach anything on the screen that follows.
const DOUBLE_TAP_MS = 500;

function newDraft(tip: number): Draft {
  const now = new Date();
  const two = (n: number) => String(n).padStart(2, '0');
  return {
    date: `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`,
    meal: now.getHours() < 16 ? 'lunch' : 'dinner',
    scores: NO_SCORES, history: [], bill: '', people: '', alcohol: '', tip, note: '', ms: 0,
  };
}

const when = (v: Visit) => `${Number(v.date.slice(8))} ${MONTHS[Number(v.date.slice(5, 7)) - 1]}, ${v.meal}`;
const priceText = (v: Visit) => {
  const each = priceEach(v.bill, v.people, v.alcohol, v.tip);
  return each === null ? 'No price yet' : `${dollars(each)} each`;
};
const secondsText = (n: number) => `${n} ${n === 1 ? 'second' : 'seconds'}`;
const scoreLine = (v: Visit) =>
  PARTS.map((p, i) => `${i ? PART_NAMES[p].toLowerCase() : PART_NAMES[p]} ${v.scores[p] ?? 'not scored'}`).join(', ');

export function App() {
  const [initial] = useState(() => load(storage));
  const [data, setData] = useState<Data>(initial.data);
  const [screen, setScreen] = useState<'place' | 'rate'>(initial.data.draft ? 'rate' : 'place');
  const [restored, setRestored] = useState(initial.data.draft !== null);
  const [saved, setSaved] = useState<{ id: string; draft: Draft; at: number } | null>(null);
  const [asking, setAsking] = useState(false);
  const [more, setMore] = useState(false);
  // The field being typed in: its message waits until focus leaves or Save is tapped.
  const [typing, setTyping] = useState<keyof Draft | null>(null);
  const [unreadable, setUnreadable] = useState(initial.unreadable);
  const [writeFailed, setWriteFailed] = useState(!initial.writable);

  // Time on the draft that is not yet in draft.ms. Runs only while the Rate screen is showing and the page is visible.
  const since = useRef<number | null>(null);
  const latest = useRef(data);
  const writable = useRef(initial.writable);

  function withTime(d: Data): Data {
    const now = performance.now();
    const add = since.current === null ? 0 : now - since.current;
    if (since.current !== null) since.current = now;
    return d.draft ? { ...d, draft: { ...d.draft, ms: d.draft.ms + add } } : d;
  }

  /** Every change goes through here and is written at once. */
  function commit(next: Data) {
    latest.current = next;
    setData(next);
    if (writable.current) setWriteFailed(!save(storage, next));
  }

  useEffect(() => {
    if (screen !== 'rate') return;
    const show = () => {
      if (document.visibilityState === 'visible') since.current ??= performance.now();
    };
    // Writes only if there is time to add: a tab that changed nothing must not write.
    function hide() {
      if (since.current === null) return;
      commit(withTime(latest.current));
      since.current = null;
    }
    const change = () => (document.visibilityState === 'hidden' ? hide() : show());
    show();
    document.addEventListener('visibilitychange', change);
    window.addEventListener('pagehide', hide);
    window.addEventListener('pageshow', show);
    return () => {
      since.current = null;
      document.removeEventListener('visibilitychange', change);
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('pageshow', show);
    };
  }, [screen]);

  // Another tab wrote, or this one comes back from the back-forward cache: take what is stored.
  useEffect(() => {
    function reload() {
      const next = load(storage);
      writable.current = next.writable;
      latest.current = next.data;
      setData(next.data);
      setUnreadable(next.unreadable);
      setSaved(null); // its Undo would overwrite the newer data
      if (!next.data.draft) setScreen('place');
    }
    const stored = (e: StorageEvent) => (e.key === KEY || e.key === null) && reload();
    const shown = (e: PageTransitionEvent) => e.persisted && reload();
    window.addEventListener('storage', stored);
    window.addEventListener('pageshow', shown);
    return () => {
      window.removeEventListener('storage', stored);
      window.removeEventListener('pageshow', shown);
    };
  }, []);

  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(null), SAVED_BAR_MS);
    return () => clearTimeout(timer);
  }, [saved]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [screen]);

  const draft = data.draft;
  const edit = (change: Partial<Draft>) => {
    const now = withTime(latest.current);
    if (now.draft) commit({ ...now, draft: { ...now.draft, ...change } });
  };

  function setScore(part: Part, score: Score) {
    const d = latest.current.draft!;
    if (d.scores[part] === score) return;
    edit({ scores: { ...d.scores, [part]: score }, history: [...d.history, d.scores] });
  }

  function rate() {
    setSaved(null);
    setAsking(false);
    setMore(false);
    setTyping(null);
    if (!latest.current.draft) {
      commit({ ...latest.current, draft: newDraft(latest.current.tip) });
    }
    setScreen('rate');
  }

  function back() {
    const now = withTime(latest.current);
    const d = now.draft!;
    const untouched = !d.history.length && !d.bill && !d.people && !d.alcohol && !d.note && d.tip === now.tip;
    commit(untouched ? { ...now, draft: null } : now);
    if (untouched) setRestored(false);
    setScreen('place');
  }

  function saveVisit() {
    const now = withTime(latest.current);
    const d = now.draft;
    if (!d) return;
    const visit: Visit = {
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      savedAt: new Date().toISOString(),
      date: d.date, meal: d.meal, scores: d.scores,
      bill: parseMoney(d.bill), people: parsePeople(d.people), alcohol: parseMoney(d.alcohol), tip: d.tip,
      currency: 'CAD', who: 'me', type: 'hotpot',
      note: d.note.trim(),
      seconds: Math.round(d.ms / 1000),
    };
    commit({ ...now, visits: [visit, ...now.visits], draft: null, tip: d.tip });
    setSaved({ id: visit.id, draft: d, at: performance.now() });
    setRestored(false);
    setScreen('place');
  }

  function undoSave() {
    if (!saved) return;
    commit({ ...latest.current, visits: latest.current.visits.filter((v) => v.id !== saved.id), draft: saved.draft });
    setSaved(null);
    setMore(false);
    setScreen('rate');
  }

  const warnings = (
    <>
      {unreadable && <p className="warning" role="alert">The saved ratings could not be read. A copy was kept.</p>}
      {writeFailed && <p className="warning" role="alert">This phone did not save it</p>}
    </>
  );

  if (screen === 'rate' && draft) {
    const bill = parseMoney(draft.bill);
    const people = parsePeople(draft.people);
    const alcohol = parseMoney(draft.alcohol);
    const tooBig = alcoholTooBig(bill, alcohol, draft.tip);
    // Text that is there but cannot be used is never dropped: it blocks Save and the price.
    const badBill = draft.bill !== '' && bill === null;
    const badPeople = draft.people !== '' && people === null;
    const badAlcohol = draft.alcohol !== '' && alcohol === null;
    const invalid = badBill || badPeople || badAlcohol;
    const each = invalid ? null : priceEach(bill, people, alcohol, draft.tip);
    const canSave = !invalid && !tooBig && (each !== null || PARTS.some((p) => draft.scores[p] !== null));
    const note = draft.note.trim();
    const summary =
      [alcohol !== null && `Alcohol $${(alcohol / 100).toFixed(2)}, tip ${draft.tip}%`, note].filter(Boolean).join(', ') ||
      'Alcohol, next time';
    const warning = (shown: boolean, text: string) => shown && <p className="warning small" role="alert">{text}</p>;
    const alcoholWarning = badAlcohol
      ? warning(typing !== 'alcohol', 'Type an amount like 231.40')
      : warning(tooBig, 'The alcohol is more than the bill');
    const field = (name: 'bill' | 'people' | 'alcohol') => ({
      value: draft[name],
      autoComplete: 'off',
      onChange: (e: ChangeEvent<HTMLInputElement>) => {
        setTyping(name);
        edit({ [name]: e.target.value });
      },
      onBlur: () => setTyping(null),
    });

    return (
      <main className="rate">
        {warnings}
        <header>
          <button type="button" className="back" aria-label="Back" onClick={back}>
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
          </button>
          <div>
            <h1>Copper Crane</h1>
            {restored && <p className="secondary small">Not saved yet</p>}
          </div>
          <button
            type="button"
            className="quiet"
            disabled={!draft.history.length}
            onClick={() => edit({ scores: draft.history.at(-1)!, history: draft.history.slice(0, -1) })}
          >
            Undo
          </button>
        </header>
        <Pot scores={draft.scores} onSet={setScore} />
        <div className="money">
          <label>
            Bill total
            <input inputMode="decimal" placeholder="Tax and tip in" {...field('bill')} />
          </label>
          <label>
            People
            <input inputMode="numeric" {...field('people')} />
          </label>
          <output className="serif">{each === null ? '-' : `${dollars(each)} each`}</output>
        </div>
        <div className="warnings">
          {warning(badBill && typing !== 'bill', 'Type an amount like 231.40')}
          {warning(badPeople && typing !== 'people', 'Type a whole number, 1 to 99')}
          {/* With More closed both land here; the same sentence once, so that the screen still fits. */}
          {!more && !(badAlcohol && badBill && typing !== 'bill') && alcoholWarning}
        </div>
        <button type="button" className="more" aria-expanded={more} onClick={() => setMore(!more)}>
          <span>More</span>
          <span className="secondary summary">{summary}</span>
        </button>
        {more && (
          <div className="more-fields">
            <label>
              Alcohol on the bill
              <input inputMode="decimal" placeholder="Menu price" {...field('alcohol')} />
            </label>
            {alcoholWarning}
            <fieldset>
              <legend>Tip</legend>
              {TIPS.map((t) => (
                <label key={t} className="tip">
                  <input type="radio" name="tip" checked={draft.tip === t} onChange={() => edit({ tip: t })} />
                  <span>{t}%</span>
                </label>
              ))}
            </fieldset>
            <label>
              For next time
              <input maxLength={120} value={draft.note} onChange={(e) => edit({ note: e.target.value })} />
            </label>
          </div>
        )}
        {/* aria-disabled, not disabled: a tap on the inactive button still has to bring up the messages. */}
        <button type="button" className="primary" aria-disabled={!canSave} onClick={() => (canSave ? saveVisit() : setTyping(null))}>Save</button>
      </main>
    );
  }

  const newest = data.visits[0];
  return (
    <main
      className={saved ? 'place with-bar' : 'place'}
      onClickCapture={(e) => {
        if (saved && performance.now() - saved.at < DOUBLE_TAP_MS) e.stopPropagation();
      }}
    >
      {warnings}
      <div className="title">
        <h1>Copper Crane</h1>
        <p className="serif" lang="zh-Hans">铜鹤火锅</p>
        <p className="secondary">Markham</p>
      </div>
      <Pot scores={latestScores(data.visits)} />
      {newest ? (
        <div className="latest">
          <p className="price serif">{priceText(newest)}</p>
          <p>{when(newest)}</p>
          <p className="secondary">This rating took {secondsText(newest.seconds)}</p>
        </div>
      ) : (
        <p className="latest secondary">Not rated yet</p>
      )}
      <button type="button" className="primary" onClick={rate}>Rate</button>
      {newest && (
        <>
          <h2>Visits</h2>
          <ul>
            {data.visits.map((v) => (
              <li key={v.id}>
                <p>{when(v)}</p>
                <p>{scoreLine(v)}</p>
                <p className="secondary">{priceText(v)}, {secondsText(v.seconds)}</p>
                {v.note && <p className="secondary">{v.note}</p>}
              </li>
            ))}
          </ul>
        </>
      )}
      {asking ? (
        <div className="confirm" role="group" aria-labelledby="ask">
          <p id="ask">Delete all test ratings on this phone?</p>
          <button
            type="button"
            onClick={() => {
              commit({ ...latest.current, visits: [], draft: null });
              setRestored(false);
              setSaved(null);
              setAsking(false);
            }}
          >
            Delete
          </button>
          <button type="button" autoFocus onClick={() => setAsking(false)}>Keep</button>
        </div>
      ) : (
        <button type="button" className="quiet delete" onClick={() => setAsking(true)}>Delete all test ratings</button>
      )}
      {saved && (
        <div className="bar" role="status">
          <span>Saved</span>
          <button type="button" onClick={undoSave}>Undo</button>
        </div>
      )}
    </main>
  );
}
