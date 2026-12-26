import { useEffect, useRef, useState } from 'react';
import { Arrow, Bill, Panels, Question, picture } from './Rate';
import { Saved } from './Saved';
import { NO_SCORES, PARTS, PART_NAMES, THIS, latestScores, wholePrice, type Part, type Score } from './rules';
import { BILL_STEP, KEY, load, save, type Data, type Draft, type Visit, type Who } from './store';

const storage = () => window.localStorage;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const BAR_MS = 10_000;
// The second tap of a double tap on "Throw it away" must not reach the Undo that appears.
const DOUBLE_TAP_MS = 500;

function newDraft(way: Who, tip: number): Draft {
  const now = new Date();
  const two = (n: number) => String(n).padStart(2, '0');
  return {
    way, step: 0, scores: NO_SCORES, bill: 0, drinks: 0, people: null, tip,
    date: `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`,
    meal: now.getHours() < 16 ? 'lunch' : 'dinner',
    ms: 0,
  };
}

const when = (v: Visit) => `${Number(v.date.slice(8))} ${MONTHS[Number(v.date.slice(5, 7)) - 1]}, ${v.meal}`;
const priceText = (v: Visit) => {
  const each = wholePrice(v);
  return each === null ? 'No price yet' : `$${each} each`;
};
const secondsText = (n: number) => `${n} ${n === 1 ? 'second' : 'seconds'}`;
const scoreLine = (v: Visit) =>
  PARTS.map((p, i) => `${i ? PART_NAMES[p].toLowerCase() : PART_NAMES[p]} ${v.scores[p] ?? 'not scored'}`).join(', ');

export function App() {
  const [initial] = useState(() => load(storage));
  const [data, setData] = useState<Data>(initial.data);
  // A draft of one person opens where it was. One scored together waits on the place, as the panels have no way out.
  const [screen, setScreen] = useState<'place' | 'intro' | 'rate' | 'saved'>(initial.data.draft?.way === 'me' ? 'rate' : 'place');
  const [notSaved, setNotSaved] = useState(initial.data.draft?.way === 'me');
  const [slide, setSlide] = useState(false);
  const [saved, setSaved] = useState<{ id: string; draft: Draft } | null>(null);
  const [thrown, setThrown] = useState<{ draft: Draft; at: number } | null>(null);
  const [asking, setAsking] = useState(false);
  const [unreadable, setUnreadable] = useState(initial.unreadable);
  const [writeFailed, setWriteFailed] = useState(!initial.writable);

  // Time on the draft that is not yet in draft.ms. Runs only while it is being rated and the page is visible.
  const since = useRef<number | null>(null);
  const latest = useRef(data);
  const writable = useRef(initial.writable);
  // The line for next time of a visit that was undone, for when it is saved again.
  const undoneNote = useRef('');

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
      // Their Undo would overwrite the newer data.
      setThrown(null);
      setSaved(null);
      setScreen((s) => (s === 'saved' || (s === 'rate' && !next.data.draft) ? 'place' : s));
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
    if (!thrown) return;
    const timer = setTimeout(() => setThrown(null), BAR_MS);
    return () => clearTimeout(timer);
  }, [thrown]);

  const draft = data.draft;
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [screen, draft?.step]);

  const edit = (change: Partial<Draft>) => {
    const now = withTime(latest.current);
    if (now.draft) commit({ ...now, draft: { ...now.draft, ...change } });
  };
  const score = (part: Part, s: Score) => edit({ scores: { ...latest.current.draft!.scores, [part]: s } });
  const goTo = (step: number) => {
    setSlide(step > latest.current.draft!.step);
    edit({ step });
  };

  function open() {
    setThrown(null);
    setAsking(false);
    setSlide(false);
    setScreen('rate');
  }

  function start(way: Who) {
    undoneNote.current = '';
    commit({ ...latest.current, draft: newDraft(way, latest.current.tip) });
    open();
  }

  /** Back on the first question: a draft with nothing in it goes. */
  function leave() {
    const now = withTime(latest.current);
    const d = now.draft!;
    const empty = PARTS.every((p) => d.scores[p] === null) && !d.bill && !d.drinks && d.people === null && d.tip === now.tip;
    commit(empty ? { ...now, draft: null } : now);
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
      bill: d.bill || null, people: d.people, alcohol: d.drinks || null, tip: d.tip,
      currency: 'CAD', who: d.way, type: 'hotpot',
      note: undoneNote.current,
      seconds: Math.round(d.ms / 1000),
    };
    undoneNote.current = '';
    commit({ ...now, visits: [visit, ...now.visits], draft: null, tip: d.tip });
    setSaved({ id: visit.id, draft: d });
    setNotSaved(false);
    setScreen('saved');
  }

  function undoSave() {
    const { id, draft } = saved!;
    undoneNote.current = latest.current.visits.find((v) => v.id === id)?.note ?? '';
    commit({ ...latest.current, visits: latest.current.visits.filter((v) => v.id !== id), draft: { ...draft, step: BILL_STEP } });
    setSaved(null);
    open();
  }

  const warnings = (
    <>
      {unreadable && <p className="warning" role="alert">The saved ratings could not be read. A copy was kept.</p>}
      {writeFailed && <p className="warning" role="alert">This phone did not save it</p>}
    </>
  );

  const justSaved = saved && data.visits.find((v) => v.id === saved.id);
  if (screen === 'saved' && justSaved) {
    return (
      <Saved
        visit={justSaved}
        visits={data.visits}
        warnings={warnings}
        onUndo={undoSave}
        onNote={(note) => commit({ ...latest.current, visits: latest.current.visits.map((v) => (v.id === justSaved.id ? { ...v, note } : v)) })}
        onDone={() => setScreen('place')}
      />
    );
  }

  if (screen === 'rate' && draft) {
    const toBill = () => goTo(BILL_STEP);
    return (
      // "Not saved yet" goes with the first tap.
      <div onPointerDownCapture={() => setNotSaved(false)}>
        {writeFailed || unreadable ? <div className="over">{warnings}</div> : null}
        {draft.step >= BILL_STEP ? (
          <Bill draft={draft} notSaved={notSaved} onChange={edit} onSave={saveVisit} onBack={() => goTo(draft.way === 'me' ? PARTS.length - 1 : 0)} />
        ) : draft.way === 'table' ? (
          <Panels draft={draft} onScore={score} onBill={toBill} />
        ) : (
          <Question
            key={draft.step}
            draft={draft}
            slide={slide}
            notSaved={notSaved}
            onAnswer={(s) => score(PARTS[draft.step], s)}
            onNext={() => goTo(draft.step + 1)}
            onBack={() => (draft.step ? goTo(draft.step - 1) : leave())}
          />
        )}
      </div>
    );
  }

  if (screen === 'intro') {
    return (
      <main className="screen">
        {warnings}
        <header><Arrow onClick={() => setScreen('place')} /></header>
        <div className="intro">
          <p>Put the phone in the middle of the table. Each of you scores the part in front of you.</p>
          <button type="button" className="primary" onClick={() => start('table')}>Start</button>
        </div>
      </main>
    );
  }

  const newest = data.visits[0];
  const scores = latestScores(data.visits);
  return (
    <main className="screen place-screen">
      <div className={thrown ? 'first with-bar' : 'first'}>
        {warnings}
        <div className="title">
          <h1>{THIS}</h1>
          <p className="serif" lang="zh-Hans">铜鹤火锅</p>
          <p>Markham</p>
        </div>
        <div className="tiles">
          {PARTS.map((p) => (
            <div key={p} className="tile" style={{ backgroundImage: `url(${picture(p)})` }}>
              <span>{PART_NAMES[p]}</span>
              <strong className={scores[p] === null ? 'unscored' : scores[p] === 'none' ? 'none' : undefined}>
                {scores[p] === null ? 'Not scored' : scores[p] === 'none' ? 'None' : scores[p]}
              </strong>
            </div>
          ))}
        </div>
        <p className="latest">{newest ? `${priceText(newest)}, ${when(newest)}` : 'Not rated yet'}</p>
        {newest?.note.trim() && <p className="next-time">Next time: {newest.note.trim()}</p>}
        <div className="actions">
          {draft ? (
            <>
              <button type="button" className="primary" onClick={open}>Continue rating</button>
              <button
                type="button"
                className="text"
                onClick={() => {
                  setThrown({ draft, at: performance.now() });
                  setNotSaved(false);
                  commit({ ...latest.current, draft: null });
                }}
              >
                Throw it away
              </button>
            </>
          ) : (
            <>
              <button type="button" className="primary" onClick={() => start('me')}>Rate this dinner</button>
              <button type="button" className="outline" onClick={() => { setThrown(null); setScreen('intro'); }}>Score together</button>
            </>
          )}
        </div>
      </div>
      {newest && (
        <>
          <h2>Visits</h2>
          <ul>
            {data.visits.map((v) => (
              <li key={v.id}>
                <p>{when(v)}{v.who === 'table' && ', scored together'}</p>
                <p>{scoreLine(v)}</p>
                <p>{priceText(v)}, {secondsText(v.seconds)}</p>
                {v.note.trim() && <p>{v.note.trim()}</p>}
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
              setThrown(null);
              setAsking(false);
            }}
          >
            Delete
          </button>
          <button type="button" autoFocus onClick={() => setAsking(false)}>Keep</button>
        </div>
      ) : (
        <button type="button" className="text delete" onClick={() => setAsking(true)}>Delete all test ratings</button>
      )}
      {thrown && (
        <div className="bar" role="status">
          <span>Thrown away</span>
          <button
            type="button"
            onClick={() => {
              if (performance.now() - thrown.at < DOUBLE_TAP_MS) return;
              commit({ ...latest.current, draft: thrown.draft });
              setThrown(null);
            }}
          >
            Undo
          </button>
        </div>
      )}
    </main>
  );
}
