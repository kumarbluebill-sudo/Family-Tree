import ELK from 'elkjs/lib/elk.bundled.js';
import type { FamilyData } from './types';
import { parentsOf, spousesOf, sortByAge } from './graph';
import { isGhost } from './ghosts';

export const CARD_W = 136;
export const CARD_H = 172;
export const COUPLE_GAP = 26;
export const LINK_Y = 46; // height of the medallion centre inside a card

export type PlacedPerson = { id: string; x: number; y: number };
export type Couple = { x1: number; x2: number; y: number; ghost?: boolean };
export type Line = { points: [number, number][]; ghost?: boolean };
export type PlacedUnit = { id: string; x: number; y: number; w: number; members: string[] };
/** parent unit -> child link: (sx, sy) is the unit's bottom port, (tx, ty) the child's top centre */
export type Link = { unitId: string; sx: number; sy: number; tx: number; ty: number; childId: string; fromCouple: boolean; ghost?: boolean };
export type Layout = { width: number; height: number; people: PlacedPerson[]; couples: Couple[]; lines: Line[]; units: PlacedUnit[]; links: Link[] };

const elk = new ELK();

type Unit = { id: string; members: string[] };

function buildUnits(d: FamilyData, ids: Set<string>): Unit[] {
  const unitOf = new Map<string, Unit>();
  const units: Unit[] = [];
  const ordered = sortByAge(d, [...ids]);
  for (const id of ordered) {
    if (unitOf.has(id)) continue;
    // group a person with every spouse (and their spouses) in view
    const group: string[] = [];
    const q = [id];
    while (q.length) {
      const x = q.shift()!;
      if (group.includes(x)) continue;
      group.push(x);
      for (const s of spousesOf(d, x)) if (ids.has(s) && !group.includes(s)) q.push(s);
    }
    // husband first, then wives
    group.sort((a, b) => (d.people[a].gender === d.people[b].gender ? 0 : d.people[a].gender === 'male' ? -1 : 1));
    const u = { id: 'u_' + id, members: group };
    units.push(u);
    group.forEach((m) => unitOf.set(m, u));
  }
  return units;
}

export async function layoutFamily(d: FamilyData, ids: Set<string>): Promise<Layout> {
  const units = buildUnits(d, ids);
  const unitOf = new Map<string, Unit>();
  units.forEach((u) => u.members.forEach((m) => unitOf.set(m, u)));

  const unitWidth = (u: Unit) => u.members.length * CARD_W + (u.members.length - 1) * COUPLE_GAP;
  const memberX = (_u: Unit, i: number) => i * (CARD_W + COUPLE_GAP);

  // ports at the bottom: one per set of parents in this unit
  const bottomPorts = new Map<string, { unit: Unit; x: number; id: string }>();
  const edges: { id: string; sources: string[]; targets: string[] }[] = [];
  const linkSpecs: { portKey: string; child: string; fromCouple: boolean }[] = [];
  for (const child of ids) {
    const ps = parentsOf(d, child).filter((p) => ids.has(p));
    if (!ps.length) continue;
    // group parents by their unit
    const byUnit = new Map<Unit, string[]>();
    for (const p of ps) {
      const u = unitOf.get(p)!;
      byUnit.set(u, [...(byUnit.get(u) || []), p]);
    }
    for (const [u, members] of byUnit) {
      const idx = members.map((m) => u.members.indexOf(m)).sort((a, b) => a - b);
      let x: number;
      if (idx.length >= 2) x = (memberX(u, idx[0]) + CARD_W + memberX(u, idx[idx.length - 1])) / 2;
      else x = memberX(u, idx[0]) + CARD_W / 2;
      const key = `bp_${u.id}_${idx.join('_')}`;
      if (!bottomPorts.has(key)) bottomPorts.set(key, { unit: u, x, id: key });
      edges.push({ id: `e_${key}_${child}`, sources: [key], targets: [`tp_${child}`] });
      linkSpecs.push({ portKey: key, child, fromCouple: idx.length >= 2 });
    }
  }

  const graph = {
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'DOWN',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.layered.spacing.nodeNodeBetweenLayers': '90',
      'elk.spacing.nodeNode': '46',
      'elk.spacing.edgeNode': '20',
      'elk.spacing.edgeEdge': '12',
      'elk.layered.spacing.edgeNodeBetweenLayers': '24',
      'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX',
      'elk.layered.crossingMinimization.semiInteractive': 'false',
      'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
      'elk.padding': '[top=40,left=40,bottom=40,right=40]',
    },
    children: units.map((u) => ({
      id: u.id,
      width: unitWidth(u),
      height: CARD_H,
      layoutOptions: { 'elk.portConstraints': 'FIXED_POS' },
      ports: [
        ...u.members.map((m, i) => ({
          id: `tp_${m}`,
          x: memberX(u, i) + CARD_W / 2,
          y: 0,
          width: 1,
          height: 1,
          layoutOptions: { 'elk.port.side': 'NORTH' },
        })),
        ...[...bottomPorts.values()]
          .filter((p) => p.unit === u)
          .map((p) => ({
            id: p.id,
            x: p.x,
            y: CARD_H,
            width: 1,
            height: 1,
            layoutOptions: { 'elk.port.side': 'SOUTH' },
          })),
      ],
    })),
    edges,
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const res: any = await elk.layout(graph as any);

  const people: PlacedPerson[] = [];
  const placedUnits: PlacedUnit[] = [];
  const couples: Couple[] = [];
  const lines: Line[] = [];
  const unitPos = new Map<string, { x: number; y: number }>();
  for (const n of res.children) {
    unitPos.set(n.id, { x: n.x, y: n.y });
    const u = units.find((uu) => uu.id === n.id)!;
    placedUnits.push({ id: u.id, x: n.x, y: n.y, w: unitWidth(u), members: u.members });
    u.members.forEach((m, i) => people.push({ id: m, x: n.x + memberX(u, i), y: n.y }));
    for (let i = 0; i + 1 < u.members.length; i++) {
      couples.push({ x1: n.x + memberX(u, i) + CARD_W - 18, x2: n.x + memberX(u, i + 1) + 18, y: n.y + LINK_Y, ghost: isGhost(u.members[i]) || isGhost(u.members[i + 1]) });
    }
  }
  // short drop from the couple link down to the bottom port
  for (const p of bottomPorts.values()) {
    const pos = unitPos.get(p.unit.id)!;
    const isCouple = p.unit.members.length > 1 && (p.x - CARD_W / 2) % (CARD_W + COUPLE_GAP) !== 0;
    const kids = linkSpecs.filter((l) => l.portKey === p.id).map((l) => l.child);
    if (isCouple) lines.push({ points: [[pos.x + p.x, pos.y + LINK_Y], [pos.x + p.x, pos.y + CARD_H]], ghost: kids.every(isGhost) || p.unit.members.every(isGhost) });
  }
  for (const e of res.edges || []) {
    for (const s of e.sections || []) {
      const pts: [number, number][] = [[s.startPoint.x, s.startPoint.y]];
      for (const b of s.bendPoints || []) pts.push([b.x, b.y]);
      pts.push([s.endPoint.x, s.endPoint.y]);
      lines.push({ points: pts, ghost: e.targets.some((tg: string) => isGhost(tg.slice(3))) || e.sources.some((sc: string) => sc.includes('ghost:')) });
    }
  }
  const links: Link[] = linkSpecs.map(({ portKey, child, fromCouple }) => {
    const bp = bottomPorts.get(portKey)!;
    const up = unitPos.get(bp.unit.id)!;
    const cp = people.find((pp) => pp.id === child)!;
    return { unitId: bp.unit.id, sx: up.x + bp.x, sy: up.y + CARD_H, tx: cp.x + CARD_W / 2, ty: cp.y, childId: child, fromCouple, ghost: isGhost(child) || bp.unit.members.every(isGhost) };
  });
  return { width: res.width, height: res.height, people, couples, lines, units: placedUnits, links };
}
