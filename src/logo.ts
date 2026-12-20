// The Vamshavali mark: a gold tree in a gold ring on deep teal. The tree's three
// branch tips are the family (two gold, one cream). Shared by the app header,
// the opening animation, the icons and the video intro so they always match.
export const GOLD = ['#f6dc95', '#e0b057', '#b9832c'] as const;
export const TEAL = ['#21505c', '#10262d'] as const;
export const CREAM = '#f6efe0';

/** trunk first, then the two side branches, the centre branch, then the leaves */
export const TREE_PATHS = [
  'M46.6 79 C47.6 71 48.2 66 48.3 59 L51.7 59 C51.8 66 52.4 71 53.4 79 Z',
  'M48.6 61.5 C45 53.5 38.5 48 31.5 39.5 L34 37.6 C40.4 45.4 46.4 50.2 50.6 57 Z',
  'M51.4 61.5 C55 53.5 61.5 48 68.5 39.5 L66 37.6 C59.6 45.4 53.6 50.2 49.4 57 Z',
  'M49 59.5 C49.3 51 49.3 43 49.1 35 L50.9 35 C50.7 43 50.7 51 51 59.5 Z',
];
export const LEAF_PATHS = [
  'M40.5 48.5 C37 47 34 47.5 31 49.5 C34.5 50.8 37.8 50.5 40.5 48.5Z',
  'M59.5 48.5 C63 47 66 47.5 69 49.5 C65.5 50.8 62.2 50.5 59.5 48.5Z',
  'M49.6 46 C46.5 43.5 43.5 43 40.6 44 C43.2 46.4 46.4 47 49.6 46Z',
  'M50.4 46 C53.5 43.5 56.5 43 59.4 44 C56.8 46.4 53.6 47 50.4 46Z',
  'M44.2 56 C41.5 54 38.6 53.8 36 55 C38.6 56.8 41.5 57 44.2 56Z',
  'M55.8 56 C58.5 54 61.4 53.8 64 55 C61.4 56.8 58.5 57 55.8 56Z',
];
export const ROOT_PATHS = [
  'M48 78 C44 81.5 39.5 83 34 83.6',
  'M52 78 C56 81.5 60.5 83 66 83.6',
  'M50 79 C49.6 82 49.8 84.5 50 87',
  'M47.6 79.4 C45.4 83 43 85 40.5 86.6',
  'M52.4 79.4 C54.6 83 57 85 59.5 86.6',
];
/** the family: left, right, top */
export const DOTS: [number, number, number, boolean][] = [
  [31.5, 34.5, 5.6, false],
  [68.5, 34.5, 5.6, false],
  [50, 28.5, 6.4, true],
];

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const easeOut = (x: number) => 1 - Math.pow(1 - clamp(x), 3);
const back = (x: number) => {
  const c = 1.9;
  const t = clamp(x) - 1;
  return 1 + (c + 1) * t * t * t + c * t * t;
};

/**
 * Draws the mark at (cx, cy) with diameter `size` on a canvas.
 * `p` runs 0 → 1: the ring draws itself, the tree grows up from the roots,
 * the leaves open and the family pops in. p = 1 is the finished logo.
 */
export function drawMark(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, p = 1) {
  const k = size / 100;
  ctx.save();
  const base = ctx.globalAlpha;
  ctx.translate(cx - 50 * k, cy - 50 * k);
  ctx.scale(k, k);
  const gold = ctx.createLinearGradient(0, 0, 0, 100);
  gold.addColorStop(0, GOLD[0]);
  gold.addColorStop(0.55, GOLD[1]);
  gold.addColorStop(1, GOLD[2]);
  // disc
  const a0 = easeOut(p / 0.25);
  ctx.globalAlpha = base * a0;
  const bg = ctx.createRadialGradient(50, 38, 0, 50, 50, 70);
  bg.addColorStop(0, TEAL[0]);
  bg.addColorStop(1, TEAL[1]);
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(50, 50, 49 * (0.85 + 0.15 * a0), 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = base;
  // ring draws round from the top
  const ring = easeOut((p - 0.05) / 0.4);
  ctx.strokeStyle = gold;
  ctx.lineCap = 'round';
  if (ring > 0) {
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(50, 50, 45.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ring);
    ctx.stroke();
    ctx.globalAlpha = base * 0.6;
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.arc(50, 50, 42.3, -Math.PI / 2, -Math.PI / 2 - Math.PI * 2 * ring, true);
    ctx.stroke();
    ctx.globalAlpha = base;
  }
  // roots spread, then the tree grows up from them
  const roots = easeOut((p - 0.2) / 0.25);
  if (roots > 0) {
    ctx.lineWidth = 1.7;
    ctx.save();
    ctx.setLineDash([40 * roots, 40]);
    for (const d of ROOT_PATHS) ctx.stroke(new Path2D(d));
    ctx.restore();
  }
  const grow = easeOut((p - 0.3) / 0.35);
  if (grow > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 80 - 60 * grow, 100, 60 * grow + 2);
    ctx.clip();
    ctx.fillStyle = gold;
    for (const d of TREE_PATHS) ctx.fill(new Path2D(d));
    ctx.restore();
  }
  // leaves open one pair at a time
  LEAF_PATHS.forEach((d, i) => {
    const s = easeOut((p - 0.5 - (5 - i) * 0.025) / 0.18);
    if (s <= 0) return;
    ctx.save();
    const ox = i % 2 ? 51 : 49;
    const oy = [48.5, 48.5, 46, 46, 56, 56][i];
    ctx.translate(ox, oy);
    ctx.scale(s, s);
    ctx.translate(-ox, -oy);
    ctx.fillStyle = gold;
    ctx.fill(new Path2D(d));
    ctx.restore();
  });
  // the family pops in: left, right, then the top one
  DOTS.forEach(([x, y, r, cream], i) => {
    const s = back((p - 0.66 - i * 0.07) / 0.2);
    if (s <= 0) return;
    ctx.fillStyle = cream ? CREAM : gold;
    ctx.beginPath();
    ctx.arc(x, y, r * Math.max(0, s), 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

/** loads the Cinzel face so canvas text can use it */
export async function loadWordmarkFont() {
  try {
    await Promise.all([document.fonts.load('700 64px Cinzel'), document.fonts.load('500 24px Cinzel')]);
  } catch {
    /* falls back to a serif */
  }
}

/**
 * Draws "VAMSHAVALI" with the "FAMILY TREE" line under it, centred on (cx, y).
 * `p` 0 → 1 fades the letters up one by one; `shine` 0 → 1 runs a light sweep across.
 */
export function drawWordmark(ctx: CanvasRenderingContext2D, cx: number, y: number, fontPx: number, p = 1, shine = -1) {
  const word = 'VAMSHAVALI';
  ctx.save();
  const base = ctx.globalAlpha;
  const font = `700 ${fontPx}px Cinzel, Georgia, serif`;
  ctx.font = font;
  const track = fontPx * 0.2;
  const widths = [...word].map((c) => ctx.measureText(c).width);
  const total = widths.reduce((a, b) => a + b, 0) + track * (word.length - 1);
  // the letters go on their own small canvas so the light sweep touches only them
  const pad = Math.ceil(fontPx * 0.5);
  const bw = Math.ceil(total + pad * 2);
  const bh = Math.ceil(fontPx * 1.6);
  const off = document.createElement('canvas');
  off.width = bw;
  off.height = bh;
  const o = off.getContext('2d')!;
  o.font = font;
  o.textBaseline = 'alphabetic';
  const baseY = fontPx * 1.15;
  const gold = o.createLinearGradient(0, baseY - fontPx * 0.8, 0, baseY);
  gold.addColorStop(0, GOLD[0]);
  gold.addColorStop(0.55, GOLD[1]);
  gold.addColorStop(1, GOLD[2]);
  let x = pad;
  [...word].forEach((c, i) => {
    const a = easeOut((p - i * 0.06) / 0.4);
    o.globalAlpha = a;
    o.fillStyle = gold;
    o.fillText(c, x, baseY + (1 - a) * fontPx * 0.35);
    x += widths[i] + track;
  });
  if (shine >= 0 && shine <= 1) {
    o.globalAlpha = 1;
    o.globalCompositeOperation = 'source-atop';
    const sx = pad - fontPx + (total + fontPx * 2) * shine;
    const g = o.createLinearGradient(sx - fontPx * 0.8, 0, sx + fontPx * 0.8, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, 'rgba(255,250,230,0.85)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    o.fillStyle = g;
    o.fillRect(0, 0, bw, bh);
  }
  ctx.globalAlpha = base;
  ctx.drawImage(off, cx - total / 2 - pad, y - baseY);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  // tagline with two hairlines
  const ta = easeOut((p - 0.65) / 0.35);
  if (ta > 0) {
    ctx.globalAlpha = base * ta;
    const tp = fontPx * 0.26;
    ctx.font = `500 ${tp}px Cinzel, Georgia, serif`;
    const tag = 'FAMILY  TREE';
    const tt = tp * 0.5;
    const tw = [...tag].reduce((s, c) => s + ctx.measureText(c).width, 0) + tt * (tag.length - 1);
    const ty = y + fontPx * 0.75;
    let tx = cx - tw / 2;
    ctx.fillStyle = CREAM;
    for (const c of tag) {
      ctx.fillText(c, tx, ty);
      tx += ctx.measureText(c).width + tt;
    }
    ctx.fillStyle = GOLD[1];
    const lw = fontPx * 0.75 * ta;
    ctx.fillRect(cx - tw / 2 - fontPx * 0.25 - lw, ty - tp * 0.38, lw, Math.max(1, fontPx * 0.025));
    ctx.fillRect(cx + tw / 2 + fontPx * 0.25, ty - tp * 0.38, lw, Math.max(1, fontPx * 0.025));
  }
  ctx.restore();
}
