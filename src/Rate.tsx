import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { PARTS, PART_NAMES, TIPS, alcoholTooBig, dollars, morePeople, pressKey, priceEach, type Part, type Score } from './rules';
import type { Draft } from './store';

export const picture = (part: Part) => `${import.meta.env.BASE_URL}art/${part}.webp`;

// A double tap on one question must not score or skip the next.
const ANSWER_WAIT_MS = 300;

export const Arrow = ({ onClick }: { onClick: () => void }) => (
  <button type="button" className="back" aria-label="Back" onClick={onClick}>
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
  </button>
);

/** The top line: back arrow, something in the middle, something at right. */
export function Top({ onBack, notSaved, right, children }: { onBack: () => void; notSaved?: boolean; right?: ReactNode; children?: ReactNode }) {
  return (
    <header className="top">
      <Arrow onClick={onBack} />
      <div className="middle">
        {children}
        {notSaved && <p className="small">Not saved yet</p>}
      </div>
      <div className="right">{right}</div>
    </header>
  );
}

type QuestionProps = {
  draft: Draft;
  slide: boolean;
  notSaved: boolean;
  onAnswer: (s: Score) => void;
  onNext: () => void;
  onBack: () => void;
};

/** One question at a time. Mounted anew for each step. */
export function Question({ draft, slide, notSaved, onAnswer, onNext, onBack }: QuestionProps) {
  const part = PARTS[draft.step];
  const score = draft.scores[part];
  const name = PART_NAMES[part];
  const [picked, setPicked] = useState(false);
  const shownAt = useRef(performance.now());

  useEffect(() => {
    if (!picked) return;
    const timer = setTimeout(onNext, 250);
    return () => clearTimeout(timer);
  }, [picked]);

  function answer(s: Score) {
    if (picked || performance.now() - shownAt.current < ANSWER_WAIT_MS) return;
    // The chosen answer again takes it away.
    onAnswer(s === score ? null : s);
    if (s !== score) setPicked(true);
  }

  return (
    <main className={slide ? 'screen photo slide' : 'screen photo'}>
      <div className="backdrop" style={{ backgroundImage: `url(${picture(part)})` }} />
      <Top
        onBack={onBack}
        notSaved={notSaved}
        right={<button type="button" className="text" onClick={() => !picked && performance.now() - shownAt.current >= ANSWER_WAIT_MS && onNext()}>{score === null ? 'Skip' : 'Next'}</button>}
      >
        <p>{draft.step + 1} of 5</p>
      </Top>
      <h1 className="question">How was the {name.toLowerCase()}?</h1>
      <div className="answers">
        <div className="numbers">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
            <button key={n} type="button" aria-label={`${name} ${n}`} aria-pressed={score === n} onClick={() => answer(n)}>
              {n}
            </button>
          ))}
        </div>
        <div className="ends"><span>poor</span><span>the best</span></div>
        <button type="button" className="no-score" aria-pressed={score === 'none'} onClick={() => answer('none')}>There was none</button>
      </div>
    </main>
  );
}

type BillProps = {
  draft: Draft;
  notSaved: boolean;
  onChange: (change: Partial<Draft>) => void;
  onSave: () => void;
  onBack: () => void;
};

export function Bill({ draft, notSaved, onChange, onSave, onBack }: BillProps) {
  const [drinks, setDrinks] = useState(false);
  const { people, tip } = draft;
  const field = drinks ? 'drinks' : 'bill';
  const tooBig = alcoholTooBig(draft.bill || null, draft.drinks || null, tip);
  const each = priceEach(draft.bill || null, people, draft.drinks || null, tip);
  const canSave = !tooBig && (each !== null || PARTS.some((p) => draft.scores[p] !== null));
  const many = people !== null && people >= 8;

  return (
    <main className="screen billing">
      <Top onBack={onBack} notSaved={notSaved}>
        {drinks ? <h2>Drinks, menu price</h2> : draft.way === 'me' && <p>5 of 5</p>}
      </Top>
      <div className="bill">
        <output className="amount" aria-label={drinks ? 'Drinks' : 'Bill'}>${(draft[field] / 100).toFixed(2)}</output>
        <div className="result">
          <p role="status">{each !== null && `${dollars(each)} each${draft.drinks ? ', without drinks' : ''}`}</p>
          <button type="button" className="text" onClick={() => setDrinks(!drinks)}>
            {drinks ? 'Back to the bill' : 'Take off drinks'}
          </button>
        </div>
        {drinks ? (
          <>
            <p className="label">Tip</p>
            <div className="choices" role="group" aria-label="Tip">
              {TIPS.map((t) => (
                <button key={t} type="button" aria-pressed={tip === t} onClick={() => onChange({ tip: t })}>{t}%</button>
              ))}
            </div>
          </>
        ) : (
          <>
            <p className="label">{many ? `People: ${people}${people < 20 ? `. Tap again for ${people + 1}` : ''}` : 'People'}</p>
            <div className="choices" role="group" aria-label="People">
              {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                <button key={n} type="button" aria-label={`${n} ${n === 1 ? 'person' : 'people'}`} aria-pressed={people === n} onClick={() => onChange({ people: n })}>
                  {n}
                </button>
              ))}
              <button type="button" aria-label={many ? `${people} people` : '8 or more people'} aria-pressed={many} onClick={() => onChange({ people: morePeople(people) })}>
                {many ? people : '8+'}
              </button>
            </div>
          </>
        )}
        <div className="pad">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', 'delete'].map((key) => (
            <button key={key} type="button" className="key" onClick={() => onChange({ [field]: pressKey(draft[field], key) })}>
              {key === 'delete' ? 'Delete' : key}
            </button>
          ))}
        </div>
        {!canSave && <p className="why" role="alert">{tooBig ? 'The drinks are more than the bill' : 'Nothing to save yet'}</p>}
        <button type="button" className="primary save" aria-disabled={!canSave} onClick={() => canSave && onSave()}>
          {each === null ? 'Save without a price' : 'Save'}
        </button>
      </div>
    </main>
  );
}

type PanelsProps = { draft: Draft; onScore: (part: Part, score: Score) => void; onBill: () => void; onLeave: () => void };

/** Everyone at once, the phone in the middle of the table. */
export function Panels({ draft, onScore, onBill, onLeave }: PanelsProps) {
  const [changing, setChanging] = useState<Partial<Record<Part, boolean>>>({});
  // Coming back here never moves on by itself until an answer changes.
  const [armed, setArmed] = useState(false);
  const ready = PARTS.every((p) => draft.scores[p] !== null && !changing[p]);

  useEffect(() => {
    if (!armed || !ready) return;
    const timer = setTimeout(onBill, 900);
    return () => clearTimeout(timer);
  }, [armed, ready]);

  // No clicks or gestures from touches: every finger counts on pointer down, and no ghost click lands on the bill.
  // The listener stays when the table goes: the finger that left it must not press what comes up under it.
  const noGestures = useCallback((table: HTMLDivElement | null) => {
    table?.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
  }, []);
  const press = (act: () => void) => ({
    onPointerDown: (e: { button: number }) => e.button === 0 && act(),
    // Keyboard and screen readers.
    onClick: (e: { detail: number }) => e.detail === 0 && act(),
  });

  return (
    <main className="screen table">
      <div ref={noGestures} className="panels">
        {PARTS.map((part) => {
          const name = PART_NAMES[part];
          const score = draft.scores[part];
          const choose = (s: Score) => () => {
            if (s !== score) setArmed(true);
            onScore(part, s);
            setChanging((all) => ({ ...all, [part]: false }));
          };
          return (
            <section key={part} className={`panel ${part}`} aria-label={name}>
              <div className="face">
                {score === null || changing[part] ? (
                  <>
                    <div className="panel-head">
                      <h2>{name}</h2>
                      <button type="button" className="text" aria-label={`${name} none`} aria-pressed={score === 'none'} {...press(choose('none'))}>None</button>
                    </div>
                    <div className="numbers">
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                        <button key={n} type="button" aria-label={`${name} ${n}`} aria-pressed={score === n} {...press(choose(n))}>{n}</button>
                      ))}
                    </div>
                  </>
                ) : (
                  <>
                    <h2>{name}</h2>
                    <p className="given">{score === 'none' ? 'None' : score}</p>
                    <button type="button" className="text" aria-label={`${name} change`} {...press(() => setChanging((all) => ({ ...all, [part]: true })))}>Change</button>
                  </>
                )}
              </div>
            </section>
          );
        })}
        <div className="centre">
          <button type="button" className="round" {...press(onLeave)}>Leave</button>
          <button type="button" className="round" {...press(onBill)}>Skip</button>
        </div>
      </div>
    </main>
  );
}
