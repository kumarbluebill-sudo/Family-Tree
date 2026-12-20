// Makes a short vertical (9:16) video of the family tree in the browser:
// title card, the whole tree, then the camera visits one family at a time (oldest first)
// with a soft spotlight and the family's name, then an end card.
// The tree look is drawn from three layers (sky, tree, ground) so the tree can sway,
// birds can fly and leaves can fall. Recorded with MediaRecorder; the music is made
// on the spot with Web Audio, so it is free to use anywhere.
import type { Family, Scene } from './scene';
import { CARD_H, CARD_W } from './scene';
import type { MusicStyle } from './music';
import { playVamshavaliMusic } from './music';
import { drawMark, drawWordmark, loadWordmarkFont } from './logo';
import { AudioBufferSource, BufferTarget, CanvasSource, Mp4OutputFormat, Output, QUALITY_HIGH, QUALITY_MEDIUM, canEncodeAudio, canEncodeVideo } from 'mediabunny';

export type VideoText = { title: string; subtitle: string; familyName: (f: Family) => string; madeWith: string };
export type VideoLayers = {
  all: HTMLImageElement;
  back?: HTMLImageElement;
  body?: HTMLImageElement;
  front?: HTMLImageElement;
  /** the tree without people, and one picture per generation (people only), oldest first */
  tree?: HTMLImageElement;
  gens?: HTMLImageElement[];
};

/** generations as rows of people, oldest (lowest on the tree) first; each row lists the people's tops */
export function generationRows(scene: Scene): number[][] {
  const ys = scene.people.filter((p) => !p.id.startsWith('ghost:')).map((p) => p.y).sort((a, b) => b - a);
  const rows: number[][] = [];
  for (const y of ys) {
    const row = rows[rows.length - 1];
    if (row && Math.abs(row[0] - y) < 40) {
      if (!row.includes(y)) row.push(y);
    } else rows.push([y]);
  }
  return rows;
}

const W = 1080;
const H = 1920;
const FPS = 30;
const INTRO = 4.4; // the banyan logo opening, in seconds

const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

function pickMime(): string {
  const options = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  for (const m of options) if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) return m;
  return '';
}

type Cam = { x: number; y: number; z: number }; // centre in sheet px, zoom = output px per sheet px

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
  layers: VideoLayers; // the tree sheet rendered at `scale`
  scale: number;
  scene: Scene;
  text: VideoText;
  /** built-in tune, the person's own song (file bytes), or silence */
  music: { kind: 'built'; style: MusicStyle } | { kind: 'song'; data: ArrayBuffer } | { kind: 'none' };
  fontFamily: string;
  /** one family only, or every family in turn */
  only?: string;
  onProgress: (p: number) => void;
}): Promise<{ blob: Blob; ext: string }> {
  const { layers, scene, text, music, fontFamily, only, onProgress } = opts;
  await loadWordmarkFont();
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const SW = scene.width;
  const SH = scene.height;
  const pos = new Map(scene.people.map((p) => [p.id, p]));
  const animated = scene.style === 'tree' && !!layers.back && (!!layers.body || (!!layers.tree && !!layers.gens)) && !!layers.front;

  // camera keyframes
  const fitAll: Cam = { x: SW / 2, y: SH / 2, z: Math.min(W / SW, H / SH) * 0.98 };
  const frameOf = (f: Family): { cam: Cam; box: [number, number, number, number] } => {
    const ids = [...f.parents, ...f.children].filter((id) => pos.has(id));
    const xs = ids.map((id) => pos.get(id)!.x);
    const ys = ids.map((id) => pos.get(id)!.y);
    const x0 = Math.min(...xs) - 22;
    const x1 = Math.max(...xs) + CARD_W + 22;
    const y0 = Math.min(...ys) - 22;
    const y1 = Math.max(...ys) + CARD_H + 10;
    // leave room: the family's faces grow a little more once the camera arrives
    const z = Math.max(fitAll.z * 1.15, Math.min(2.1, (W * 0.66) / (x1 - x0), (H * 0.4) / (y1 - y0)));
    return { cam: { x: (x0 + x1) / 2, y: (y0 + y1) / 2 + 40 / z, z }, box: [x0, y0, x1, y1] };
  };

  type Seg = { kind: 'intro' | 'title' | 'grow' | 'gen' | 'move' | 'hold' | 'end'; row?: number; ids?: string[]; focus?: [number, number]; dur: number; from?: Cam; to?: Cam; caption?: string; box?: [number, number, number, number]; badge?: string };
  const families = only ? scene.families.filter((f) => f.id === only) : scene.families;
  const many = families.length > 1;
  const holdDur = !many ? 5.5 : families.length > 10 ? 1.7 : 2.4;
  const segs: Seg[] = [
    { kind: 'intro', dur: INTRO },
    { kind: 'title', dur: 3.2 },
  ];
  // the tree opens: it grows from the ground, then each generation appears in turn, oldest first
  const reveal = animated && !!layers.tree && !!layers.gens?.length && !only;
  const rows = reveal ? generationRows(scene) : [];
  if (reveal) {
    const genDur = Math.max(0.9, Math.min(1.4, 6.5 / rows.length));
    segs.push({ kind: 'grow', dur: 1.9, from: { ...fitAll, z: fitAll.z * 0.97 }, to: fitAll });
    rows.forEach((_, r) => segs.push({ kind: 'gen', dur: genDur, row: r, from: fitAll, to: fitAll }));
    segs.push({ kind: 'hold', dur: 1.6, from: fitAll, to: { ...fitAll, z: fitAll.z * 1.06 } });
  } else segs.push({ kind: 'hold', dur: 2.4, from: fitAll, to: { ...fitAll, z: fitAll.z * 1.06 } });
  // each family: the camera flies in, the rest of the tree dims and the family's faces grow and glow,
  // then everything eases back out to the whole tree before the next family
  const overview: Cam = { ...fitAll, z: fitAll.z * 1.06 };
  let prev: Cam = overview;
  const inDur = families.length > 10 ? 1.0 : 1.3;
  const outDur = families.length > 10 ? 0.8 : 1.1;
  families.forEach((f, i) => {
    const { cam } = frameOf(f);
    const ids = [...f.parents, ...f.children].filter((id) => pos.has(id));
    const caption = text.familyName(f);
    const badge = many ? `${i + 1} / ${families.length}` : undefined;
    segs.push({ kind: 'move', dur: inDur, from: prev, to: cam, caption, badge, ids, focus: [0, 1] });
    const to = { ...cam, z: cam.z * 1.04 };
    segs.push({ kind: 'hold', dur: holdDur, from: cam, to, caption, badge, ids, focus: [1, 1] });
    if (many && i < families.length - 1) {
      segs.push({ kind: 'move', dur: outDur, from: to, to: overview, ids, focus: [1, 0] });
      prev = overview;
    } else prev = to;
  });
  segs.push({ kind: 'move', dur: 1.7, from: prev, to: fitAll });
  segs.push({ kind: 'end', dur: 3, from: fitAll, to: fitAll });
  const total = segs.reduce((s, x) => s + x.dur, 0);

  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#17323b');
  bg.addColorStop(1, '#2f6b4f');

  // ---- living details, in sheet coordinates ----
  const crown = scene.crown;
  const groundY = scene.trunk?.groundY ?? SH - 200;
  const pivot = { x: SW / 2, y: groundY };
  const birds = [0, 1, 2, 3].map((i) => ({ off: i * 70 + (i % 2) * 25, y: 120 + ((i * 37) % 60), s: 1.1 - i * 0.08, ph: i * 0.9 }));
  const fallers = crown
    ? Array.from({ length: 8 }).map((_, i) => ({
        x: crown.cx + Math.cos(i * 2.3) * crown.rx * 0.8,
        y: crown.cy + crown.ry * (0.1 + (i % 3) * 0.18),
        dur: 7 + (i % 4) * 1.8,
        delay: i * 1.3,
        color: ['#7cb85d', '#a6cf7a', '#e0b14a', '#91c46c'][i % 4],
      }))
    : [];
  const motes = Array.from({ length: 16 }).map((_, i) => ({
    x: (i * 263) % W,
    y: (i * 587) % H,
    r: 10 + (i % 5) * 7,
    vx: 8 + (i % 3) * 6,
    vy: 12 + (i % 4) * 5,
    d: 0.15 + (i % 3) * 0.1,
    f: 0.8 + (i % 5) * 0.3,
  }));
  const leafPath = (x: number, y: number, rot: number, s: number, color: string, a: number) => {
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(s, s);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(5, -7, 15, -7, 22, 0);
    ctx.bezierCurveTo(15, 7, 5, 7, 0, 0);
    ctx.fill();
    ctx.restore();
  };

  const popEase = (x: number) => {
    const c = 1.5;
    const u = Math.max(0, Math.min(1, x)) - 1;
    return x <= 0 ? 0 : 1 + (c + 1) * u * u * u + c * u * u;
  };
  const genPeople = generationRows(scene).map((tops) =>
    scene.people.filter((q) => !q.id.startsWith('ghost:') && tops.includes(q.y)).sort((a, b) => a.x - b.x),
  );
  const drawTree = (cam: Cam, t: number, open?: { grow: number; rows: number[] }) => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (scene.style === 'tree') {
      // continue the sky above and the grass below when the whole tree is in view
      const mid = H / 2 + (groundY - cam.y) * cam.z;
      ctx.fillStyle = '#bfdbe6';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#4f8c3c';
      ctx.fillRect(0, Math.max(0, mid + 80 * cam.z), W, H);
    } else {
      ctx.fillStyle = '#fafaf5';
      ctx.fillRect(0, 0, W, H);
    }
    const setCam = (depth: number) => {
      // depth < 1 moves slower (far away), > 1 faster (close): the camera feels like it moves through space
      const cx = SW / 2 + (cam.x - SW / 2) * depth;
      const cy = SH / 2 + (cam.y - SH / 2) * depth;
      const z = cam.z * (1 + Math.max(0, depth - 1) * 0.35);
      ctx.setTransform(z, 0, 0, z, W / 2 - cx * z, H / 2 - cy * z);
    };
    setCam(1);
    if (!animated) {
      ctx.drawImage(layers.all, 0, 0, SW, SH);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      return;
    }
    setCam(0.82);
    // the sky is drawn a little larger so its edges never show while it drifts
    ctx.drawImage(layers.back!, -SW * 0.08, -SH * 0.08, SW * 1.16, SH * 1.16);
    // the sun breathes
    const sx = SW - 130;
    const sy = 118;
    const pulse = 0.5 + 0.5 * Math.sin(t * 1.4);
    const g = ctx.createRadialGradient(sx, sy, 30, sx, sy, 150 + pulse * 30);
    g.addColorStop(0, `rgba(255,241,194,${0.55 + pulse * 0.25})`);
    g.addColorStop(1, 'rgba(255,241,194,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, 190, 0, Math.PI * 2);
    ctx.fill();
    // birds cross the sky
    ctx.strokeStyle = '#35545a';
    ctx.lineCap = 'round';
    for (const b of birds) {
      const span = SW + 500;
      const bx = ((t * 70 + b.off) % span) - 250;
      const by = b.y + Math.sin(t * 0.8 + b.ph) * 14;
      const flap = Math.sin(t * 11 + b.ph * 3) * 7 * b.s;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(bx - 13 * b.s, by - flap);
      ctx.quadraticCurveTo(bx - 6 * b.s, by - 6 * b.s, bx, by);
      ctx.quadraticCurveTo(bx + 6 * b.s, by - 6 * b.s, bx + 13 * b.s, by - flap);
      ctx.stroke();
    }
    setCam(1);
    // the tree sways from its roots
    const ang = Math.sin((t / 7) * Math.PI * 2) * 0.0045;
    ctx.save();
    ctx.translate(pivot.x, pivot.y);
    ctx.rotate(ang);
    ctx.translate(-pivot.x, -pivot.y);
    if (layers.tree && layers.gens) {
      // the tree, grown up from the ground as far as `grow`
      const grow = open ? open.grow : 1;
      if (grow >= 1) ctx.drawImage(layers.tree, 0, 0, SW, SH);
      else if (grow > 0) {
        const top = groundY + 160 - (groundY + 160) * grow;
        ctx.save();
        ctx.beginPath();
        ctx.rect(-50, top, SW + 100, SH - top + 50);
        ctx.clip();
        ctx.drawImage(layers.tree, 0, 0, SW, SH);
        ctx.restore();
      }
      // each generation: every person opens out of a growing circle, left to right, with a gold ring
      layers.gens.forEach((img, r) => {
        const pr = open ? open.rows[r] ?? 0 : 1;
        if (pr <= 0) return;
        if (pr >= 1 && !open) {
          ctx.drawImage(img, 0, 0, SW, SH);
          return;
        }
        const people = genPeople[r] || [];
        const n = Math.max(1, people.length);
        ctx.save();
        ctx.beginPath();
        let any = false;
        people.forEach((q, i) => {
          const k = popEase((pr * (1 + n * 0.12) - i * 0.12) / 0.75);
          if (k <= 0) return;
          any = true;
          const cx = q.x + CARD_W / 2;
          const cy = q.y + CARD_H * 0.45;
          const rr = Math.max(0.01, k) * (Math.hypot(CARD_W, CARD_H) * 0.62);
          ctx.moveTo(cx + rr, cy);
          ctx.arc(cx, cy, rr, 0, Math.PI * 2);
        });
        if (any) {
          ctx.clip();
          ctx.drawImage(img, 0, 0, SW, SH);
        }
        ctx.restore();
        // the rings
        people.forEach((q, i) => {
          const k = (pr * (1 + n * 0.12) - i * 0.12) / 0.75;
          if (k <= 0 || k >= 1.6) return;
          const cx = q.x + CARD_W / 2;
          const cy = q.y + CARD_H * 0.32;
          const a = Math.max(0, 1 - k / 1.6);
          ctx.strokeStyle = `rgba(255,206,90,${a})`;
          ctx.lineWidth = 9;
          ctx.beginPath();
          ctx.arc(cx, cy, 40 + k * 70, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = `rgba(255,245,210,${0.5 * a})`;
          for (let j = 0; j < 8; j++) {
            const ang = (j / 8) * Math.PI * 2 + i;
            const d = 50 + k * 110;
            ctx.beginPath();
            ctx.arc(cx + Math.cos(ang) * d, cy + Math.sin(ang) * d, 7 * a + 2, 0, Math.PI * 2);
            ctx.fill();
          }
        });
      });
    } else ctx.drawImage(layers.body!, 0, 0, SW, SH);
    ctx.restore();
    setCam(1.12);
    ctx.drawImage(layers.front!, 0, 0, SW, SH);
    // carry the grass on past the bottom of the picture
    ctx.fillStyle = '#4d8a3a';
    ctx.fillRect(-SW, SH - 2, SW * 3, SH);
    ctx.fillRect(-SW, groundY + 120, SW, SH);
    ctx.fillRect(SW, groundY + 120, SW, SH);
    setCam(1);
    // leaves drift down
    const fall = groundY - (crown ? crown.cy : 0) + 40;
    for (const f of fallers) {
      const p = (((t + f.delay) % f.dur) + f.dur) % f.dur / f.dur;
      const a = p < 0.08 ? p / 0.08 : p > 0.9 ? (1 - p) / 0.1 : 1;
      leafPath(f.x + Math.sin(p * Math.PI * 4) * 30, f.y + p * fall, p * Math.PI * 6, 1.3, f.color, a);
    }
    // soft floating light in the foreground, like sun through leaves
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (const m of motes) {
      const x = (((m.x + t * m.vx - (cam.x - SW / 2) * cam.z * m.d) % (W + 200)) + W + 200) % (W + 200) - 100;
      const y = (((m.y - t * m.vy - (cam.y - SH / 2) * cam.z * m.d) % (H + 200)) + H + 200) % (H + 200) - 100;
      const tw = 0.5 + 0.5 * Math.sin(t * m.f + m.x);
      const g2 = ctx.createRadialGradient(x, y, 0, x, y, m.r);
      g2.addColorStop(0, `rgba(255,246,214,${0.5 * tw})`);
      g2.addColorStop(1, 'rgba(255,246,214,0)');
      ctx.fillStyle = g2;
      ctx.beginPath();
      ctx.arc(x, y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  };

  // which people-only picture holds each person (for the zoomed-in faces)
  const genOf = new Map<string, number>();
  genPeople.forEach((row, r) => row.forEach((q) => genOf.set(q.id, r)));
  const focusOn = (cam: Cam, ids: string[], f: number, t = 0) => {
    if (f <= 0.001) return;
    const toX = (x: number) => W / 2 + (x - cam.x) * cam.z;
    const toY = (y: number) => H / 2 + (y - cam.y) * cam.z;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // the rest of the tree goes soft and dark
    ctx.fillStyle = `rgba(10,24,16,${0.66 * f})`;
    ctx.fillRect(0, 0, W, H);
    const people = ids.map((id) => pos.get(id)!).filter(Boolean);
    if (!people.length) return;
    const gx = people.reduce((a, q) => a + q.x + CARD_W / 2, 0) / people.length;
    const gy = people.reduce((a, q) => a + q.y + CARD_H / 2, 0) / people.length;
    // the faces grow as much as the screen allows (up to 1.6x), so a family is clearly the star
    const minX = Math.min(...people.map((q) => q.x));
    const maxX = Math.max(...people.map((q) => q.x)) + CARD_W;
    const minY = Math.min(...people.map((q) => q.y));
    const maxY = Math.max(...people.map((q) => q.y)) + CARD_H;
    const room = Math.min((W * 0.9) / ((maxX - minX + 70) * cam.z), (H * 0.62) / ((maxY - minY + 100) * cam.z));
    const grow = 1 + (Math.max(1.15, Math.min(1.6, room)) - 1) * f;
    const padX = 34;
    const padTop = 26;
    const padBottom = 70;
    for (const id of ids) {
      const q = pos.get(id);
      if (!q) continue;
      const r = genOf.get(id);
      const img = r !== undefined && layers.gens?.[r] ? layers.gens[r] : layers.all;
      const k = img.width / SW;
      const cx = q.x + CARD_W / 2;
      const cy = q.y + CARD_H / 2;
      // spread the family out from its middle as it grows, so nobody overlaps
      const dx = toX(gx + (cx - gx) * grow);
      const dy = toY(gy + (cy - gy) * grow);
      const sz = cam.z * grow;
      // a warm glow behind each face
      const glow = ctx.createRadialGradient(dx, dy - CARD_H * 0.12 * sz, 10, dx, dy - CARD_H * 0.12 * sz, CARD_W * 0.9 * sz);
      glow.addColorStop(0, `rgba(255,236,170,${0.55 * f})`);
      glow.addColorStop(1, 'rgba(255,236,170,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(dx - CARD_W * sz, dy - CARD_H * sz, CARD_W * 2 * sz, CARD_H * 2 * sz);
      const sx = (q.x - padX) * k;
      const sy = (q.y - padTop) * k;
      const sw = (CARD_W + padX * 2) * k;
      const sh = (CARD_H + padTop + padBottom) * k;
      const w = (CARD_W + padX * 2) * sz;
      const h = (CARD_H + padTop + padBottom) * sz;
      // the medal (photo circle) sits at the top of the card
      const mx = dx;
      const my = dy + (46 - CARD_H / 2) * sz;
      const ring = 58 * sz;
      // a coloured disc that breathes behind the photo
      const breathe = 0.5 + 0.5 * Math.sin(t * 3.2 + mx * 0.01);
      const disc = ctx.createRadialGradient(mx, my, ring * 0.6, mx, my, ring * (1.45 + 0.15 * breathe));
      disc.addColorStop(0, `rgba(255,200,90,${0.75 * f})`);
      disc.addColorStop(0.5, `rgba(255,170,90,${0.35 * f})`);
      disc.addColorStop(1, 'rgba(255,160,90,0)');
      ctx.fillStyle = disc;
      ctx.beginPath();
      ctx.arc(mx, my, ring * 1.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = Math.min(1, f * 1.6);
      ctx.drawImage(img, sx, sy, sw, sh, dx - (CARD_W / 2 + padX) * sz, dy - (CARD_H / 2 + padTop) * sz, w, h);
      ctx.globalAlpha = 1;
      // a glowing ring that draws itself round the photo and keeps turning, with sparks riding on it
      const spin = t * 1.6 + mx * 0.003;
      const len = Math.PI * 2 * Math.min(1, f * 1.15);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.shadowColor = 'rgba(255,214,120,0.95)';
      ctx.shadowBlur = 18 * sz;
      let stroke: CanvasGradient | string = `rgba(255,214,110,${f})`;
      if (typeof ctx.createConicGradient === 'function') {
        const cg = ctx.createConicGradient(spin, mx, my);
        cg.addColorStop(0, 'rgba(255,255,255,1)');
        cg.addColorStop(0.25, 'rgba(255,214,110,1)');
        cg.addColorStop(0.6, 'rgba(240,120,150,0.9)');
        cg.addColorStop(1, 'rgba(255,255,255,1)');
        stroke = cg;
      }
      ctx.strokeStyle = stroke;
      ctx.globalAlpha = f;
      ctx.lineWidth = 6 * sz;
      ctx.beginPath();
      ctx.arc(mx, my, ring, spin, spin + len);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 2 * sz;
      ctx.strokeStyle = `rgba(255,246,214,${0.7 * f})`;
      ctx.beginPath();
      ctx.arc(mx, my, ring + 12 * sz, -spin * 0.7, -spin * 0.7 + Math.PI * 1.2);
      ctx.stroke();
      ctx.fillStyle = '#fffbe8';
      for (let k = 0; k < 3; k++) {
        const a = spin * 1.3 + (k * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.arc(mx + Math.cos(a) * ring, my + Math.sin(a) * ring, (4.5 + 1.5 * Math.sin(t * 6 + k)) * sz, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  };

  const caption = (s: string, a: number, badge?: string) => {
    ctx.globalAlpha = a;
    ctx.font = `800 60px ${fontFamily}`;
    const lines = wrapText(ctx, s, W - 220);
    const lh = 74;
    const w = Math.min(W - 80, Math.max(...lines.map((l) => ctx.measureText(l).width)) + 100);
    const h = lines.length * lh + 50;
    const x = (W - w) / 2;
    const y = H - 240 - h;
    ctx.fillStyle = 'rgba(23,50,59,0.9)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 44);
    ctx.fill();
    ctx.fillStyle = '#e0a526';
    ctx.fillRect(W / 2 - 40, y + h - 14, 80, 6);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    lines.forEach((l, i) => ctx.fillText(l, W / 2, y + 25 + lh / 2 + i * lh));
    if (badge) {
      ctx.font = `700 38px ${fontFamily}`;
      const bw = ctx.measureText(badge).width + 50;
      ctx.fillStyle = 'rgba(255,253,244,0.94)';
      ctx.beginPath();
      ctx.roundRect((W - bw) / 2, 120, bw, 66, 33);
      ctx.fill();
      ctx.fillStyle = '#17323b';
      ctx.fillText(badge, W / 2, 154);
    }
    ctx.globalAlpha = 1;
  };

  // the title and end card: the banyan with VAMSHAVALI, then the family's name.
  // In the title the banyan glides up from where the logo opening left it.
  const card = (a: number, big: string, small: string, t: number, still = false, move = false) => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = a;
    const g = ctx.createRadialGradient(W / 2, H * 0.42, 0, W / 2, H * 0.45, H * 0.75);
    g.addColorStop(0, '#fffaf0');
    g.addColorStop(0.55, '#f6ecd6');
    g.addColorStop(1, '#e8d6ae');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const k = move ? ease(Math.min(1, t / 0.9)) : 1;
    const lerp = (x: number, y: number) => x + (y - x) * k;
    const sway = still ? 0 : Math.sin(t * 1.6) * 0.012;
    drawMark(ctx, W / 2, lerp(H / 2 - 260, 560), lerp(940, 720), 1, sway);
    drawWordmark(ctx, W / 2, lerp(H / 2 + 310, 1000), lerp(112, 70), 1);
    const ta = still ? 1 : Math.min(1, Math.max(0, (t - (move ? 0.75 : 0)) / 0.6));
    if (ta > 0) {
      ctx.globalAlpha = a * ta;
      const rise = (1 - ta) * 40;
      ctx.fillStyle = '#173d2c';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.font = `800 86px ${fontFamily}`;
      const lines = wrapText(ctx, big, W - 160);
      const y0 = 1250 + rise;
      lines.forEach((l, i) => ctx.fillText(l, W / 2, y0 + i * 104));
      const yl = y0 + (lines.length - 1) * 104 + 56;
      ctx.fillStyle = '#e0b057';
      ctx.fillRect(W / 2 - 150, yl, 300, 5);
      ctx.beginPath();
      ctx.arc(W / 2, yl + 2.5, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = `500 48px ${fontFamily}`;
      ctx.fillStyle = '#6b5a3a';
      ctx.fillText(small, W / 2, yl + 90);
    }
    ctx.globalAlpha = 1;
  };

  // Vamshavali branding that stays on screen during the tree: a badge at the top, a ribbon on the side
  const brand = (() => {
    const c = document.createElement('canvas');
    const m = document.createElement('canvas').getContext('2d')!;
    m.font = '700 32px Cinzel, Georgia, serif';
    const wordW = [...'VAMSHAVALI'].reduce((a, ch) => a + m.measureText(ch).width, 0) + 32 * 0.18 * 9;
    c.width = Math.ceil(126 + wordW + 30);
    c.height = 116;
    const b = c.getContext('2d')!;
    b.fillStyle = 'rgba(255,250,238,0.92)';
    b.beginPath();
    b.roundRect(3, 3, c.width - 6, 110, 28);
    b.fill();
    b.strokeStyle = 'rgba(224,176,87,0.7)';
    b.lineWidth = 2.5;
    b.stroke();
    drawMark(b, 68, 60, 112, 1, 0, false);
    drawWordmark(b, 126 + wordW / 2, 62, 32, 1);
    const side = document.createElement('canvas');
    side.width = 70;
    side.height = 420;
    const sc = side.getContext('2d')!;
    sc.fillStyle = 'rgba(255,250,238,0.88)';
    sc.beginPath();
    sc.roundRect(0, 0, 90, 420, 22);
    sc.fill();
    sc.fillStyle = '#e0b057';
    sc.fillRect(0, 0, 5, 420);
    sc.save();
    sc.translate(40, 210);
    sc.rotate(Math.PI / 2);
    sc.fillStyle = '#1f4d33';
    sc.font = '700 30px Cinzel, Georgia, serif';
    sc.textAlign = 'center';
    sc.textBaseline = 'middle';
    sc.letterSpacing = '8px';
    sc.fillText('VAMSHAVALI', 0, 0);
    sc.restore();
    return { top: c, side };
  })();
  const branding = (a: number) => {
    if (a <= 0) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = a;
    ctx.drawImage(brand.top, 36, 44);
    ctx.drawImage(brand.side, W - 70, H * 0.5 - 210);
    ctx.globalAlpha = 1;
  };

  // the Vamshavali logo opening: ring, tree, family, then the name with a light sweep
  const intro = (sec: number) => {
    const g = ctx.createRadialGradient(W / 2, H * 0.42, 0, W / 2, H * 0.45, H * 0.75);
    g.addColorStop(0, '#fffaf0');
    g.addColorStop(0.55, '#f6ecd6');
    g.addColorStop(1, '#e8d6ae');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const zoom = 1;
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-W / 2, -H / 2);
    const sway = Math.sin(sec * 1.6) * 0.012 * Math.min(1, Math.max(0, sec - 1.8));
    drawMark(ctx, W / 2, H / 2 - 260, 940, Math.min(1, sec / 2.4), sway);
    drawWordmark(ctx, W / 2, H / 2 + 310, 112, Math.min(1, (sec - 2.0) / 1.1), (sec - 3.0) / 0.8);
    ctx.restore();
  };

  const frameAt = (tsec: number) => {
    let acc = 0;
    for (const s of segs) {
      if (tsec < acc + s.dur || s === segs[segs.length - 1]) {
        const p = Math.min(1, Math.max(0, (tsec - acc) / s.dur));
        if (s.kind === 'intro') {
          intro(tsec - acc);
          return;
        }
        if (s.kind === 'title') {
          card(1, text.title, text.subtitle, tsec - acc, false, true);
          return;
        }
        const e = ease(p);
        const cam: Cam = { x: s.from!.x + (s.to!.x - s.from!.x) * e, y: s.from!.y + (s.to!.y - s.from!.y) * e, z: s.from!.z + (s.to!.z - s.from!.z) * e };
        if (s.kind === 'grow' || s.kind === 'gen') {
          const done = s.kind === 'gen' ? s.row! : -1;
          drawTree(cam, tsec, { grow: s.kind === 'grow' ? ease(p) : 1, rows: rows.map((_, r) => (r < done ? 1 : r === done ? p : 0)) });
          if (s.kind === 'grow' && p < 0.35) {
            // the title card melts away into the sky
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.globalAlpha = 1 - p / 0.35;
            card(1, text.title, text.subtitle, 3.2, true);
            ctx.globalAlpha = 1;
          }
          branding(Math.min(1, p * 2 + (s.kind === 'gen' ? 1 : 0)));
          return;
        }
        drawTree(cam, tsec);
        if (s.ids && s.focus) focusOn(cam, s.ids, s.focus[0] + (s.focus[1] - s.focus[0]) * ease(p), tsec);
        if (s.caption) caption(s.caption, s.kind === 'move' ? Math.min(1, Math.max(0, (p - 0.3) * 2)) : 1, s.badge);
        if (s.kind !== 'end') branding(1);
        if (s.kind === 'end') {
          const a = Math.min(1, Math.max(0, (p - 0.35) * 2.5));
          card(a, text.title, text.madeWith, (tsec - acc) * 0.6);
        }
        return;
      }
      acc += s.dur;
    }
  };

  // Best path: encode frame by frame into a normal MP4 (with its length written at the start),
  // so every phone, WhatsApp and gallery app shows and plays the full video.
  const offline = typeof VideoEncoder !== 'undefined' && (await canEncodeVideo('avc', { width: W, height: H, frameRate: FPS, quality: QUALITY_HIGH }).catch(() => false));
  if (offline) {
    let audio: AudioBuffer | null = null;
    if (music.kind !== 'none') {
      const rate = 48000;
      const octx = new OfflineAudioContext(2, Math.ceil(rate * total), rate);
      if (music.kind === 'song') {
        let buf: AudioBuffer;
        try {
          buf = await octx.decodeAudioData(music.data.slice(0));
        } catch {
          throw new Error('song');
        }
        const src = octx.createBufferSource();
        src.buffer = buf;
        src.loop = buf.duration < total;
        const g = octx.createGain();
        g.gain.setValueAtTime(0.0001, 0);
        g.gain.exponentialRampToValueAtTime(0.9, 1.2);
        g.gain.setValueAtTime(0.9, Math.max(1.3, total - 2.2));
        g.gain.exponentialRampToValueAtTime(0.0001, total);
        src.connect(g).connect(octx.destination);
        src.start(0);
      } else playVamshavaliMusic(octx, octx.destination, total, INTRO, music.style);
      audio = await octx.startRendering();
    }
    const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
    const video = new CanvasSource(canvas, { codec: 'avc', quality: QUALITY_MEDIUM, keyFrameInterval: 2 });
    output.addVideoTrack(video, { frameRate: FPS });
    let audioSrc: AudioBufferSource | null = null;
    if (audio) {
      const codec = (await canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: 48000 }).catch(() => false)) ? 'aac' : 'opus';
      audioSrc = new AudioBufferSource({ codec, quality: QUALITY_MEDIUM });
      output.addAudioTrack(audioSrc);
    }
    await output.start();
    const audioDone = audio && audioSrc ? audioSrc.add(audio) : Promise.resolve();
    const frames = Math.ceil(total * FPS);
    for (let i = 0; i < frames; i++) {
      frameAt(i / FPS);
      await video.add(i / FPS, 1 / FPS);
      if (i % 10 === 0) {
        onProgress(Math.min(99, Math.round((i / frames) * 100)));
        await new Promise((r) => setTimeout(r, 0)); // let the progress bar redraw
      }
    }
    video.close();
    await audioDone;
    audioSrc?.close();
    await output.finalize();
    onProgress(100);
    return { blob: new Blob([output.target.buffer!], { type: 'video/mp4' }), ext: 'mp4' };
  }

  // Older browsers: record the canvas live while it plays
  const mime = pickMime();
  if (!mime) throw new Error('This browser cannot record video');
  const stream = canvas.captureStream(FPS);
  let audioCtx: AudioContext | null = null;
  if (music.kind !== 'none') {
    try {
      audioCtx = new AudioContext();
      const dest = audioCtx.createMediaStreamDestination();
      if (music.kind === 'song') {
        // the person's own song: fades in, loops if short, fades out at the end
        const buf = await audioCtx.decodeAudioData(music.data.slice(0));
        const src = audioCtx.createBufferSource();
        src.buffer = buf;
        src.loop = buf.duration < total;
        const g = audioCtx.createGain();
        const t0 = audioCtx.currentTime;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.9, t0 + 1.2);
        g.gain.setValueAtTime(0.9, t0 + Math.max(1.3, total - 2.2));
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + total);
        src.connect(g).connect(dest);
        src.start(t0);
        src.stop(t0 + total + 0.1);
      } else playVamshavaliMusic(audioCtx, dest, total, INTRO, music.style);
      dest.stream.getAudioTracks().forEach((tr) => stream.addTrack(tr));
    } catch (e) {
      audioCtx?.close();
      audioCtx = null;
      if (music.kind === 'song') throw new Error('song');
    }
  }
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise<void>((res) => (rec.onstop = () => res()));

  frameAt(0);
  rec.start();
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
