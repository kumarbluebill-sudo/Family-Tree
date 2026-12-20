// "Empty seats" around the centre person: dashed + slots for a missing father, mother,
// spouse or first child, laid out like real people so they sit where that person will go.
import type { FamilyData, Gender, Person } from './types';
import { childrenOf, parentsOf, spousesOf } from './graph';

export type GhostRel = 'father' | 'mother' | 'spouse' | 'child';
export const GHOST = 'ghost:';
export const isGhost = (id: string) => id.startsWith(GHOST);
export const ghostRel = (id: string) => id.slice(GHOST.length) as GhostRel;

export function withGhosts(d: FamilyData, focus: string): FamilyData {
  const f = d.people[focus];
  if (!f) return d;
  const people: Record<string, Person> = { ...d.people };
  const parents = { ...d.parents };
  const spouses = [...d.spouses];
  const ghost = (rel: GhostRel, gender: Gender): string => {
    const id = GHOST + rel;
    people[id] = { id, name: '', gender, placeholder: true, createdAt: Number.MAX_SAFE_INTEGER };
    return id;
  };

  const ps = parentsOf(d, focus);
  const hasFather = ps.some((p) => d.people[p].gender === 'male');
  const hasMother = ps.some((p) => d.people[p].gender === 'female');
  const newParents = [...ps];
  if (!hasFather) newParents.push(ghost('father', 'male'));
  if (!hasMother) newParents.push(ghost('mother', 'female'));
  if (newParents.length > ps.length) {
    parents[focus] = newParents.slice(0, 2);
    const [a, b] = parents[focus];
    if (a && b && !spousesOf(d, a).includes(b)) spouses.push(people[a].gender === 'male' ? [a, b] : [b, a]);
  }

  const sp = spousesOf(d, focus);
  let partner = sp[0];
  if (!sp.length) {
    partner = ghost('spouse', f.gender === 'male' ? 'female' : 'male');
    spouses.push(f.gender === 'male' ? [focus, partner] : [partner, focus]);
  }
  if (!childrenOf(d, focus).length) {
    const c = ghost('child', 'male');
    parents[c] = [focus, partner];
  }
  return { ...d, people, parents, spouses };
}
