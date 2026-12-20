import type { FamilyData } from './types';

export function parentsOf(d: FamilyData, id: string): string[] {
  return (d.parents[id] || []).filter((p) => d.people[p]);
}

export function childrenOf(d: FamilyData, id: string): string[] {
  const out: string[] = [];
  for (const [c, ps] of Object.entries(d.parents)) if (ps.includes(id) && d.people[c]) out.push(c);
  return sortByAge(d, out);
}

export function spousesOf(d: FamilyData, id: string): string[] {
  const out: string[] = [];
  for (const [a, b] of d.spouses) {
    if (a === id && d.people[b]) out.push(b);
    if (b === id && d.people[a]) out.push(a);
  }
  return out;
}

export function siblingsOf(d: FamilyData, id: string): string[] {
  const ps = parentsOf(d, id);
  if (!ps.length) return [];
  const set = new Set<string>();
  for (const p of ps) for (const c of childrenOf(d, p)) if (c !== id) set.add(c);
  return sortByAge(d, [...set]);
}

/** -1 if a is older than b, 1 if younger, 0 if unknown */
export function compareAge(d: FamilyData, a: string, b: string): number {
  const da = d.people[a]?.dob;
  const db = d.people[b]?.dob;
  if (!da || !db || da === db) return 0;
  return da < db ? -1 : 1;
}

export function sortByAge(d: FamilyData, ids: string[]): string[] {
  return [...ids].sort((a, b) => {
    const pa = d.people[a];
    const pb = d.people[b];
    if (pa?.dob && pb?.dob) return pa.dob < pb.dob ? -1 : pa.dob > pb.dob ? 1 : 0;
    return (pa?.createdAt || 0) - (pb?.createdAt || 0);
  });
}

/** Everyone reachable from id through parent, child and spouse links. */
export function connected(d: FamilyData, id: string): Set<string> {
  const seen = new Set<string>([id]);
  const q = [id];
  while (q.length) {
    const x = q.shift()!;
    for (const y of [...parentsOf(d, x), ...childrenOf(d, x), ...spousesOf(d, x)]) {
      if (!seen.has(y)) {
        seen.add(y);
        q.push(y);
      }
    }
  }
  return seen;
}

/**
 * The people in one person's own tree: all ancestors and their siblings,
 * cousins, own siblings and their families, spouses with in-laws, descendants.
 */
export function personalTree(d: FamilyData, focus: string): Set<string> {
  const s = new Set<string>([focus]);
  const addWithSpouse = (id: string) => {
    s.add(id);
    for (const sp of spousesOf(d, id)) s.add(sp);
  };
  const addDescendants = (id: string, depth: number) => {
    addWithSpouse(id);
    if (depth <= 0) return;
    for (const c of childrenOf(d, id)) addDescendants(c, depth - 1);
  };
  // ancestors, with their siblings (and those siblings' children one level)
  const ancestorWalk = (id: string, level: number) => {
    for (const p of parentsOf(d, id)) {
      addWithSpouse(p);
      for (const sib of siblingsOf(d, p)) addDescendants(sib, level === 0 ? 2 : 1);
      ancestorWalk(p, level + 1);
    }
  };
  ancestorWalk(focus, 0);
  // own siblings and their children / grandchildren
  for (const sib of siblingsOf(d, focus)) addDescendants(sib, 2);
  // descendants
  addDescendants(focus, 10);
  // spouses: their parents and siblings (with spouses and kids)
  for (const sp of spousesOf(d, focus)) {
    for (const p of parentsOf(d, sp)) addWithSpouse(p);
    for (const sib of siblingsOf(d, sp)) addDescendants(sib, 1);
  }
  // children's in-laws (sambandhi)
  for (const c of childrenOf(d, focus)) {
    for (const cs of spousesOf(d, c)) for (const p of parentsOf(d, cs)) addWithSpouse(p);
  }
  return s;
}
