// Turns a layout into what is drawn on the sheet, for the two looks:
// "tree"  - an illustrated tree: ancestors low near the trunk, children up in the leaves
// "chart" - a clean top-down chart
import type { Layout } from './layout';
import { CARD_H, CARD_W, LINK_Y } from './layout';
import { isGhost } from './ghosts';

export type TreeStyle = 'tree' | 'chart';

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
  trunk?: { d: string; roots: string[]; groundY: number };
  canopy: Blob[];
  leaves: Leaf[];
  flowers: { x: number; y: number; r: number }[];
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
      canopy: [],
      leaves: [],
      flowers: [],
      rows: rowsOf(people.filter((p) => !isGhost(p.id)), true),
    };
  }

  // ---------------- illustrated tree ----------------
  const SIDE = 110;
  const TOP = 190; // room for the title ribbon and sky
  const GROUND = 330;
  const width = Math.max(layout.width + SIDE * 2, 820);
  const offX = (width - layout.width) / 2;
  const H = layout.height;
  const height = TOP + H + GROUND;
  const flipTop = (y: number) => TOP + H - y - CARD_H; // ancestors go to the bottom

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
  const forkY = TOP + H + 10;
  const groundY = height - GROUND + 170;
  const hasParent = new Set(layout.links.map((l) => l.childId));
  const rootUnits = layout.units.filter((u) => !u.members.some((m) => hasParent.has(m)));
  for (const u of rootUnits) {
    const ux = offX + u.x + u.w / 2;
    const uy = flipTop(u.y) + LINK_Y;
    const k = (forkY - uy) * 0.5;
    const rank = rankOf(u.y);
    branches.push({ d: `M${forkX},${forkY} C${forkX},${forkY - k} ${ux},${uy + k} ${ux},${uy}`, w: rank === 0 ? 26 : 16, ghost: u.members.every(isGhost) });
  }
  const tw = Math.min(90, 46 + rootUnits.filter((u) => !u.members.every(isGhost)).length * 10);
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

  // leaves: soft blobs behind every person, small leaves and flowers around
  const canopy: Blob[] = [];
  const leaves: Leaf[] = [];
  const flowers: { x: number; y: number; r: number }[] = [];
  for (const p of people) {
    if (isGhost(p.id)) continue;
    const r = rng(p.id);
    const cx = p.x + CARD_W / 2;
    const cy = p.y + 70;
    for (let i = 0; i < 4; i++) {
      canopy.push({
        cx: cx + (r() - 0.5) * 120,
        cy: cy + (r() - 0.5) * 90,
        r: 70 + r() * 45,
        fill: GREENS[Math.floor(r() * GREENS.length)],
      });
    }
    for (let i = 0; i < 7; i++) {
      const a = r() * Math.PI * 2;
      const dist = 95 + r() * 55;
      leaves.push({ x: cx + Math.cos(a) * dist, y: cy + Math.sin(a) * dist * 0.8, rot: r() * 360, s: 0.8 + r() * 0.8, fill: LEAF_GREENS[Math.floor(r() * LEAF_GREENS.length)] });
    }
    if (r() > 0.35) flowers.push({ x: cx + (r() - 0.5) * 210, y: cy + (r() - 0.5) * 150, r: 5 + r() * 4 });
  }

  return {
    style,
    width,
    height,
    bodyTop: TOP,
    people,
    lines: [],
    couples: layout.couples.map((c) => ({ x1: c.x1 + offX, x2: c.x2 + offX, y: TOP + H - (c.y - LINK_Y) - CARD_H + LINK_Y, ghost: c.ghost })),
    branches,
    trunk,
    canopy,
    leaves,
    flowers,
    rows: rowsOf(people.filter((p) => !isGhost(p.id)), false),
  };
}

export { CARD_H, CARD_W, LINK_Y };
