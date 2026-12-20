import { useEffect, useId, useRef, useState } from 'react';
import { CREAM, DOTS, GOLD, LEAF_PATHS, ROOT_PATHS, TEAL, TREE_PATHS, drawMark, drawWordmark, loadWordmarkFont } from './logo';

/** the Vamshavali mark as a crisp SVG (header, start screen) */
export function LogoMark({ size = 40 }: { size?: number }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" className="logo-mark">
      <defs>
        <linearGradient id={`g${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={GOLD[0]} />
          <stop offset=".55" stopColor={GOLD[1]} />
          <stop offset="1" stopColor={GOLD[2]} />
        </linearGradient>
        <radialGradient id={`b${id}`} cx=".5" cy=".38" r=".7">
          <stop offset="0" stopColor={TEAL[0]} />
          <stop offset="1" stopColor={TEAL[1]} />
        </radialGradient>
      </defs>
      <circle cx="50" cy="50" r="49" fill={`url(#b${id})`} />
      <circle cx="50" cy="50" r="45.5" fill="none" stroke={`url(#g${id})`} strokeWidth="1.6" />
      <circle cx="50" cy="50" r="42.3" fill="none" stroke={`url(#g${id})`} strokeWidth=".5" opacity=".6" />
      <g fill={`url(#g${id})`}>
        {[...TREE_PATHS, ...LEAF_PATHS].map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      <g fill="none" stroke={`url(#g${id})`} strokeWidth="1.7" strokeLinecap="round">
        {ROOT_PATHS.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      {DOTS.map(([x, y, r, cream]) => (
        <circle key={x + ',' + y} cx={x} cy={y} r={r} fill={cream ? CREAM : `url(#g${id})`} />
      ))}
    </svg>
  );
}

export function Wordmark({ small }: { small?: boolean }) {
  return <span className={'wordmark' + (small ? ' small' : '')}>VAMSHAVALI</span>;
}

const SEEN = 'vamshavali-splash';

/**
 * The opening animation: the ring draws, the tree grows from its roots, the family
 * pops in, then VAMSHAVALI rises letter by letter with a light sweep. About 3 seconds,
 * once per visit; a tap skips it.
 */
export function Splash() {
  const [show, setShow] = useState(() => {
    try {
      return !sessionStorage.getItem(SEEN);
    } catch {
      return true;
    }
  });
  const [leaving, setLeaving] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!show) return;
    try {
      sessionStorage.setItem(SEEN, '1');
    } catch {
      /* private mode */
    }
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const total = still ? 900 : 3000;
    let raf = 0;
    let t0 = 0;
    let done = false;
    const leave = () => {
      if (done) return;
      done = true;
      setLeaving(true);
      window.setTimeout(() => setShow(false), 450);
    };
    const el = canvas.current!;
    const ctx = el.getContext('2d')!;
    const size = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      el.width = Math.round(window.innerWidth * dpr);
      el.height = Math.round(window.innerHeight * dpr);
    };
    size();
    const frame = (now: number) => {
      if (!t0) t0 = now;
      const ms = now - t0;
      const w = el.width;
      const h = el.height;
      ctx.clearRect(0, 0, w, h);
      const unit = Math.min(w, h * 0.62);
      const mark = unit * 0.46;
      const font = Math.min(unit * 0.1, (w * 0.82) / 9.6);
      const cy = h / 2 - font * 0.9;
      const s = still ? 1 : ms / 1000;
      drawMark(ctx, w / 2, cy - mark * 0.1, mark, still ? 1 : Math.min(1, s / 1.4));
      drawWordmark(ctx, w / 2, cy + mark * 0.55 + font * 0.9, font, still ? 1 : Math.min(1, (s - 0.95) / 1.1), still ? -1 : (s - 1.9) / 0.7);
      if (ms >= total) leave();
      else raf = requestAnimationFrame(frame);
    };
    loadWordmarkFont().finally(() => {
      raf = requestAnimationFrame(frame);
    });
    window.addEventListener('resize', size);
    const skip = () => leave();
    el.addEventListener('pointerdown', skip);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', size);
      el.removeEventListener('pointerdown', skip);
    };
  }, [show]);

  if (!show) return null;
  return (
    <div className={'splash' + (leaving ? ' out' : '')} role="img" aria-label="Vamshavali">
      <canvas ref={canvas} />
    </div>
  );
}
