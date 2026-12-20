import { useEffect, useRef, useState } from 'react';
import { drawMark, drawWordmark, loadWordmarkFont } from './logo';

/** the banyan mark on a small canvas (header, start screen) */
export function LogoMark({ size = 40 }: { size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const w = Math.round(size * 1.35);
  const h = size;
  useEffect(() => {
    const el = ref.current!;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    el.width = Math.round(w * dpr);
    el.height = Math.round(h * dpr);
    const ctx = el.getContext('2d')!;
    ctx.scale(dpr, dpr);
    // the tree is 200 x 150 units; ground sits near the bottom, so nudge it up a little
    drawMark(ctx, w / 2, h / 2 + h * 0.02, w * 0.98, 1, 0, false);
  }, [w, h]);
  return <canvas ref={ref} className="logo-mark" style={{ width: w, height: h }} aria-hidden="true" />;
}

export function Wordmark({ small }: { small?: boolean }) {
  return <span className={'wordmark' + (small ? ' small' : '')}>VAMSHAVALI</span>;
}

const SEEN = 'vamshavali-splash';

/**
 * The opening animation: the banyan grows from the ground, its branches reach out,
 * the crown fills, the aerial roots come down, then VAMSHAVALI rises letter by letter
 * with a light sweep, while the tree sways gently. About 3.5 seconds, once per visit;
 * a tap skips it.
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
    const total = still ? 900 : 4100;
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
      const treeW = Math.min(w * 0.88, h * 0.62);
      const font = Math.min(treeW * 0.13, (w * 0.84) / 9.4);
      const block = treeW * 0.75 + font * 2.2;
      const top = (h - block) / 2;
      const s = still ? 99 : ms / 1000;
      const sway = still ? 0 : Math.sin(s * 1.6) * 0.012 * Math.min(1, Math.max(0, s - 1.8));
      drawMark(ctx, w / 2, top + treeW * 0.375, treeW, Math.min(1, s / 2.4), sway);
      drawWordmark(ctx, w / 2, top + treeW * 0.75 + font * 1.25, font, Math.min(1, (s - 2.0) / 1.1), (s - 3.0) / 0.8);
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
