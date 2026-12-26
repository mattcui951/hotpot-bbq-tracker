import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { End, type Result } from './common';
import { Compare } from './Compare';
import { Everyone } from './Everyone';
import { Steps } from './Steps';
import { Tap } from './Tap';
import './try.css';

const WAYS = [
  { name: 'Tap the numbers', Way: Tap, look: 'tap' },
  { name: 'One question at a time', Way: Steps, look: 'dark' },
  { name: 'Better or worse', Way: Compare, look: 'paper' },
  { name: 'Everyone at once', Way: Everyone, look: 'dark' },
];
const TIMES = 'try-times';

function times(): Record<number, number> {
  try {
    return JSON.parse(sessionStorage.getItem(TIMES) ?? '{}');
  } catch {
    return {};
  }
}

// True when the start page is one step back in the history.
let fromStart = false;
function toStart() {
  if (fromStart) history.back();
  else location.replace('#');
}

function Run({ index }: { index: number }) {
  const [result, setResult] = useState<Result | null>(null);
  const [attempt, setAttempt] = useState(0);
  const { Way, look } = WAYS[index];

  function done(r: Result) {
    try {
      sessionStorage.setItem(TIMES, JSON.stringify({ ...times(), [index + 1]: r.seconds }));
    } catch {
      // The time is then only missing from the start page.
    }
    setResult(r);
  }

  if (!result) return <Way key={attempt} onDone={done} onBack={toStart} />;
  const last = index === WAYS.length - 1;
  return (
    <div className={`screen ${look}`}>
      <End
        result={result}
        nextLabel={last ? 'Back to the four ways' : 'Try the next way'}
        // Replaces the history entry, so the phone's back button still leads to the start page.
        onNext={() => (last ? toStart() : location.replace(`#${index + 2}`))}
        onAgain={() => {
          setResult(null);
          setAttempt(attempt + 1);
        }}
      />
    </div>
  );
}

function Try() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const change = () => {
      if (!WAYS[Number(location.hash.slice(1)) - 1]) fromStart = false;
      setHash(location.hash);
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, []);
  const index = Number(hash.slice(1)) - 1;
  if (WAYS[index]) return <Run key={index} index={index} />;

  const tried = times();
  return (
    <div className="screen start">
      <h1>Four ways to rate</h1>
      <p>Same dinner each time: Copper Crane, four people, a bill of $231.40. Score it as you like. Nothing is saved.</p>
      {WAYS.map(({ name }, i) => (
        <button
          key={name}
          type="button"
          className="way"
          onClick={() => {
            fromStart = true;
            location.hash = String(i + 1);
          }}
        >
          <span>{i + 1}. {name}</span>
          {tried[i + 1] !== undefined && <small>{tried[i + 1]} {tried[i + 1] === 1 ? 'second' : 'seconds'}</small>}
        </button>
      ))}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<Try />);
