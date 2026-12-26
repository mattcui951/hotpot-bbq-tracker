import { useCallback, useEffect, useState } from 'react';
import { NO_SCORES, PART_NAMES, PARTS, type Part, type Score, type Scores } from '../rules';
import { Arrow, Bill, NO_MONEY, useClock, type Result } from './common';

type Props = { onDone: (r: Result) => void; onBack: () => void };

/** Way 4: everyone at once, the phone in the middle of the table. */
export function Everyone({ onDone, onBack }: Props) {
  const [started, setStarted] = useState(false);
  if (started) return <Table onDone={onDone} />;
  return (
    <div className="screen dark">
      <header><Arrow onClick={onBack} /></header>
      <div className="intro">
        <p>Put the phone in the middle of the table. Each of you scores the part in front of you.</p>
        <button type="button" className="primary" onClick={() => setStarted(true)}>Start</button>
      </div>
    </div>
  );
}

/** Mounted by Start, so that the clock starts there. */
function Table({ onDone }: { onDone: (r: Result) => void }) {
  const [scores, setScores] = useState<Scores>(NO_SCORES);
  const [changing, setChanging] = useState<Partial<Record<Part, boolean>>>({});
  const [bill, setBill] = useState(false);
  // After Back from the bill, wait there until an answer changes.
  const [held, setHeld] = useState(false);
  const [money, setMoney] = useState(NO_MONEY);
  const seconds = useClock();
  const ready = PARTS.every((p) => scores[p] !== null && !changing[p]);

  useEffect(() => {
    if (bill || held || !ready) return;
    const timer = setTimeout(() => setBill(true), 900);
    return () => clearTimeout(timer);
  }, [bill, held, ready]);

  // No clicks or gestures from touches: every finger counts on pointer down, and no ghost click lands on the bill.
  const noGestures = useCallback((table: HTMLDivElement) => {
    const stop = (e: TouchEvent) => e.preventDefault();
    table.addEventListener('touchstart', stop, { passive: false });
    return () => table.removeEventListener('touchstart', stop);
  }, []);
  const press = (act: () => void) => ({
    onPointerDown: (e: { button: number }) => e.button === 0 && act(),
    // Keyboard and screen readers.
    onClick: (e: { detail: number }) => e.detail === 0 && act(),
  });

  if (bill) {
    const done = (m = money) => onDone({ scores, money: m, seconds: seconds() });
    return (
      <div className="screen dark">
        <header>
          <Arrow
            onClick={() => {
              setHeld(true);
              setBill(false);
            }}
          />
        </header>
        <Bill money={money} onChange={setMoney} onSkip={() => done(NO_MONEY)} done={<button type="button" className="primary" onClick={() => done()}>Done</button>} />
      </div>
    );
  }

  return (
    <div className="screen dark table">
      <div ref={noGestures} className="panels">
        {PARTS.map((part) => {
          const name = PART_NAMES[part];
          const score = scores[part];
          const choose = (s: Score) => () => {
            setScores((all) => ({ ...all, [part]: s }));
            setChanging((all) => ({ ...all, [part]: false }));
            setHeld(false);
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
        <button type="button" className="skip" {...press(() => setBill(true))}>Skip</button>
      </div>
    </div>
  );
}
