import { useCallback, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { POT_ART } from './art';
import { PARTS, PART_NAMES, scoreAt, scoreText, type Part, type Score, type Scores } from './rules';

const art = (name: string) => `${import.meta.env.BASE_URL}art/${name}.webp`;
const { centerX: cx, centerY: cy, radius: r } = POT_ART;
const pct = (n: number) => `${n * 100}%`;
// Which way each quarter lies from the centre.
const DIR: Record<Part, [number, number]> = { broth: [-1, -1], meat: [1, -1], sauce: [-1, 1], service: [1, 1] };
const LIQUID: Part[] = ['broth', 'service'];
const EDGE_REACH_PX = 26;
// 1% of the pot's width of spare picture on each side of a liquid, for the drift.
const spare = 0.01 / (2 * r);
const foodBox: CSSProperties = { left: pct(-spare), top: pct(-spare), width: pct(1 + 2 * spare), height: pct(1 + 2 * spare) };

const circleBox: CSSProperties = { left: pct(cx - r), top: pct(cy - r), width: pct(2 * r), height: pct(2 * r) };

/** An arc of a quarter in a 1000 x 1000 drawing of the pot's square. */
function arc(part: Part, radius: number) {
  const [dx, dy] = DIR[part];
  const x = cx * 1000, y = cy * 1000, q = radius * 1000;
  return `M ${x + dx * q} ${y} A ${q} ${q} 0 0 ${dx * dy > 0 ? 1 : 0} ${x} ${y + dy * q}`;
}

type Live = { part: Part; score: number; fill: number; x: number; y: number };
type Props = { scores: Scores; onSet?: (part: Part, score: Score) => void };

/** Read only without `onSet`. */
export function Pot({ scores, onSet }: Props) {
  const [live, setLive] = useState<Live | null>(null);
  const [flash, setFlash] = useState<{ part: Part; n: number } | null>(null);
  const pointer = useRef<{ id: number; part: Part } | null>(null);

  // Without this, Chromium swallows the first tap after a quick slide (it takes it as stopping a fling).
  // It has to be a native listener: React's touch listeners are passive.
  const noGestures = useCallback((surface: HTMLDivElement) => {
    const stop = (e: TouchEvent) => e.preventDefault();
    surface.addEventListener('touchstart', stop, { passive: false });
    return () => surface.removeEventListener('touchstart', stop);
  }, []);

  function measure(e: PointerEvent<HTMLDivElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - box.left - cx * box.width;
    const y = e.clientY - box.top - cy * box.height;
    const R = r * box.width;
    return { x, y, R, distance: Math.hypot(x, y) / R };
  }

  function follow(e: PointerEvent, part: Part, distance: number) {
    setLive({ part, score: scoreAt(distance), fill: Math.min(1, distance), x: e.clientX, y: e.clientY });
  }

  function down(e: PointerEvent<HTMLDivElement>) {
    if (pointer.current || e.button !== 0) return;
    const { x, y, R, distance } = measure(e);
    const part: Part = y < 0 ? (x < 0 ? 'broth' : 'meat') : x < 0 ? 'sauce' : 'service';
    const score = scores[part];
    if (typeof score === 'number') {
      const nearEdge = Math.abs(distance - score / 10) * R <= EDGE_REACH_PX;
      const outside = score >= 9 && distance >= score / 10 && distance <= 1;
      if (!nearEdge && !outside) return;
    } else if (distance > 1) return;
    pointer.current = { id: e.pointerId, part };
    // The cancelled touch no longer closes the keyboard by itself.
    if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
    e.currentTarget.setPointerCapture(e.pointerId);
    follow(e, part, distance);
  }

  function move(e: PointerEvent<HTMLDivElement>) {
    if (pointer.current?.id === e.pointerId) follow(e, pointer.current.part, measure(e).distance);
  }

  function up(e: PointerEvent<HTMLDivElement>) {
    if (pointer.current?.id !== e.pointerId) return;
    const { part } = pointer.current;
    const score = scoreAt(measure(e).distance);
    pointer.current = null;
    setLive(null);
    if (score === 10 && scores[part] !== 10) setFlash((f) => ({ part, n: (f?.n ?? 0) + 1 }));
    onSet!(part, score);
  }

  function cancel(e: PointerEvent) {
    if (pointer.current?.id !== e.pointerId) return;
    pointer.current = null;
    setLive(null);
  }

  function key(e: KeyboardEvent, part: Part) {
    const score = scores[part];
    const n = typeof score === 'number' ? score : 0;
    const next: Score | undefined = {
      ArrowUp: Math.min(10, n + 1),
      ArrowRight: Math.min(10, n + 1),
      ArrowDown: Math.max(1, n - 1),
      ArrowLeft: Math.max(1, n - 1),
      Home: 1,
      End: 10,
      Delete: null,
    }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    onSet!(part, next);
  }

  return (
    <div className={onSet ? 'pot' : 'pot readonly'}>
      <img className="layer" src={art('pot')} alt="" draggable={false} />
      {PARTS.map((part) => {
        const [dx, dy] = DIR[part];
        const score = scores[part];
        const fill = live?.part === part ? live.fill : typeof score === 'number' ? score / 10 : 0;
        return (
          <div key={part} className="quarter-clip" style={{ ...circleBox, clipPath: `inset(${dy < 0 ? '0' : '50%'} ${dx < 0 ? '50%' : '0'} ${dy < 0 ? '50%' : '0'} ${dx < 0 ? '0' : '50%'})` }}>
            {/* For a square box, circle(n%) is n% of its side. */}
            <div className={live?.part === part ? 'fill live' : 'fill'} data-part={part} style={{ clipPath: `circle(${fill * 50}% at 50% 50%)` }}>
              <img
                className={LIQUID.includes(part) ? 'food liquid' : 'food'}
                style={foodBox}
                src={art(part)}
                alt=""
                draggable={false}
              />
            </div>
          </div>
        );
      })}
      <img className="layer" src={art('cross')} alt="" draggable={false} />
      <svg className="layer" viewBox="0 0 1000 1000" aria-hidden="true">
        {PARTS.map((part) => scores[part] === null && live?.part !== part && <path key={part} className="dashed" d={arc(part, r * 0.88)} />)}
        {flash && <path key={flash.n} className="flash" d={arc(flash.part, r * 1.04)} />}
      </svg>
      {PARTS.map((part) => {
        const [dx, dy] = DIR[part];
        const score = live?.part === part ? live.score : scores[part];
        return (
          <div key={part} className="badge" style={{ left: pct(cx + dx * r * 0.46), top: pct(cy + dy * r * 0.46) }} aria-hidden={!!onSet}>
            <span className="word">{PART_NAMES[part]}</span>
            <span className="number">{score === null ? '?' : score === 'none' ? '–' : score}</span>
            {score === 'none' && <span className="none">none</span>}
          </div>
        );
      })}
      {onSet && (
        <>
          <div ref={noGestures} className="surface" data-testid="pot-surface" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel}>
            {PARTS.map((part) => {
              const [dx, dy] = DIR[part];
              const score = scores[part];
              return (
                <div
                  key={part}
                  className={`slider ${part}`}
                  style={{ left: pct(cx + (dx < 0 ? -r : 0)), top: pct(cy + (dy < 0 ? -r : 0)), width: pct(r), height: pct(r) }}
                  role="slider"
                  tabIndex={0}
                  aria-label={PART_NAMES[part]}
                  aria-valuemin={1}
                  aria-valuemax={10}
                  aria-valuenow={typeof score === 'number' ? score : undefined}
                  aria-valuetext={scoreText(score)}
                  onKeyDown={(e) => key(e, part)}
                />
              );
            })}
          </div>
          {PARTS.map((part) => {
            const empty = scores[part] === null;
            return (
              <button
                key={part}
                type="button"
                className={`corner ${part}`}
                aria-label={`${PART_NAMES[part]}: ${empty ? 'none' : 'clear'}`}
                onClick={() => onSet(part, empty ? 'none' : null)}
              >
                {empty ? 'None' : 'Clear'}
              </button>
            );
          })}
        </>
      )}
      {live && (
        <div
          className="finger-number"
          data-testid="finger-number"
          aria-hidden="true"
          style={{
            left: Math.min(Math.max(live.x, 40), window.innerWidth - 40),
            top: Math.max(live.y - 72, 40),
          }}
        >
          {live.score}
        </div>
      )}
    </div>
  );
}
