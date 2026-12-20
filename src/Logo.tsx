import { useEffect, useRef, useState } from 'react';
import { drawMark, drawWordmark, loadWordmarkFont } from './logo';
import { guessLang } from './i18n';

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

const WORDS: Record<string, [string, string, string]> = {
  en: ['Tap to open', 'Open without sound', 'Skip'],
  ta: ['திறக்க தொடுங்கள்', 'ஒலி இல்லாமல் திற', 'தவிர்'],
  hi: ['खोलने के लिए छुएँ', 'बिना आवाज़ खोलें', 'छोड़ें'],
  te: ['తెరవడానికి తాకండి', 'శబ్దం లేకుండా తెరవండి', 'దాటవేయి'],
  kn: ['ತೆರೆಯಲು ಸ್ಪರ್ಶಿಸಿ', 'ಶಬ್ದವಿಲ್ಲದೆ ತೆರೆಯಿರಿ', 'ಬಿಟ್ಟುಬಿಡಿ'],
  ml: ['തുറക്കാൻ തൊടുക', 'ശബ്ദമില്ലാതെ തുറക്കുക', 'ഒഴിവാക്കുക'],
  bn: ['খুলতে ছুঁয়ে দিন', 'শব্দ ছাড়া খুলুন', 'এড়িয়ে যান'],
  mr: ['उघडण्यासाठी स्पर्श करा', 'आवाजाशिवाय उघडा', 'वगळा'],
  gu: ['ખોલવા માટે સ્પર્શ કરો', 'અવાજ વગર ખોલો', 'છોડો'],
  pa: ['ਖੋਲ੍ਹਣ ਲਈ ਛੂਹੋ', 'ਬਿਨਾਂ ਆਵਾਜ਼ ਖੋਲ੍ਹੋ', 'ਛੱਡੋ'],
  or: ['ଖୋଲିବାକୁ ଛୁଅଁନ୍ତୁ', 'ଶବ୍ଦ ବିନା ଖୋଲନ୍ତୁ', 'ଛାଡନ୍ତୁ'],
};
const BEAT = 60 / 96; // the music's tempo; the glow pulses with the tabla
const DROP = 3.0; // the temple bell and the beat come in here
const OPEN_AT = 8.0; // the app opens while the music plays its last phrase

type Phase = 'seed' | 'ask' | 'play' | 'gone';

/**
 * The opening: the banyan grows from the ground with its own music (veena, tabla,
 * bansuri, temple bell), VAMSHAVALI rises as the bell rings, the light pulses with
 * the beat and petals drift down, then the app opens on the whole family tree.
 * Phones only allow sound after a tap, so when the browser holds the sound back we
 * first show the seed glowing with a "Tap to open" button. Once per visit.
 */
export function Splash() {
  const [show, setShow] = useState(() => {
    try {
      return !sessionStorage.getItem(SEEN);
    } catch {
      return true;
    }
  });
  const [phase, setPhase] = useState<Phase>('seed');
  const [leaving, setLeaving] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const playStart = useRef(0);
  const phaseRef = useRef<Phase>('seed');
  const words = (() => {
    let lang = 'en';
    try {
      lang = guessLang();
    } catch {
      /* fall back to English */
    }
    return WORDS[lang] || WORDS.en;
  })();

  const setP = (p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  };
  const begin = () => {
    playStart.current = performance.now();
    setP('play');
  };
  const leave = (fadeMusic: boolean) => {
    if (phaseRef.current === 'gone') return;
    setP('gone');
    setLeaving(true);
    window.setTimeout(() => setShow(false), 650);
    const a = audio.current;
    if (fadeMusic && a && !a.paused) {
      const h = window.setInterval(() => {
        a.volume = Math.max(0, a.volume - 0.08);
        if (a.volume <= 0.01) {
          a.pause();
          window.clearInterval(h);
        }
      }, 60);
      // phones that ignore volume changes: stop it after the fade time
      window.setTimeout(() => a.pause(), 1300);
    }
  };
  const openWithMusic = () => {
    const a = audio.current;
    if (a) {
      a.currentTime = 0;
      a.play().catch(() => {
        /* still blocked: open in silence */
      });
    }
    begin();
  };

  useEffect(() => {
    if (!show) return;
    try {
      sessionStorage.setItem(SEEN, '1');
    } catch {
      /* private mode */
    }
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const a = new Audio(import.meta.env.BASE_URL + 'intro.mp3');
    a.preload = 'auto';
    audio.current = a;
    // try to start straight away; most phones say no until the first tap
    let decided = false;
    const ask = window.setTimeout(() => {
      if (!decided) {
        decided = true;
        setP('ask');
      }
    }, 900);
    a.play()
      .then(() => {
        if (decided) return a.pause();
        decided = true;
        begin();
      })
      .catch(() => {
        if (decided) return;
        decided = true;
        setP('ask');
      });

    const el = canvas.current!;
    const ctx = el.getContext('2d')!;
    const size = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      el.width = Math.round(window.innerWidth * dpr);
      el.height = Math.round(window.innerHeight * dpr);
    };
    size();
    const petals = Array.from({ length: 22 }, (_, i) => ({
      x: (i * 0.618 + 0.07) % 1,
      d: 0.35 + ((i * 0.37) % 1) * 0.65,
      r: (i * 1.7) % 6.28,
      c: ['#f5a623', '#f7c948', '#e8743b', '#fbe3a1', '#e85d75'][i % 5],
      delay: ((i * 0.41) % 1) * 2.2,
    }));
    let raf = 0;
    const frame = (now: number) => {
      const w = el.width;
      const h = el.height;
      ctx.clearRect(0, 0, w, h);
      const treeW = Math.min(w * 0.88, h * 0.62);
      const font = Math.min(treeW * 0.13, (w * 0.84) / 9.4);
      const block = treeW * 0.75 + font * 3.2;
      const top = (h - block) / 2 - h * 0.02;
      const cx = w / 2;
      const p = phaseRef.current;
      if (p === 'seed' || p === 'ask') {
        // the seed waits in a warm glow
        const k = now / 1000;
        const pulse = 0.5 + 0.5 * Math.sin(k * 2.4);
        const gy = top + treeW * 0.7;
        const g = ctx.createRadialGradient(cx, gy, 0, cx, gy, treeW * (0.32 + 0.05 * pulse));
        g.addColorStop(0, `rgba(255, 214, 120, ${0.55 + 0.25 * pulse})`);
        g.addColorStop(1, 'rgba(255, 214, 120, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        drawMark(ctx, cx, top + treeW * 0.375, treeW, 0.07, 0);
      } else {
        const s = still ? 99 : (now - playStart.current) / 1000;
        // the glow behind the tree breathes with the beat once the tabla comes in
        if (s > DROP - 0.2) {
          const beatPh = ((s - DROP) / BEAT) % 1;
          const on = Math.min(1, (s - DROP + 0.2) / 0.6);
          const pulse = Math.exp(-Math.max(0, beatPh) * 5) * on;
          const gy = top + treeW * 0.4;
          const g = ctx.createRadialGradient(cx, gy, 0, cx, gy, treeW * (0.62 + 0.04 * pulse));
          g.addColorStop(0, `rgba(255, 220, 140, ${0.28 + 0.22 * pulse})`);
          g.addColorStop(1, 'rgba(255, 220, 140, 0)');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, w, h);
        }
        const sway = still ? 0 : Math.sin(s * 1.6) * 0.012 * Math.min(1, Math.max(0, s - 1.8));
        drawMark(ctx, cx, top + treeW * 0.375, treeW, Math.min(1, s / 2.4), sway);
        const wy = top + treeW * 0.75 + font * 1.25;
        drawWordmark(ctx, cx, wy, font, Math.min(1, (s - 2.0) / 1.0), (s - DROP) / 0.8);
        // marigold petals drift down after the bell
        if (!still && s > DROP) {
          for (const pt of petals) {
            const age = s - DROP - pt.delay;
            if (age < 0) continue;
            const y = ((age * pt.d * 0.22) % 1.15) * h - h * 0.05;
            const x = (pt.x + Math.sin(age * 1.3 + pt.r) * 0.03) * w;
            const sz = Math.max(4, w * 0.009) * (0.7 + pt.d * 0.6);
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(pt.r + age * 1.8 * pt.d);
            ctx.globalAlpha = Math.min(1, age / 0.4) * 0.85;
            ctx.fillStyle = pt.c;
            ctx.beginPath();
            ctx.ellipse(0, 0, sz, sz * 0.55, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
        if (s >= (still ? 1.6 : OPEN_AT)) leave(false);
      }
      if (phaseRef.current !== 'gone') raf = requestAnimationFrame(frame);
    };
    loadWordmarkFont().finally(() => {
      raf = requestAnimationFrame(frame);
    });
    window.addEventListener('resize', size);
    return () => {
      window.clearTimeout(ask);
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', size);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show]);

  if (!show) return null;
  return (
    <div className={'splash' + (leaving ? ' out' : '')} role="dialog" aria-label="Vamshavali">
      <canvas ref={canvas} onPointerDown={() => phase === 'ask' && openWithMusic()} />
      {phase === 'ask' && (
        <div className="splash-ask">
          <button type="button" className="splash-open" onClick={openWithMusic}>
            <span aria-hidden="true">♪</span> {words[0]}
          </button>
          <button type="button" className="splash-quiet" onClick={begin}>
            {words[1]}
          </button>
        </div>
      )}
      {phase === 'play' && (
        <button type="button" className="splash-skip" onClick={() => leave(true)}>
          {words[2]} ›
        </button>
      )}
    </div>
  );
}
