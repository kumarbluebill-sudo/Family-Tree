// Turns a layout into what is drawn on the sheet, for the two looks:
// "tree"  - an illustrated tree: ancestors low near the trunk, children up in the leaves
// "chart" - a clean top-down chart
import type { Layout } from './layout';
import { CARD_H, CARD_W, LINK_Y } from './layout';
import { isGhost } from './ghosts';

export type TreeStyle = 'tree' | 'chart';
export type Family = { id: string; parents: string[]; children: string[] };

function familiesOf(layout: Layout): Family[] {
  const fams = layout.units
    .map((u) => ({
      id: u.id,
      y: u.y,
      x: u.x,
      parents: u.members.filter((m) => !isGhost(m)),
      children: layout.links.filter((l) => l.unitId === u.id && !l.ghost && !isGhost(l.childId)).map((l) => l.childId),
    }))
    .filter((f) => f.parents.length && f.children.length)
    .sort((a, b) => a.y - b.y || a.x - b.x);
  if (fams.length) return fams.map(({ id, parents, children }) => ({ id, parents, children }));
  // nobody has children yet: show the couples (or everyone) as one family
  const all = layout.people.map((p) => p.id).filter((id) => !isGhost(id));
  return all.length ? [{ id: 'all', parents: all, children: [] }] : [];
}

export type Branch = { d: string; w: number; ghost?: boolean };
export type Blob = { cx: number; cy: number; r: number; fill: string };
export type Leaf = { x: number; y: number; rot: number; s: number; fill: string };
export type Scene = {
  style: TreeStyle;
  width: number;
  height: number;
  bodyTop: number;
  people: { id: string; x: number; y: number }[];
  /** chart mode */
  lines: { pts: [number, number][]; ghost?: boolean }[];
  couples: { x1: number; x2: number; y: number; ghost?: boolean }[];
  /** tree mode */
  branches: Branch[];
  boughs: Branch[];
  crown?: { cx: number; cy: number; rx: number; ry: number };
  crownBack: Blob[];
  crownLight: Blob[];
  glows: Blob[];
  trunk?: { d: string; roots: string[]; groundY: number };
  canopy: Blob[];
  leaves: Leaf[];
  flowers: { x: number; y: number; r: number }[];
  /** each couple (or single parent) with their children, oldest generation first: one video scene each */
  families: Family[];
  /** rows of people from first to last generation shown in the video */
  rows: { y: number; ids: string[] }[];
};

const TITLE_H = 92;

function rng(seed: string) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 3432918353), (h = (h << 13) | (h >>> 19));
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

const GREENS = ['#4f8f3e', '#5f9f47', '#3f7c36', '#6aaa50', '#558f44'];
const LEAF_GREENS = ['#7cb85d', '#5a9a44', '#91c46c', '#3f7c36', '#a6cf7a'];

function rowsOf(people: { id: string; y: number }[], ascending: boolean) {
  const map = new Map<number, string[]>();
  for (const p of people) map.set(Math.round(p.y), [...(map.get(Math.round(p.y)) || []), p.id]);
  return [...map.entries()].sort((a, b) => (ascending ? a[0] - b[0] : b[0] - a[0])).map(([y, ids]) => ({ y, ids }));
}

export function buildScene(layout: Layout, style: TreeStyle): Scene {
  if (style === 'chart') {
    const width = Math.max(layout.width, 520);
    const people = layout.people.map((p) => ({ id: p.id, x: p.x, y: p.y + TITLE_H }));
    return {
      style,
      width,
      height: layout.height + TITLE_H + 40,
      bodyTop: TITLE_H,
      people,
      lines: layout.lines.map((l) => ({ pts: l.points.map(([x, y]) => [x, y + TITLE_H] as [number, number]), ghost: l.ghost })),
      couples: layout.couples.map((c) => ({ ...c, y: c.y + TITLE_H })),
      branches: [],
      boughs: [],
      crownBack: [],
      crownLight: [],
      glows: [],
      canopy: [],
      leaves: [],
      flowers: [],
      rows: rowsOf(people.filter((p) => !isGhost(p.id)), true),
      families: familiesOf(layout),
    };
  }

  // ---------------- illustrated tree ----------------
  // One full, round crown is drawn around everybody, so a family of 2 looks
  // like a complete tree and a family of 50 simply grows a bigger crown.
  const W0 = layout.width;
  const H = layout.height;
  const PAD_X = 150;
  const PAD_TOP = 120;
  const PAD_BOTTOM = 120;
  const crownW = Math.max(W0 + PAD_X * 2, 620);
  const crownH = Math.max(H + PAD_TOP + PAD_BOTTOM, 480);
  const trunkVisible = Math.round(Math.min(320, Math.max(190, crownH * 0.36)));
  const GROUND_DEPTH = 190;
  const width = Math.round(Math.max(crownW + 160, 860));
  // room for the title ribbon and the people count, above the crown's outer bumps
  let top = Math.round(160 + Math.min(150, Math.max(70, Math.min(crownW, crownH) * 0.17)) * 0.6);
  let height = top + crownH + trunkVisible + GROUND_DEPTH;
  const minH = Math.round(width * 1.08); // keep a pleasant portrait shape for sharing
  if (height < minH) {
    // small trees get a tall, portrait picture; very wide families keep only a little extra sky
    const extra = Math.min(minH - height, 260);
    top += extra;
    height += extra;
  }
  const crown = { cx: width / 2, cy: top + crownH / 2, rx: crownW / 2, ry: crownH / 2 };
  const offX = (width - W0) / 2;
  const cardsTop = top + PAD_TOP + (crownH - PAD_TOP - PAD_BOTTOM - H) / 2;
  const flipTop = (y: number) => cardsTop + H - y - CARD_H; // ancestors go to the bottom

  const people = layout.people.map((p) => ({ id: p.id, x: offX + p.x, y: flipTop(p.y) }));
  const pos = new Map(people.map((p) => [p.id, p]));

  // generation rank of each unit row (0 = oldest)
  const rowYs = [...new Set(layout.units.map((u) => Math.round(u.y)))].sort((a, b) => a - b);
  const rankOf = (y: number) => rowYs.indexOf(Math.round(y));
  const unitById = new Map(layout.units.map((u) => [u.id, u]));
  const widthFor = (rank: number) => Math.max(6, 20 - rank * 4);

  const branches: Branch[] = [];
  for (const l of layout.links) {
    const u = unitById.get(l.unitId)!;
    const sx = offX + l.sx;
    const sy = flipTop(u.y) + LINK_Y;
    const c = pos.get(l.childId)!;
    const tx = c.x + CARD_W / 2;
    const ty = c.y + LINK_Y;
    const k = (sy - ty) * 0.55;
    branches.push({ d: `M${sx},${sy} C${sx},${sy - k} ${tx},${ty + k} ${tx},${ty}`, w: widthFor(rankOf(u.y)), ghost: l.ghost });
  }

  // trunk rises from the ground and forks to every family that has no parents shown
  const forkX = width / 2;
  const forkY = cardsTop + H + 26;
  const groundY = top + crownH + trunkVisible;
  const hasParent = new Set(layout.links.map((l) => l.childId));
  const rootUnits = layout.units.filter((u) => !u.members.some((m) => hasParent.has(m)));
  for (const u of rootUnits) {
    const ux = offX + u.x + u.w / 2;
    const uy = flipTop(u.y) + LINK_Y;
    const k = (forkY - uy) * 0.5;
    const rank = rankOf(u.y);
    branches.push({ d: `M${forkX},${forkY} C${forkX},${forkY - k} ${ux},${uy + k} ${ux},${uy}`, w: rank === 0 ? 26 : 16, ghost: u.members.every(isGhost) });
  }
  // a few bare side boughs reaching into the crown, so a small family still has a branchy tree
  const r0 = rng('crown:' + people.length + ':' + W0);
  const boughs: Branch[] = [];
  const nBoughs = 4 + Math.min(4, Math.floor(crownW / 400));
  for (let i = 0; i < nBoughs; i++) {
    const side = i % 2 ? 1 : -1;
    const ex = forkX + side * crown.rx * (0.38 + r0() * 0.42);
    const ey = crown.cy + crown.ry * (-0.6 + (Math.floor(i / 2) / Math.max(1, nBoughs / 2 - 1)) * 0.85) + (r0() - 0.5) * 30;
    const sx = forkX + side * 6;
    const sy = forkY - 10 - r0() * 30;
    boughs.push({ d: `M${sx},${sy} C${sx + side * 20},${sy - 90} ${ex - side * 80},${ey + 50} ${ex},${ey}`, w: 6 + r0() * 6 });
  }

  const tw = Math.round(Math.min(120, Math.max(54, crownW * 0.075)));
  const trunk = {
    groundY,
    d: [
      `M${forkX - tw * 1.7},${groundY + 14}`,
      `C${forkX - tw * 0.9},${groundY - 10} ${forkX - tw * 0.55},${groundY - 60} ${forkX - tw * 0.5},${groundY - 120}`,
      `L${forkX - tw * 0.32},${forkY + 10}`,
      `Q${forkX},${forkY - 30} ${forkX + tw * 0.32},${forkY + 10}`,
      `L${forkX + tw * 0.5},${groundY - 120}`,
      `C${forkX + tw * 0.55},${groundY - 60} ${forkX + tw * 0.9},${groundY - 10} ${forkX + tw * 1.7},${groundY + 14}`,
      'Z',
    ].join(' '),
    roots: [-1, 1].flatMap((s) => [
      `M${forkX + s * tw * 0.6},${groundY} C${forkX + s * tw * 1.4},${groundY + 30} ${forkX + s * tw * 2.4},${groundY + 20} ${forkX + s * tw * 3.2},${groundY + 60}`,
      `M${forkX + s * tw * 0.3},${groundY + 6} C${forkX + s * tw * 0.8},${groundY + 60} ${forkX + s * tw * 1.2},${groundY + 80} ${forkX + s * tw * 1.1},${groundY + 120}`,
    ]),
  };

  // the crown: a dark back layer, a main layer and light highlights, all bumps around one ellipse
  const canopy: Blob[] = [];
  const crownBack: Blob[] = [];
  const crownLight: Blob[] = [];
  const perim = Math.PI * (3 * (crown.rx + crown.ry) - Math.sqrt((3 * crown.rx + crown.ry) * (crown.rx + 3 * crown.ry)));
  const base = Math.min(150, Math.max(70, Math.min(crown.rx, crown.ry) * 0.34));
  const INNER = ['#5f9f47', '#6aaa50', '#66a44c', '#5a9a44'];
  const nBumps = Math.max(14, Math.round(perim / (base * 1.15)));
  for (let i = 0; i < nBumps; i++) {
    const a = (i / nBumps) * Math.PI * 2 + r0() * 0.15;
    const rr = base * (0.85 + r0() * 0.4);
    const ex = crown.cx + Math.cos(a) * (crown.rx - rr * 0.55);
    const ey = crown.cy + Math.sin(a) * (crown.ry - rr * 0.55);
    crownBack.push({ cx: ex + 10, cy: ey + 14, r: rr * 1.04, fill: '#3b7334' });
    canopy.push({ cx: ex, cy: ey, r: rr, fill: GREENS[i % GREENS.length] });
    if (Math.sin(a) < 0.1 && Math.cos(a) < 0.6) crownLight.push({ cx: ex - rr * 0.22, cy: ey - rr * 0.25, r: rr * 0.55, fill: '#8cc266' });
  }
  // fill the middle
  const cols = Math.max(1, Math.round(crownW / (base * 1.6)));
  const rowsN = Math.max(1, Math.round(crownH / (base * 1.5)));
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rowsN; j++) {
      const x = crown.cx - crown.rx * 0.7 + (cols === 1 ? crown.rx * 0.7 : (i / (cols - 1)) * crown.rx * 1.4);
      const y = crown.cy - crown.ry * 0.62 + (rowsN === 1 ? crown.ry * 0.62 : (j / (rowsN - 1)) * crown.ry * 1.24);
      const nx = (x - crown.cx) / crown.rx;
      const ny = (y - crown.cy) / crown.ry;
      if (nx * nx + ny * ny > 0.62) continue;
      canopy.push({ cx: x + (r0() - 0.5) * 30, cy: y + (r0() - 0.5) * 30, r: base * (1.05 + r0() * 0.3), fill: INNER[(i + j) % INNER.length] });
    }

  // leaves along the edge, flowers inside, soft light patches behind each person
  const leaves: Leaf[] = [];
  const flowers: { x: number; y: number; r: number }[] = [];
  const nLeaves = Math.round(perim / 34);
  for (let i = 0; i < nLeaves; i++) {
    const a = r0() * Math.PI * 2;
    const d = 0.93 + r0() * 0.14;
    leaves.push({ x: crown.cx + Math.cos(a) * crown.rx * d, y: crown.cy + Math.sin(a) * crown.ry * d, rot: r0() * 360, s: 0.9 + r0() * 0.9, fill: LEAF_GREENS[Math.floor(r0() * LEAF_GREENS.length)] });
  }
  const nFlowers = Math.round((crownW * crownH) / 26000);
  for (let i = 0; i < nFlowers; i++) {
    const a = r0() * Math.PI * 2;
    const d = Math.sqrt(r0()) * 0.9;
    const x = crown.cx + Math.cos(a) * crown.rx * d;
    const y = crown.cy + Math.sin(a) * crown.ry * d;
    // keep flowers off the people
    if (people.some((p) => x > p.x - 10 && x < p.x + CARD_W + 10 && y > p.y - 10 && y < p.y + CARD_H + 10)) continue;
    flowers.push({ x, y, r: 5 + r0() * 4 });
  }
  const glows: Blob[] = people.filter((p) => !isGhost(p.id)).map((p) => ({ cx: p.x + CARD_W / 2, cy: p.y + 62, r: 82, fill: '#b5db93' }));

  return {
    style,
    width,
    height,
    bodyTop: top,
    people,
    lines: [],
    couples: layout.couples.map((c) => ({ x1: c.x1 + offX, x2: c.x2 + offX, y: flipTop(c.y - LINK_Y) + LINK_Y, ghost: c.ghost })),
    branches,
    boughs,
    trunk,
    crown,
    crownBack,
    canopy,
    crownLight,
    glows,
    leaves,
    flowers,
    rows: rowsOf(people.filter((p) => !isGhost(p.id)), false),
    families: familiesOf(layout),
  };
}

export { CARD_H, CARD_W, LINK_Y };
