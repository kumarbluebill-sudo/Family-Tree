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
export type Pod = { ox: number; oy: number; back: Blob[]; front: Blob[] };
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
  /** a leafy cushion behind each family (couple or single), swaying on its own */
  pods: Pod[];
  /** banyan aerial roots (vizhuthu) hanging from the crown; pillars reach the ground */
  props: { d: string; w: number; pillar: boolean; x: number; y0: number }[];
  /** the big limbs spreading from the trunk under the crown */
  limbs: Branch[];
  /** a hazy far layer of leaves behind the crown, for depth */
  haze: Blob[];
  /** little flowers in the grass */
  meadow: { x: number; y: number; r: number; c: string }[];
  trunk?: { d: string; roots: string[]; grooves?: string[]; groundY: number };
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
      pods: [],
      props: [],
      limbs: [],
      haze: [],
      meadow: [],
      canopy: [],
      leaves: [],
      flowers: [],
      rows: rowsOf(people.filter((p) => !isGhost(p.id)), true),
      families: familiesOf(layout),
    };
  }

  // ---------------- illustrated tree: a banyan (aalamaram) ----------------
  // One wide umbrella crown is drawn around everybody, on a short thick trunk,
  // with aerial roots hanging down to the grass. A family of 2 gets a complete
  // small banyan; a family of 50 simply grows a wider crown.
  const W0 = layout.width;
  const H = layout.height;
  const PAD_X = 170;
  const PAD_TOP = 130;
  const PAD_BOTTOM = 96;
  const crownW = Math.max(W0 + PAD_X * 2, 980);
  const crownH = Math.max(H + PAD_TOP + PAD_BOTTOM, 520);
  const trunkVisible = Math.round(Math.min(430, Math.max(280, crownW * 0.2)));
  const GROUND_DEPTH = 230;
  const width = Math.round(Math.max(crownW + 200, 1080));
  let top = 190;
  let height = top + crownH + trunkVisible + GROUND_DEPTH;
  const minH = Math.round(width * 1.12); // a pleasant portrait shape for sharing
  if (height < minH) {
    const extra = Math.min(minH - height, 280);
    top += extra;
    height += extra;
  }
  const cx = width / 2;
  const crown = { cx, cy: top + crownH / 2, rx: crownW / 2, ry: crownH / 2 };
  const crownTop = top;
  const crownBottom = top + crownH;
  const offX = (width - W0) / 2;
  const cardsTop = top + PAD_TOP + (crownH - PAD_TOP - PAD_BOTTOM - H) / 2;
  const flipTop = (y: number) => cardsTop + H - y - CARD_H; // ancestors go to the bottom

  const people = layout.people.map((p) => ({ id: p.id, x: offX + p.x, y: flipTop(p.y) }));
  const pos = new Map(people.map((p) => [p.id, p]));
  const groundY = crownBottom + trunkVisible;

  // the crown's outline: a broad dome on top, an almost flat underside (like a banyan)
  const topAt = (x: number) => {
    const n = Math.min(1, Math.abs((x - cx) / crown.rx));
    // flat-ish top, sides sloping down like an umbrella
    return crownTop + crownH * 0.6 * Math.pow(n, 2.2);
  };
  const bottomAt = (x: number) => {
    const n = Math.min(1, Math.abs((x - cx) / crown.rx));
    return crownBottom - crownH * 0.16 * n * n;
  };

  // generation rank of each unit row (0 = oldest)
  const rowYs = [...new Set(layout.units.map((u) => Math.round(u.y)))].sort((a, b) => a - b);
  const rankOf = (y: number) => rowYs.indexOf(Math.round(y));
  const unitById = new Map(layout.units.map((u) => [u.id, u]));
  const widthFor = (rank: number) => Math.max(5, 14 - rank * 3);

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

  // the trunk rises from the grass into the crown and forks to the oldest families
  const tw = Math.round(Math.min(230, Math.max(110, crownW * 0.1)));
  const forkX = cx;
  const forkY = crownBottom - 40;
  const hasParent = new Set(layout.links.map((l) => l.childId));
  const rootUnits = layout.units.filter((u) => !u.members.some((m) => hasParent.has(m)));
  for (const u of rootUnits) {
    const ux = offX + u.x + u.w / 2;
    const uy = flipTop(u.y) + LINK_Y;
    const k = (forkY - uy) * 0.5;
    branches.push({ d: `M${forkX},${forkY} C${forkX},${forkY - k} ${ux},${uy + k} ${ux},${uy}`, w: rankOf(u.y) === 0 ? 18 : 12, ghost: u.members.every(isGhost) });
  }
  const boughs: Branch[] = [];
  const r0 = rng('banyan:' + people.length + ':' + W0);

  const trunk = {
    groundY,
    d: [
      `M${forkX - tw * 1.35},${groundY + 14}`,
      `C${forkX - tw * 0.8},${groundY - 6} ${forkX - tw * 0.58},${groundY - 60} ${forkX - tw * 0.52},${groundY - trunkVisible * 0.45}`,
      `C${forkX - tw * 0.48},${forkY + 60} ${forkX - tw * 0.62},${forkY + 10} ${forkX - tw * 0.9},${forkY - 30}`,
      `L${forkX + tw * 0.9},${forkY - 30}`,
      `C${forkX + tw * 0.62},${forkY + 10} ${forkX + tw * 0.48},${forkY + 60} ${forkX + tw * 0.52},${groundY - trunkVisible * 0.45}`,
      `C${forkX + tw * 0.58},${groundY - 60} ${forkX + tw * 0.8},${groundY - 6} ${forkX + tw * 1.35},${groundY + 14}`,
      'Z',
    ].join(' '),
    roots: [-1, 1].flatMap((s) => [
      `M${forkX + s * tw * 0.8},${groundY + 4} C${forkX + s * tw * 1.4},${groundY + 24} ${forkX + s * tw * 2.1},${groundY + 20} ${forkX + s * tw * 2.7},${groundY + 46}`,
      `M${forkX + s * tw * 0.35},${groundY + 10} C${forkX + s * tw * 0.7},${groundY + 50} ${forkX + s * tw * 1.0},${groundY + 66} ${forkX + s * tw * 0.95},${groundY + 98}`,
    ]),
    grooves: [-0.3, -0.08, 0.14, 0.34].map(
      (k) => `M${forkX + tw * k * 1.2},${groundY - 4} C${forkX + tw * k},${groundY - trunkVisible * 0.4} ${forkX + tw * k * 0.9},${forkY + 70} ${forkX + tw * k * 1.4},${forkY + 6}`,
    ),
  };

  // big limbs spreading sideways under the crown, from which the aerial roots drop
  const limbs: Branch[] = [];
  for (const s of [-1, 1]) {
    for (const [reach, lift, w] of [
      [0.78, 0.1, tw * 0.34],
      [0.55, 0.2, tw * 0.26],
      [0.32, 0.34, tw * 0.22],
    ] as [number, number, number][]) {
      const ex = cx + s * crown.rx * reach;
      const ey = bottomAt(ex) - crownH * lift * 0.5 - 10;
      const sx = forkX + s * tw * 0.3;
      const sy = forkY - 10;
      limbs.push({ d: `M${sx},${sy} C${sx + s * crown.rx * reach * 0.35},${sy + 16} ${ex - s * crown.rx * reach * 0.3},${ey + 30} ${ex},${ey}`, w });
    }
  }

  // the crown: many round leaf masses in three shades for a full, rounded, 3D look
  const crownBack: Blob[] = []; // darkest, the whole silhouette
  const canopy: Blob[] = []; // middle shade
  const crownLight: Blob[] = []; // sunlit tops
  const haze: Blob[] = []; // far, pale leaves behind the crown
  const inside = (x: number, y: number) => y > topAt(x) && y < bottomAt(x) && Math.abs(x - cx) < crown.rx;
  const base = Math.min(96, Math.max(56, crownW / 19));
  // outline along the dome
  const nTop = Math.max(18, Math.round((crownW * 1.25) / (base * 0.9)));
  for (let i = 0; i <= nTop; i++) {
    const x = cx - crown.rx + (crownW * i) / nTop;
    const rr = base * (0.75 + r0() * 0.4);
    crownBack.push({ cx: x + (r0() - 0.5) * base * 0.2, cy: topAt(x) + rr * 0.55, r: rr, fill: '' });
  }
  // the underside: a row of smaller lumps
  const nBot = Math.max(14, Math.round(crownW / (base * 0.7)));
  for (let i = 0; i <= nBot; i++) {
    const x = cx - crown.rx * 0.97 + (crownW * 0.97 * i) / nBot;
    const rr = base * (0.5 + r0() * 0.25);
    crownBack.push({ cx: x, cy: bottomAt(x) - rr * 0.55, r: rr, fill: '' });
  }
  // fill the inside
  const area = crownW * crownH * 0.78;
  const nFill = Math.round(area / (base * base * 0.75));
  for (let i = 0, n = 0; i < nFill * 6 && n < nFill; i++) {
    const x = cx - crown.rx + r0() * crownW;
    const y = crownTop + r0() * crownH;
    if (!inside(x, y)) continue;
    crownBack.push({ cx: x, cy: y, r: base * (0.75 + r0() * 0.45), fill: '' });
    n++;
  }
  // natural colour: every leaf mass gets its own green, darker low and inside, lighter on top
  const darks = ['#173f26', '#1d4f2e', '#24603a', '#1f5a40', '#2c6b33', '#2a5a2a'];
  for (const b of crownBack) b.fill = darks[Math.floor(r0() * darks.length)];
  // middle shade: the upper three quarters, a little smaller and lifted, each a shaded ball
  for (const b of crownBack) {
    const depth = (b.cy - crownTop) / crownH;
    const pick = r0();
    // lv0 sunny yellow-green, lv1 fresh green, lv2 deep green, lv3 blue-green, lv4 olive
    const tone = depth < 0.3 ? (pick < 0.45 ? 0 : pick < 0.8 ? 1 : 4) : depth < 0.6 ? (pick < 0.15 ? 0 : pick < 0.55 ? 1 : pick < 0.8 ? 3 : 2) : pick < 0.5 ? 2 : pick < 0.8 ? 3 : 1;
    if (depth < 0.82) canopy.push({ cx: b.cx - b.r * 0.06, cy: b.cy - b.r * 0.12, r: b.r * 0.84, fill: `url(#lv${tone})` });
    if (depth < 0.45 && b.r > base * 0.85) crownLight.push({ cx: b.cx - b.r * 0.18, cy: b.cy - b.r * 0.26, r: b.r * 0.46, fill: '' });
  }
  for (let i = 0; i <= nTop; i += 2) {
    const x = cx - crown.rx * 1.02 + (crownW * 1.04 * i) / nTop;
    haze.push({ cx: x, cy: topAt(Math.max(cx - crown.rx, Math.min(cx + crown.rx, x))) + base * 0.3 - 14, r: base * (0.9 + r0() * 0.3), fill: '' });
  }

  // leaves scattered on the crown's edge so it never looks cut out
  const leaves: Leaf[] = [];
  const nEdge = Math.round(crownW / 22);
  for (let i = 0; i < nEdge; i++) {
    const x = cx - crown.rx * 1.02 + r0() * crownW * 1.04;
    const onTop = r0() < 0.72;
    const y = onTop ? topAt(Math.max(cx - crown.rx, Math.min(cx + crown.rx, x))) + (r0() - 0.3) * 40 : bottomAt(x) - r0() * 30;
    leaves.push({ x, y, rot: r0() * 360, s: 0.9 + r0() * 0.9, fill: LEAF_GREENS[Math.floor(r0() * LEAF_GREENS.length)] });
  }
  // a few blossoms on the crown, away from people
  const flowers: { x: number; y: number; r: number }[] = [];
  const nFlowers = Math.round((crownW * crownH) / 50000) + 4;
  for (let i = 0; i < nFlowers * 14 && flowers.length < nFlowers; i++) {
    const x = cx - crown.rx + r0() * crownW;
    const y = crownTop + r0() * crownH;
    if (!inside(x, y) || y > bottomAt(x) - 40) continue;
    if (people.some((p) => x > p.x - 40 && x < p.x + CARD_W + 40 && y > p.y - 30 && y < p.y + CARD_H + 30)) continue;
    flowers.push({ x, y, r: 5 + r0() * 3 });
  }

  // aerial roots: thin ones hang part of the way, thicker pillar roots reach the grass
  const props: { d: string; w: number; pillar: boolean; x: number; y0: number }[] = [];
  const nRoots = Math.max(12, Math.round(crownW / 52));
  for (let i = 0; i < nRoots; i++) {
    const x = cx - crown.rx * 0.9 + (crownW * 0.9 * (i + r0() * 0.6)) / nRoots;
    if (Math.abs(x - cx) < tw * 1.05) continue;
    const yTop = bottomAt(x) - 30;
    const pillar = i % 5 === 2 && Math.abs(x - cx) > tw * 1.6;
    const yEnd = pillar ? groundY + 8 + r0() * 12 : yTop + (groundY - yTop) * (0.35 + r0() * 0.5);
    const wob = (r0() - 0.5) * 16;
    props.push({
      d: `M${x},${yTop} C${x + wob},${yTop + (yEnd - yTop) * 0.4} ${x - wob},${yTop + (yEnd - yTop) * 0.75} ${x + wob * 0.3},${yEnd}`,
      w: pillar ? 9 + r0() * 6 : 2 + r0() * 2.2,
      pillar,
      x,
      y0: yTop,
    });
  }

  // little flowers in the grass, in many colours
  const meadow: { x: number; y: number; r: number; c: string }[] = [];
  const colours = ['#f06d97', '#f3c04f', '#ffffff', '#a978e0', '#ff9a52', '#e94b4b', '#f7a8c8'];
  const nMeadow = Math.round(width / 26);
  for (let i = 0; i < nMeadow; i++) {
    meadow.push({ x: 20 + r0() * (width - 40), y: groundY + 40 + r0() * (GROUND_DEPTH - 60), r: 4 + r0() * 4, c: colours[Math.floor(r0() * colours.length)] });
  }
  const glows: Blob[] = people.filter((p) => !isGhost(p.id)).map((p) => ({ cx: p.x + CARD_W / 2, cy: p.y + 52, r: 76, fill: '#f6fbef' }));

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
    pods: [],
    props,
    limbs,
    haze,
    meadow,
    leaves,
    flowers,
    rows: rowsOf(people.filter((p) => !isGhost(p.id)), false),
    families: familiesOf(layout),
  };
}

export { CARD_H, CARD_W, LINK_Y };
