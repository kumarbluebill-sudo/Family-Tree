// Joining two family trees with a Family ID: find the people who are in both trees,
// then give your people the other tree's ids for them, so the trees join at those people.
import type { FamilyData, Person } from './types';
import { childrenOf, parentsOf, spousesOf } from './graph';

export type Pair = [mine: string, theirs: string];

/** names written a little differently still match: case, spaces, dots and initials order */
export const norm = (s: string) =>
  s
    .normalize('NFC')
    .toLowerCase()
    .replace(/[\s.\-_,'()]+/g, '');

const year = (d?: string) => (d ? d.slice(0, 4) : '');
const named = (p?: Person) => !!p && !p.placeholder && !!p.name.trim();
function same(a: Person, b: Person) {
  if (!named(a) || !named(b) || a.gender !== b.gender || norm(a.name) !== norm(b.name)) return false;
  return !year(a.dob) || !year(b.dob) || year(a.dob) === year(b.dob);
}

/** people who look like the same person in both trees (same name and gender, birth years agree) */
export function suggestPairs(mine: FamilyData, theirs: FamilyData): Pair[] {
  const out: Pair[] = [];
  const used = new Set<string>();
  const mineList = Object.values(mine.people);
  const theirList = Object.values(theirs.people);
  for (const a of mineList) {
    // prefer a match whose birth date is the same, then one with the same year
    const cands = theirList.filter((b) => !used.has(b.id) && same(a, b));
    if (!cands.length) continue;
    const pick = cands.find((b) => a.dob && b.dob === a.dob) || cands[0];
    // the same name twice on either side is too unsure to guess
    if (cands.length > 1 && !(a.dob && pick.dob === a.dob)) continue;
    if (mineList.filter((x) => same(x, pick)).length > 1 && !(a.dob && pick.dob === a.dob)) continue;
    used.add(pick.id);
    out.push([a.id, pick.id]);
  }
  return out;
}

/** from the people you matched, also match their parents, children and spouses who have the same names */
export function growPairs(mine: FamilyData, theirs: FamilyData, start: Pair[]): Pair[] {
  const byMine = new Map(start);
  const used = new Set(start.map((p) => p[1]));
  const queue = [...start];
  while (queue.length) {
    const [m, t] = queue.shift()!;
    for (const rel of [parentsOf, childrenOf, spousesOf]) {
      const theirsRel = rel(theirs, t);
      for (const mr of rel(mine, m)) {
        if (byMine.has(mr) || !mine.people[mr]) continue;
        const hit = theirsRel.filter((tr) => !used.has(tr) && theirs.people[tr] && same(mine.people[mr], theirs.people[tr]));
        if (hit.length !== 1) continue;
        byMine.set(mr, hit[0]);
        used.add(hit[0]);
        queue.push([mr, hit[0]]);
      }
    }
  }
  return [...byMine.entries()];
}

/** your tree with the matched people renamed to the other tree's ids */
export function remap(mine: FamilyData, pairs: Pair[]): FamilyData {
  const map = new Map(pairs);
  const to = (id: string) => map.get(id) || id;
  const people: Record<string, Person> = {};
  for (const p of Object.values(mine.people)) people[to(p.id)] = { ...p, id: to(p.id) };
  const parents: Record<string, string[]> = {};
  for (const [c, ps] of Object.entries(mine.parents)) parents[to(c)] = [...new Set(ps.map(to))];
  const spouses = mine.spouses.map(([a, b]) => [to(a), to(b)] as [string, string]);
  return { version: 1, meId: mine.meId ? to(mine.meId) : undefined, people, parents, spouses };
}
