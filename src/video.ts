// Makes a short vertical (9:16) video of the family tree in the browser:
// title card, the whole tree, a camera that travels generation by generation, and an end card.
// Recorded from a canvas with MediaRecorder, with optional gentle music made with Web Audio.
import type { Scene } from './scene';
import { CARD_W } from './scene';

export type VideoText = { title: string; subtitle: string; generation: (n: number) => string; madeWith: string };

const W = 1080;
const H = 1920;
const FPS = 30;

const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

function pickMime(): string {
  const options = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  for (const m of options) if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) return m;
  return '';
}

type Cam = { x: number; y: number; z: number }; // centre in sheet px, zoom = output px per sheet px

/** Soft tanpura drone and a slow pentatonic tune (Mohanam notes). */
function startMusic(ctx: AudioContext, dest: AudioNode, seconds: number) {
  const master = ctx.createGain();
  master.gain.value = 0.0001;
  master.gain.exponentialRampToValueAtTime(0.5, ctx.currentTime + 1.2);
  master.gain.setValueAtTime(0.5, ctx.currentTime + seconds - 1.5);
  master.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + seconds);
  master.connect(dest);
  const sa = 146.83; // D3
  for (const f of [sa / 2, (sa * 3) / 4, sa / 2]) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.value = f;
    g.gain.value = 0.08;
    o.connect(g).connect(master);
    o.start();
    o.stop(ctx.currentTime + seconds);
  }
  const scale = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2, 9 / 4];
  const tune = [0, 2, 3, 4, 3, 2, 1, 2, 0, 1, 2, 4, 5, 4, 3, 2, 3, 4, 6, 5, 4, 3, 2, 0];
  const step = 0.62;
  for (let i = 0; i * step < seconds - 1.5; i++) {
    const t0 = ctx.currentTime + 0.4 + i * step;
    const f = sa * 2 * scale[tune[i % tune.length]];
    const o = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'triangle';
    o2.type = 'sine';
    o.frequency.value = f;
    o2.frequency.value = f * 2;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.22, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + step * 1.6);
    o.connect(g);
    o2.connect(g);
    g.connect(master);
    o.start(t0);
    o2.start(t0);
    o.stop(t0 + step * 1.7);
    o2.stop(t0 + step * 1.7);
  }
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

export async function makeVideo(opts: {
  image: HTMLImageElement; // the tree sheet rendered at `scale`
  scale: number;
  scene: Scene;
  text: VideoText;
  music: boolean;
  fontFamily: string;
  onProgress: (p: number) => void;
}): Promise<{ blob: Blob; ext: string }> {
  const { image, scale, scene, text, music, fontFamily, onProgress } = opts;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // camera keyframes
  const fitAll: Cam = { x: scene.width / 2, y: scene.height / 2, z: Math.min(W / scene.width, H / scene.height) * 0.96 };
  // close enough to read faces and names: about four people across the screen
  const zClose = Math.max(fitAll.z * 1.3, Math.min(2.2, W / (CARD_W * 4.6)));
  const halfView = W / zClose / 2;

  type Seg = { kind: 'title' | 'move' | 'hold' | 'end'; dur: number; from?: Cam; to?: Cam; caption?: string };
  const segs: Seg[] = [{ kind: 'title', dur: 2.6 }, { kind: 'hold', dur: 1.6, from: fitAll, to: { ...fitAll, z: fitAll.z * 1.05 } }];
  let prev: Cam = { ...fitAll, z: fitAll.z * 1.05 };
  scene.rows.forEach((r, i) => {
    const xs = r.ids.map((id) => scene.people.find((p) => p.id === id)!.x);
    const minX = Math.min(...xs) + CARD_W / 2;
    const maxX = Math.max(...xs) + CARD_W / 2;
    const y = r.y + 90;
    const span = maxX - minX;
    const caption = text.generation(i + 1);
    if (span <= halfView * 1.6) {
      const c = { x: (minX + maxX) / 2, y, z: Math.min(zClose, (W * 0.85) / (span + CARD_W * 1.4)) };
      segs.push({ kind: 'move', dur: 1.3, from: prev, to: c, caption });
      segs.push({ kind: 'hold', dur: 1.6, from: c, to: { ...c, z: c.z * 1.05 }, caption });
      prev = { ...c, z: c.z * 1.05 };
    } else {
      // pan along a wide generation, left to right
      const start = { x: minX + halfView * 0.7, y, z: zClose };
      const end = { x: maxX - halfView * 0.7, y, z: zClose };
      segs.push({ kind: 'move', dur: 1.3, from: prev, to: start, caption });
      segs.push({ kind: 'hold', dur: Math.min(5, Math.max(1.8, (end.x - start.x) / 420)), from: start, to: end, caption });
      prev = end;
    }
  });
  segs.push({ kind: 'move', dur: 1.6, from: prev, to: fitAll });
  segs.push({ kind: 'end', dur: 2.8, from: fitAll, to: fitAll });
  const total = segs.reduce((s, x) => s + x.dur, 0);

  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#17323b');
  bg.addColorStop(1, '#2f6b4f');

  const drawTree = (cam: Cam, alpha = 1) => {
    ctx.fillStyle = scene.style === 'tree' ? '#e8f1e2' : '#fafaf5';
    ctx.fillRect(0, 0, W, H);
    const sw = W / cam.z;
    const sh = H / cam.z;
    const sx = cam.x - sw / 2;
    const sy = cam.y - sh / 2;
    ctx.globalAlpha = alpha;
    ctx.drawImage(image, sx * scale, sy * scale, sw * scale, sh * scale, 0, 0, W, H);
    ctx.globalAlpha = 1;
  };

  const caption = (s: string, a: number) => {
    ctx.globalAlpha = a;
    ctx.font = `800 64px ${fontFamily}`;
    const w = ctx.measureText(s).width + 90;
    ctx.fillStyle = 'rgba(23,50,59,0.88)';
    const x = (W - w) / 2;
    const y = H - 250;
    ctx.beginPath();
    ctx.roundRect(x, y, w, 110, 55);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(s, W / 2, y + 58);
    ctx.globalAlpha = 1;
  };

  const card = (a: number, big: string, small: string) => {
    ctx.globalAlpha = a;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    // a small tree mark
    ctx.fillStyle = '#e0a526';
    ctx.beginPath();
    ctx.arc(W / 2, 640, 54, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7fc48f';
    ctx.beginPath();
    ctx.arc(W / 2 - 120, 820, 46, 0, Math.PI * 2);
    ctx.arc(W / 2 + 120, 820, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fafaf5';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(W / 2, 694);
    ctx.lineTo(W / 2, 740);
    ctx.lineTo(W / 2 - 120, 740);
    ctx.lineTo(W / 2 - 120, 774);
    ctx.moveTo(W / 2, 740);
    ctx.lineTo(W / 2 + 120, 740);
    ctx.lineTo(W / 2 + 120, 774);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `800 96px ${fontFamily}`;
    const lines = wrapText(ctx, big, W - 160);
    lines.forEach((l, i) => ctx.fillText(l, W / 2, 1060 + i * 116));
    ctx.font = `400 54px ${fontFamily}`;
    ctx.fillStyle = '#d9e9de';
    ctx.fillText(small, W / 2, 1060 + lines.length * 116 + 40);
    ctx.globalAlpha = 1;
  };

  const frameAt = (tsec: number) => {
    let acc = 0;
    for (const s of segs) {
      if (tsec < acc + s.dur || s === segs[segs.length - 1]) {
        const p = Math.min(1, Math.max(0, (tsec - acc) / s.dur));
        if (s.kind === 'title') {
          card(Math.min(1, p * 3), text.title, text.subtitle);
          return;
        }
        const e = ease(p);
        const cam: Cam = { x: s.from!.x + (s.to!.x - s.from!.x) * e, y: s.from!.y + (s.to!.y - s.from!.y) * e, z: s.from!.z + (s.to!.z - s.from!.z) * e };
        drawTree(cam);
        if (s.caption) caption(s.caption, s.kind === 'move' ? Math.min(1, p * 2) : 1);
        if (s.kind === 'end') {
          card(Math.min(1, Math.max(0, (p - 0.35) * 2.5)), text.title, text.madeWith);
        }
        return;
      }
      acc += s.dur;
    }
  };

  const mime = pickMime();
  if (!mime) throw new Error('This browser cannot record video');
  const stream = canvas.captureStream(FPS);
  let audioCtx: AudioContext | null = null;
  if (music) {
    try {
      audioCtx = new AudioContext();
      const dest = audioCtx.createMediaStreamDestination();
      startMusic(audioCtx, dest, total);
      dest.stream.getAudioTracks().forEach((tr) => stream.addTrack(tr));
    } catch {
      audioCtx = null;
    }
  }
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise<void>((res) => (rec.onstop = () => res()));

  frameAt(0);
  rec.start(250);
  const t0 = performance.now();
  await new Promise<void>((resolve) => {
    const tick = () => {
      const tsec = (performance.now() - t0) / 1000;
      frameAt(Math.min(tsec, total));
      onProgress(Math.min(99, Math.round((tsec / total) * 100)));
      if (tsec >= total) return resolve();
      // timers keep running when the tab is in the background, unlike animation frames
      setTimeout(tick, 1000 / FPS);
    };
    tick();
  });
  rec.stop();
  await done;
  stream.getTracks().forEach((tr) => tr.stop());
  audioCtx?.close();
  onProgress(100);
  const type = mime.split(';')[0];
  return { blob: new Blob(chunks, { type }), ext: type === 'video/mp4' ? 'mp4' : 'webm' };
}
