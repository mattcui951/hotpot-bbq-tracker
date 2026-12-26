import { useEffect, useState } from 'react';
import { NO_SCORES, PARTS, PART_NAMES, type Score } from '../rules';
import { Arrow, Bill, NO_MONEY, picture, useClock, type Result } from './common';

/** Way 2: one question at a time. */
export function Steps({ onDone, onBack }: { onDone: (r: Result) => void; onBack: () => void }) {
  const [step, setStep] = useState(0);
  const [forward, setForward] = useState(false);
  const [picked, setPicked] = useState(false);
  const [scores, setScores] = useState(NO_SCORES);
  const [money, setMoney] = useState(NO_MONEY);
  const seconds = useClock();
  const part = PARTS[step];

  useEffect(() => {
    if (!picked) return;
    const timer = setTimeout(() => {
      setPicked(false);
      setForward(true);
      setStep((s) => s + 1);
    }, 250);
    return () => clearTimeout(timer);
  }, [picked]);

  function answer(score: Score) {
    if (picked) return;
    setScores({ ...scores, [part]: score });
    setPicked(true);
  }

  const top = (
    <header>
      <Arrow
        onClick={() => {
          if (!step) return onBack();
          setPicked(false);
          setForward(false);
          setStep(step - 1);
        }}
      />
      <span className="count">{step + 1} of 5</span>
    </header>
  );
  const done = (m = money) => onDone({ scores, money: m, seconds: seconds() });

  return (
    <div key={step} className={`screen ${part ? 'photo' : 'dark'}${forward ? ' slide' : ''}`}>
      {part ? (
        <>
          <div className="backdrop" style={{ backgroundImage: `url(${picture(part)})` }} />
          {top}
          <h1 className="question">How was the {PART_NAMES[part].toLowerCase()}?</h1>
          <div className="answers">
            <div className="numbers">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                <button key={n} type="button" aria-label={`${PART_NAMES[part]} ${n}`} aria-pressed={scores[part] === n} onClick={() => answer(n)}>
                  {n}
                </button>
              ))}
            </div>
            <div className="ends"><span>poor</span><span>the best</span></div>
            <button type="button" className="no-score" aria-pressed={scores[part] === 'none'} onClick={() => answer('none')}>There was none</button>
          </div>
        </>
      ) : (
        <>
          {top}
          <Bill money={money} onChange={setMoney} onSkip={() => done(NO_MONEY)} done={<button type="button" className="primary" onClick={() => done()}>Done</button>} />
        </>
      )}
    </div>
  );
}
