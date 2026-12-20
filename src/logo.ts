// The Vamshavali mark: a banyan tree (aalamaram). A wide crown of leaf clusters,
// a strong trunk, branches spreading out, and aerial roots (vizhuthu) coming down
// to the ground — the family that keeps putting down new roots.
// Drawn on a canvas from one shared geometry, so the header, icons, the opening
// animation and the video intro always match. Box is 200 x 150 units.

export const TEAL = ['#21505c', '#10262d'] as const;
export const GOLD = ['#f6dc95', '#e0b057', '#b9832c'] as const;
export const INK = '#173d2c';

type Cluster = { x: number; y: number; r: number; d: number; tone: number };
type Root = { x: number; y0: number; y1: number; w: number; d: number; pillar: boolean };

// a tiny repeatable random so the tree is the same every time
function rnd(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const CX = 100;
const GROUND = 134;

function build() {
  const r = rnd(11);
  const clusters: Cluster[] = [];
  const add = (x: number, y: number, rad: number) => {
    const d = Math.hypot((x - CX) / 92, (y - 66) / 46);
    clusters.push({ x, y, r: rad, d, tone: 0 });
  };
  // outline of a wide umbrella crown: a soft dome on top, a flatter underside
  const inside = (x: number, y: number) => {
    const dx = (x - CX) / 86;
    if (Math.abs(dx) > 1) return false;
    const top = 70 - 46 * Math.sqrt(1 - dx * dx);
    const bottom = 74 + 6 * Math.sqrt(1 - dx * dx);
    return y > top && y < bottom;
  };
  for (let i = 0; i <= 26; i++) {
    const t = Math.PI + (Math.PI * i) / 26;
    add(CX + Math.cos(t) * 84 + (r() - 0.5) * 3, 70 + Math.sin(t) * 45 + (r() - 0.5) * 3, 10 + r() * 4);
  }
  for (let i = 0; i <= 18; i++) add(16 + (168 * i) / 18 + (r() - 0.5) * 3, 76 + (r() - 0.5) * 3, 7 + r() * 3);
  let n = 0;
  while (n < 70) {
    const x = 14 + r() * 172;
    const y = 22 + r() * 58;
    if (!inside(x, y)) continue;
    add(x, y, 10 + r() * 5);
    n++;
  }
  const roots: Root[] = [];
  const xs = [24, 30, 36, 43, 50, 57, 64, 71, 129, 136, 143, 150, 157, 164, 170, 176];
  xs.forEach((x, i) => {
    const pillar = x === 43 || x === 157 || x === 64 || x === 136;
    roots.push({ x: x + (r() - 0.5) * 2, y0: 76 + r() * 4, y1: pillar ? GROUND : 100 + r() * 28, w: pillar ? (x === 43 || x === 157 ? 3.4 : 2.4) : 0.7 + r() * 0.6, d: Math.abs(x - CX) / 76 + i * 0.001, pillar });
  });
  return { clusters, roots };
}
const TREE = build();

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const easeOut = (x: number) => 1 - Math.pow(1 - clamp(x), 3);
const back = (x: number) => {
  const c = 1.6;
  const t = clamp(x) - 1;
  return 1 + (c + 1) * t * t * t + c * t * t;
};


function trunk(ctx: CanvasRenderingContext2D, grow: number, spread: number) {
  const bark = ctx.createLinearGradient(CX - 16, 0, CX + 16, 0);
  bark.addColorStop(0, '#4a2c15');
  bark.addColorStop(0.45, '#8a5a2e');
  bark.addColorStop(1, '#4a2c15');
  // trunk grows up from the ground
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, GROUND - 70 * grow, 200, 70 * grow + 4);
  ctx.clip();
  ctx.fillStyle = bark;
  ctx.beginPath();
  ctx.moveTo(CX - 24, GROUND + 1);
  ctx.bezierCurveTo(CX - 13, GROUND - 5, CX - 10, GROUND - 22, CX - 9.5, GROUND - 40);
  ctx.bezierCurveTo(CX - 9.5, GROUND - 52, CX - 9, GROUND - 60, CX - 7, GROUND - 66);
  ctx.lineTo(CX + 7, GROUND - 66);
  ctx.bezierCurveTo(CX + 9, GROUND - 60, CX + 9.5, GROUND - 52, CX + 9.5, GROUND - 40);
  ctx.bezierCurveTo(CX + 10, GROUND - 22, CX + 13, GROUND - 5, CX + 24, GROUND + 1);
  ctx.closePath();
  ctx.fill();
  // bark grooves
  ctx.strokeStyle = 'rgba(40,22,10,0.45)';
  ctx.lineWidth = 0.8;
  ctx.lineCap = 'round';
  for (const dx of [-3.5, 0.5, 4]) {
    ctx.beginPath();
    ctx.moveTo(CX + dx, GROUND - 4);
    ctx.bezierCurveTo(CX + dx * 0.7, GROUND - 25, CX + dx * 1.2, GROUND - 45, CX + dx * 0.6, GROUND - 62);
    ctx.stroke();
  }
  ctx.restore();
  // main branches reach out
  if (spread > 0) {
    ctx.save();
    ctx.strokeStyle = bark;
    ctx.lineCap = 'round';
    const arms: [number, number, number, number, number, number, number][] = [
      // start x, start y, ctrl x, ctrl y, end x, end y, width
      [CX - 3, GROUND - 60, CX - 25, GROUND - 66, CX - 58, GROUND - 60, 6],
      [CX + 3, GROUND - 60, CX + 25, GROUND - 66, CX + 58, GROUND - 60, 6],
      [CX - 2, GROUND - 64, CX - 14, GROUND - 78, CX - 30, GROUND - 88, 5],
      [CX + 2, GROUND - 64, CX + 14, GROUND - 78, CX + 30, GROUND - 88, 5],
      [CX, GROUND - 64, CX + 1, GROUND - 80, CX - 1, GROUND - 96, 4.5],
    ];
    for (const [sx, sy, qx, qy, ex, ey, w] of arms) {
      const t = spread;
      // point along the curve at t, drawn as a partial quadratic
      const ax = sx + (qx - sx) * t;
      const ay = sy + (qy - sy) * t;
      const bx = qx + (ex - qx) * t;
      const by = qy + (ey - qy) * t;
      const px = ax + (bx - ax) * t;
      const py = ay + (by - ay) * t;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(ax, ay, px, py);
      ctx.stroke();
    }
    ctx.restore();
  }
}

/** the crown as three stacked leaf masses (dark, mid, light) so it reads as one tree with depth */
function crown(ctx: CanvasRenderingContext2D, sizes: number[]) {
  const tiers: [number, number, string, string, number][] = [
    // shrink, lift, top colour, bottom colour, which part (0 all, 1 upper two-thirds, 2 top)
    [1, 0, '#2a6e43', '#163f28', 0],
    [0.8, 3.2, '#4c9b57', '#2f7444', 1],
    [0.5, 5, '#7fbf66', '#5aa65a', 2],
  ];
  for (const [shrink, lift, top, bottom, part] of tiers) {
    const g = ctx.createLinearGradient(0, 20, 0, 84);
    g.addColorStop(0, top);
    g.addColorStop(1, bottom);
    ctx.fillStyle = g;
    ctx.beginPath();
    TREE.clusters.forEach((c, i) => {
      const s = sizes[i];
      if (s <= 0) return;
      if (part === 1 && c.y > 70) return;
      if (part === 2 && (c.y > 50 || c.r < 11.5)) return;
      const rr = c.r * s * shrink;
      ctx.moveTo(c.x + rr, c.y - lift);
      ctx.arc(c.x, c.y - lift, rr, 0, Math.PI * 2);
    });
    ctx.fill();
  }
}

/**
 * Draws the banyan centred at (cx, cy), `size` wide (it is 3/4 as tall).
 * `p` 0 → 1 is the opening: the ground and the glow come first, the trunk grows,
 * the branches reach out, the crown fills from the middle outwards, then the
 * aerial roots come down. `sway` (radians) tilts the crown a little for a living tree.
 * `halo` draws the soft gold glow behind the crown.
 */
export function drawMark(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, p = 1, sway = 0, halo = true) {
  const k = size / 200;
  ctx.save();
  ctx.translate(cx - 100 * k, cy - 75 * k);
  ctx.scale(k, k);
  // glow
  if (halo) {
    const ha = easeOut(p / 0.3);
    const hg = ctx.createRadialGradient(CX, 66, 6, CX, 66, 100);
    hg.addColorStop(0, `rgba(255,214,120,${0.55 * ha})`);
    hg.addColorStop(0.55, `rgba(255,214,120,${0.18 * ha})`);
    hg.addColorStop(1, 'rgba(255,214,120,0)');
    ctx.fillStyle = hg;
    ctx.fillRect(-20, -30, 240, 190);
  }
  // ground
  const gr = easeOut(p / 0.25);
  if (gr > 0) {
    ctx.fillStyle = 'rgba(23,61,44,0.28)';
    ctx.beginPath();
    ctx.ellipse(CX, GROUND + 1.5, 88 * gr, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3d7a3f';
    ctx.beginPath();
    ctx.ellipse(CX, GROUND + 0.5, 70 * gr, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const grow = easeOut((p - 0.1) / 0.25);
  const spread = easeOut((p - 0.28) / 0.22);
  // aerial roots hang behind the crown, drawn first so the leaves cover their tops
  ctx.save();
  ctx.translate(CX, GROUND - 60);
  ctx.rotate(sway);
  ctx.translate(-CX, -(GROUND - 60));
  const rootsP = (p - 0.66) / 0.3;
  for (const rt of TREE.roots) {
    const t = easeOut(rootsP - rt.d * 0.25);
    if (t <= 0) continue;
    const y1 = rt.y0 + (rt.y1 - rt.y0) * t;
    ctx.strokeStyle = rt.pillar ? '#6e4424' : '#7d5530';
    ctx.lineWidth = rt.w;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(rt.x, rt.y0);
    ctx.bezierCurveTo(rt.x + 0.8, rt.y0 + (y1 - rt.y0) * 0.4, rt.x - 0.8, rt.y0 + (y1 - rt.y0) * 0.7, rt.x, y1);
    ctx.stroke();
    if (rt.pillar && t > 0.95) {
      ctx.fillStyle = '#6e4424';
      ctx.beginPath();
      ctx.moveTo(rt.x - 4.5, GROUND + 0.5);
      ctx.quadraticCurveTo(rt.x - 1.4, GROUND - 3, rt.x - 1.4, GROUND - 7);
      ctx.lineTo(rt.x + 1.4, GROUND - 7);
      ctx.quadraticCurveTo(rt.x + 1.4, GROUND - 3, rt.x + 4.5, GROUND + 0.5);
      ctx.fill();
    }
  }
  ctx.restore();
  trunk(ctx, grow, spread);
  // crown fills from the middle outwards
  ctx.save();
  ctx.translate(CX, GROUND - 60);
  ctx.rotate(sway);
  ctx.translate(-CX, -(GROUND - 60));
  const crownP = (p - 0.38) / 0.4;
  crown(ctx, TREE.clusters.map((c) => back(crownP * 1.3 - c.d * 0.45)));
  ctx.restore();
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
 * `p` 0 → 1 lifts the letters in one by one; `shine` 0 → 1 runs a light sweep across.
 * `dark` picks colours for a dark background.
 */
export function drawWordmark(ctx: CanvasRenderingContext2D, cx: number, y: number, fontPx: number, p = 1, shine = -1, dark = false) {
  const word = 'VAMSHAVALI';
  ctx.save();
  const base = ctx.globalAlpha;
  const font = `700 ${fontPx}px Cinzel, Georgia, serif`;
  ctx.font = font;
  const track = fontPx * 0.18;
  const widths = [...word].map((c) => ctx.measureText(c).width);
  const total = widths.reduce((a, b) => a + b, 0) + track * (word.length - 1);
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
  const fill = o.createLinearGradient(0, baseY - fontPx * 0.8, 0, baseY);
  if (dark) {
    fill.addColorStop(0, GOLD[0]);
    fill.addColorStop(0.55, GOLD[1]);
    fill.addColorStop(1, GOLD[2]);
  } else {
    fill.addColorStop(0, '#2c6b45');
    fill.addColorStop(1, INK);
  }
  let x = pad;
  [...word].forEach((c, i) => {
    const a = easeOut((p - i * 0.06) / 0.4);
    o.globalAlpha = a;
    o.fillStyle = fill;
    o.fillText(c, x, baseY + (1 - a) * fontPx * 0.35);
    x += widths[i] + track;
  });
  if (shine >= 0 && shine <= 1) {
    o.globalAlpha = 1;
    o.globalCompositeOperation = 'source-atop';
    const sx = pad - fontPx + (total + fontPx * 2) * shine;
    const g = o.createLinearGradient(sx - fontPx * 0.8, 0, sx + fontPx * 0.8, 0);
    g.addColorStop(0, 'rgba(255,230,160,0)');
    g.addColorStop(0.5, dark ? 'rgba(255,250,230,0.85)' : 'rgba(224,176,87,0.95)');
    g.addColorStop(1, 'rgba(255,230,160,0)');
    o.fillStyle = g;
    o.fillRect(0, 0, bw, bh);
  }
  ctx.globalAlpha = base;
  ctx.drawImage(off, cx - total / 2 - pad, y - baseY);
  const ta = easeOut((p - 0.65) / 0.35);
  if (ta > 0) {
    ctx.globalAlpha = base * ta;
    const tp = fontPx * 0.26;
    ctx.font = `500 ${tp}px Cinzel, Georgia, serif`;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    const tag = 'FAMILY  TREE';
    const tt = tp * 0.5;
    const tw = [...tag].reduce((s, c) => s + ctx.measureText(c).width, 0) + tt * (tag.length - 1);
    const ty = y + fontPx * 0.75;
    let tx = cx - tw / 2;
    ctx.fillStyle = dark ? '#f6efe0' : '#5b6b60';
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
