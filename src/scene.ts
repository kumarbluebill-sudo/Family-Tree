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
  /** banyan prop roots hanging from the lowest branches */
  props: string[];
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
  const PAD_X = 130;
  const PAD_TOP = 120;
  const PAD_BOTTOM = 120;
  const crownW = Math.max(W0 + PAD_X * 2, 580);
  const crownH = Math.max(H + PAD_TOP + PAD_BOTTOM, 460);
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
  const boughs: Branch[] = [];
  const r0 = rng('crown:' + people.length + ':' + W0);

  // a broad banyan trunk with grooves
  const tw = Math.round(Math.min(130, Math.max(60, crownW * 0.08)));
  const trunk = {
    groundY,
    d: [
      `M${forkX - tw * 1.9},${groundY + 16}`,
      `C${forkX - tw * 1.0},${groundY - 8} ${forkX - tw * 0.62},${groundY - 50} ${forkX - tw * 0.56},${groundY - 120}`,
      `L${forkX - tw * 0.36},${forkY + 14}`,
      `Q${forkX},${forkY - 34} ${forkX + tw * 0.36},${forkY + 14}`,
      `L${forkX + tw * 0.56},${groundY - 120}`,
      `C${forkX + tw * 0.62},${groundY - 50} ${forkX + tw * 1.0},${groundY - 8} ${forkX + tw * 1.9},${groundY + 16}`,
      'Z',
    ].join(' '),
    roots: [-1, 1].flatMap((s) => [
      `M${forkX + s * tw * 0.7},${groundY + 2} C${forkX + s * tw * 1.5},${groundY + 26} ${forkX + s * tw * 2.5},${groundY + 18} ${forkX + s * tw * 3.3},${groundY + 52}`,
      `M${forkX + s * tw * 0.3},${groundY + 8} C${forkX + s * tw * 0.8},${groundY + 56} ${forkX + s * tw * 1.2},${groundY + 74} ${forkX + s * tw * 1.1},${groundY + 110}`,
    ]),
    grooves: [-0.22, 0.08, 0.3].map((k) => `M${forkX + tw * k},${groundY - 6} C${forkX + tw * (k * 0.8)},${(groundY + forkY) / 2} ${forkX + tw * (k * 0.5)},${forkY + 60} ${forkX + tw * k * 0.4},${forkY + 30}`),
  };

  // the crown: one soft, pale silhouette that frames the whole family
  const canopy: Blob[] = [];
  const crownBack: Blob[] = [];
  const crownLight: Blob[] = [];
  const perim = Math.PI * (3 * (crown.rx + crown.ry) - Math.sqrt((3 * crown.rx + crown.ry) * (crown.rx + 3 * crown.ry)));
  const base = Math.min(140, Math.max(66, Math.min(crown.rx, crown.ry) * 0.3));
  const nBumps = Math.max(14, Math.round(perim / (base * 1.2)));
  for (let i = 0; i < nBumps; i++) {
    const a = (i / nBumps) * Math.PI * 2 + r0() * 0.12;
    const rr = base * (0.85 + r0() * 0.35);
    const ex = crown.cx + Math.cos(a) * (crown.rx - rr * 0.6);
    const ey = crown.cy + Math.sin(a) * (crown.ry - rr * 0.6);
    void ex; void ey; void rr;
  }

  // each family sits on its own leafy cushion
  const pods: Pod[] = [];
  const leaves: Leaf[] = [];
  for (const u of layout.units) {
    if (u.members.every(isGhost)) continue;
    const r = rng('pod:' + u.id);
    const x0 = offX + u.x;
    const y0 = flipTop(u.y);
    const cy = y0 + 64;
    const n = Math.max(2, Math.ceil(u.w / 95) + 1);
    const back: Blob[] = [];
    const front: Blob[] = [];
    // like the first design: a clump of round, shaded leaf balls around every person
    const members = u.members.filter((m) => !isGhost(m));
    for (const m of members) {
      const pp = pos.get(m)!;
      const mx = pp.x + CARD_W / 2;
      const rr = rng('leaf:' + m);
      for (let i = 0; i < 4; i++) {
        const bx = mx + (rr() - 0.5) * 130;
        const by = cy + 6 + (rr() - 0.5) * 96;
        const br = 72 + rr() * 44;
        back.push({ cx: bx + 9, cy: by + 13, r: br * 1.06, fill: '#2f6a2e' });
        front.push({ cx: bx, cy: by, r: br, fill: `url(#lb${(i + m.length) % 3})` });
      }
    }
    pods.push({ ox: x0 + u.w / 2, oy: cy + 110, back, front });
    const nl = 6 + n * 3;
    for (let i = 0; i < nl; i++) {
      const t = r();
      const side = r() < 0.5 ? -1 : 1;
      leaves.push({
        x: x0 + t * u.w + side * (40 + r() * 70) * (t < 0.15 || t > 0.85 ? 1.4 : 0.6),
        y: cy + (r() - 0.5) * 220,
        rot: r() * 360,
        s: 0.9 + r() * 0.8,
        fill: LEAF_GREENS[Math.floor(r() * LEAF_GREENS.length)],
      });
    }
  }
  // leaves along the crown's edge
  const nEdge = 0;
  for (let i = 0; i < nEdge; i++) {
    const a = r0() * Math.PI * 2;
    const d = 0.96 + r0() * 0.1;
    leaves.push({ x: crown.cx + Math.cos(a) * crown.rx * d, y: crown.cy + Math.sin(a) * crown.ry * d, rot: r0() * 360, s: 0.8 + r0() * 0.7, fill: ['#a6cf7a', '#91c46c', '#7cb85d'][i % 3] });
  }
  // a few blossoms on the crown, away from people
  const flowers: { x: number; y: number; r: number }[] = [];
  const nFlowers = Math.round((crownW * crownH) / 60000) + 3;
  for (let i = 0; i < nFlowers * 12 && flowers.length < nFlowers; i++) {
    const a = r0() * Math.PI * 2;
    const d = 0.55 + Math.sqrt(r0()) * 0.38;
    const x = crown.cx + Math.cos(a) * crown.rx * d;
    const y = crown.cy + Math.sin(a) * crown.ry * d;
    if (people.some((p) => x > p.x - 40 && x < p.x + CARD_W + 40 && y > p.y - 30 && y < p.y + CARD_H + 20)) continue;
    // blossoms only sit on the leaves
    if (!pods.some((pd) => pd.front.some((b) => (b.cx - x) ** 2 + (b.cy - y) ** 2 < (b.r * 0.85) ** 2))) continue;
    flowers.push({ x, y, r: 5 + r0() * 3 });
  }
  // banyan prop roots: thin roots hanging from the lower crown down to the ground
  const props: string[] = [];
  const crownBottom = crown.cy + crown.ry * 0.78;
  const nProps = 0;
  for (let i = 0; i < nProps; i++) {
    const side = i % 2 ? 1 : -1;
    const k = 1.5 + Math.floor(i / 2) * 1.1 + r0() * 0.3;
    const x = forkX + side * tw * k;
    if (Math.abs(x - forkX) > crown.rx * 0.8) continue;
    const nx = (x - crown.cx) / crown.rx;
    const yTop = crown.cy + crown.ry * Math.sqrt(Math.max(0, 1 - nx * nx)) * 0.82;
    const yEnd = groundY + 6 + r0() * 14;
    const wob = (r0() - 0.5) * 18;
    props.push(`M${x},${Math.min(yTop, crownBottom)} C${x + wob},${yTop + (yEnd - yTop) * 0.4} ${x - wob},${yTop + (yEnd - yTop) * 0.7} ${x + wob * 0.4},${yEnd}`);
  }
  const glows: Blob[] = people.filter((p) => !isGhost(p.id)).map((p) => ({ cx: p.x + CARD_W / 2, cy: p.y + 52, r: 70, fill: '#f6fbef' }));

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
    pods,
    props,
    leaves,
    flowers,
    rows: rowsOf(people.filter((p) => !isGhost(p.id)), false),
    families: familiesOf(layout),
  };
}

export { CARD_H, CARD_W, LINK_Y };
