import { useCallback, useRef, useState, type PointerEvent } from 'react';
import { NO_SCORES, PARTS, PART_NAMES, type Part, type Score } from '../rules';
import { Arrow, Bill, NO_MONEY, picture, priceText, useClock, type Result } from './common';

const CELLS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

function Row({ part, score, onSet }: { part: Part; score: Score; onSet: (s: Score) => void }) {
  const slide = useRef<{ id: number; before: Score; start: number; moved: boolean } | null>(null);
  // Without this, Chromium swallows the first tap after a quick slide (see Pot.tsx).
  const noGestures = useCallback((row: HTMLDivElement) => {
    const stop = (e: TouchEvent) => e.preventDefault();
    row.addEventListener('touchstart', stop, { passive: false });
    return () => row.removeEventListener('touchstart', stop);
  }, []);

  function cell(e: PointerEvent) {
    const box = e.currentTarget.getBoundingClientRect();
    return Math.min(10, Math.max(1, Math.floor(((e.clientX - box.left) / box.width) * 10) + 1));
  }

  return (
    <div className="row">
      <div className="row-head">
        <img src={picture(part)} alt="" />
        <h2>{PART_NAMES[part]}</h2>
        <button type="button" className="text none" aria-label={`${PART_NAMES[part]} none`} aria-pressed={score === 'none'} onClick={() => onSet(score === 'none' ? null : 'none')}>
          None
        </button>
      </div>
      <div
        ref={noGestures}
        className={score === 'none' ? 'cells faded' : 'cells'}
        onPointerDown={(e) => {
          if (slide.current || e.button !== 0) return;
          const n = cell(e);
          slide.current = { id: e.pointerId, before: score, start: n, moved: false };
          e.currentTarget.setPointerCapture(e.pointerId);
          onSet(n);
        }}
        onPointerMove={(e) => {
          if (slide.current?.id !== e.pointerId) return;
          const n = cell(e);
          if (n !== slide.current.start) slide.current.moved = true;
          onSet(n);
        }}
        onPointerUp={(e) => {
          const s = slide.current;
          if (s?.id !== e.pointerId) return;
          slide.current = null;
          // A tap on the number already chosen clears it.
          if (!s.moved && s.before === s.start) onSet(null);
        }}
        onPointerCancel={(e) => {
          if (slide.current?.id !== e.pointerId) return;
          onSet(slide.current.before);
          slide.current = null;
        }}
      >
        {CELLS.map((n) => (
          <button
            key={n}
            type="button"
            className={score === n ? 'chosen' : typeof score === 'number' && n < score ? 'lower' : undefined}
            aria-label={`${PART_NAMES[part]} ${n}`}
            aria-pressed={score === n}
            // Keyboard and screen readers only: fingers are handled by the row.
            onClick={(e) => e.detail === 0 && onSet(score === n ? null : n)}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Tap({ onDone, onBack }: { onDone: (r: Result) => void; onBack: () => void }) {
  const [scores, setScores] = useState(NO_SCORES);
  const [money, setMoney] = useState(NO_MONEY);
  const [sheet, setSheet] = useState(false);
  const seconds = useClock();
  const price = priceText(money);

  return (
    <div className="screen tap">
      <header>
        <Arrow onClick={onBack} />
        <h1>Copper Crane</h1>
      </header>
      {PARTS.map((part) => (
        <Row key={part} part={part} score={scores[part]} onSet={(s) => setScores((all) => ({ ...all, [part]: s }))} />
      ))}
      <div className="tap-end">
        <button type="button" className="outline bill-button" onClick={() => setSheet(true)}>
          <span>Bill and people</span>
          {price?.includes('each') && <strong>{price}</strong>}
        </button>
        <button type="button" className="primary" onClick={() => onDone({ scores, money, seconds: seconds() })}>Done</button>
      </div>
      {sheet && (
        <div className="sheet" role="dialog" aria-label="Bill and people">
          <Bill
            money={money}
            onChange={setMoney}
            onSkip={() => {
              setMoney(NO_MONEY);
              setSheet(false);
            }}
            done={<button type="button" className="primary" onClick={() => setSheet(false)}>OK</button>}
          />
        </div>
      )}
    </div>
  );
}
