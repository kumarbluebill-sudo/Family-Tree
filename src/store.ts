import { useCallback, useEffect, useRef, useState } from 'react';
import { get, set } from 'idb-keyval';
import type { FamilyData, Gender, Person } from './types';
import { emptyFamily } from './types';
import { parentsOf, spousesOf } from './graph';

const KEY = 'kudumbam-family-v1';

export const newId = () => Math.random().toString(36).slice(2, 10);

export type Relation = 'father' | 'mother' | 'spouse' | 'son' | 'daughter' | 'brother' | 'sister';

export function useFamily() {
  const [data, setData] = useState<FamilyData | null>(null);
  const loaded = useRef(false);

  useEffect(() => {
    get(KEY)
      .then((v) => setData(v && v.version === 1 ? v : emptyFamily()))
      .catch(() => setData(emptyFamily()))
      .finally(() => (loaded.current = true));
  }, []);

  useEffect(() => {
    if (loaded.current && data) set(KEY, data).catch(() => {});
  }, [data]);

  const update = useCallback((fn: (d: FamilyData) => FamilyData) => setData((d) => (d ? fn(d) : d)), []);
  return { data, setData, update };
}

export function makePerson(p: Partial<Person> & { name: string; gender: Gender }): Person {
  return { id: newId(), createdAt: Date.now(), ...p };
}

export function upsertPerson(d: FamilyData, p: Person): FamilyData {
  return { ...d, people: { ...d.people, [p.id]: p } };
}

/** Adds `p` as `rel` of `anchor`, creating unnamed parents when a sibling needs them. */
export function addRelative(d: FamilyData, anchor: string, rel: Relation, p: Person): FamilyData {
  let next: FamilyData = { ...d, people: { ...d.people, [p.id]: p }, parents: { ...d.parents }, spouses: [...d.spouses] };
  const setParents = (child: string, ps: string[]) => (next.parents[child] = ps.slice(0, 2));
  if (rel === 'father' || rel === 'mother') {
    const existing = parentsOf(next, anchor);
    setParents(anchor, [...existing, p.id]);
    // marry the new parent to the existing other parent
    for (const e of existing) if (!spousesOf(next, e).includes(p.id)) next.spouses.push(next.people[e].gender === 'male' ? [e, p.id] : [p.id, e]);
  } else if (rel === 'spouse') {
    next.spouses.push(next.people[anchor].gender === 'male' ? [anchor, p.id] : [p.id, anchor]);
  } else if (rel === 'son' || rel === 'daughter') {
    const sp = spousesOf(next, anchor);
    setParents(p.id, sp.length >= 1 ? [anchor, sp[0]] : [anchor]);
  } else {
    let ps = parentsOf(next, anchor);
    if (!ps.length) {
      const f = makePerson({ name: '', gender: 'male', placeholder: true, createdAt: Date.now() - 2 });
      const m = makePerson({ name: '', gender: 'female', placeholder: true, createdAt: Date.now() - 1 });
      next.people[f.id] = f;
      next.people[m.id] = m;
      next.spouses.push([f.id, m.id]);
      ps = [f.id, m.id];
      setParents(anchor, ps);
    }
    setParents(p.id, ps);
  }
  return next;
}

export function removePerson(d: FamilyData, id: string): FamilyData {
  const people = { ...d.people };
  delete people[id];
  const parents: Record<string, string[]> = {};
  for (const [c, ps] of Object.entries(d.parents)) {
    if (c === id) continue;
    const left = ps.filter((p) => p !== id);
    if (left.length) parents[c] = left;
  }
  const spouses = d.spouses.filter(([a, b]) => a !== id && b !== id);
  let meId = d.meId;
  if (meId === id) meId = Object.keys(people)[0];
  return { ...d, people, parents, spouses, meId };
}

/** Square-crops and shrinks a photo so hundreds of people still fit in browser storage. */
export function photoToDataUrl(file: File, size = 260): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(img.width, img.height);
      const c = document.createElement('canvas');
      c.width = c.height = size;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2.6, s, s, 0, 0, size, size);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.84));
    };
    img.onerror = reject;
    img.src = url;
  });
}

export function isFamilyData(v: unknown): v is FamilyData {
  const d = v as FamilyData;
  return !!d && d.version === 1 && typeof d.people === 'object' && typeof d.parents === 'object' && Array.isArray(d.spouses);
}
