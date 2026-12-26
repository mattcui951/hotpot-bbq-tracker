import { useEffect, useState } from 'react';
import { NO_SCORES, PARTS, PART_NAMES, type Score } from '../rules';
import { Arrow, Bill, NO_MONEY, useClock, type Result } from './common';
import { PLACES, compare, type Answer, type Level } from './logic';

/** Way 3: better or worse than places you know. */
export function Compare({ onDone, onBack }: { onDone: (r: Result) => void; onBack: () => void }) {
  const [step, setStep] = useState(0);
  const [level, setLevel] = useState<Level>(7);
  const [showing, setShowing] = useState(false);
  const [scores, setScores] = useState(NO_SCORES);
  const [money, setMoney] = useState(NO_MONEY);
  const seconds = useClock();
  const part = PARTS[step];
  const place = part && PLACES.find((p) => p.scores[part] === level)!;

  function next() {
    setShowing(false);
    setLevel(7);
    setStep((s) => s + 1);
  }
  useEffect(() => {
    if (!showing) return;
    const timer = setTimeout(next, 700);
    return () => clearTimeout(timer);
  }, [showing]);

  function give(score: Score) {
    setScores({ ...scores, [part]: score });
    setShowing(true);
  }
  function answer(a: Answer) {
    const outcome = compare(level, a);
    if ('score' in outcome) give(outcome.score);
    else setLevel(outcome.ask);
  }

  if (showing) {
    return (
      <button type="button" className="screen paper shown" onClick={next}>
        {PART_NAMES[part]} {scores[part]}
      </button>
    );
  }
  const done = (m = money) => onDone({ scores, money: m, seconds: seconds() });

  return (
    <div className="screen paper">
      <header>
        <Arrow
          onClick={() => {
            if (part && level !== 7) setLevel(7);
            else if (step) setStep(step - 1);
            else onBack();
          }}
        />
        <span className="count">{step + 1} of 5</span>
      </header>
      {part ? (
        <>
          <div className="against">
            <p className="ask">Was the {PART_NAMES[part].toLowerCase()} better than at</p>
            <h1>{place.name}</h1>
            <p>you gave it a {level}</p>
          </div>
          <button type="button" className="big better" onClick={() => answer('better')}>Better</button>
          <button type="button" className="big same" onClick={() => answer('same')}>About the same</button>
          <button type="button" className="big worse" onClick={() => answer('worse')}>Worse</button>
          <button type="button" className="text" onClick={() => give('none')}>There was none</button>
        </>
      ) : (
        <Bill money={money} onChange={setMoney} onSkip={() => done(NO_MONEY)} done={<button type="button" className="primary" onClick={() => done()}>Done</button>} />
      )}
    </div>
  );
}
