// Merges a change from one phone into the family tree saved on the website, so that
// additions from several relatives are all kept, even when they add at the same time.
// The owner (who has the edit key) may change or remove anyone.
// Anyone else with the link may add people, and change or remove only themselves
// and the people they added.

export function canEdit(p, o) {
  if (o.owner || !p) return true;
  if (!o.by) return false;
  return p.by === o.by || (!!o.claims && o.claims[p.id] === o.by);
}

export function mergeTrees(base, inc, o) {
  const people = { ...base.people };
  for (const [id, p] of Object.entries(inc.people || {})) {
    if (!p || typeof p !== 'object' || p.id !== id) continue;
    const cur = people[id];
    if (!cur) people[id] = o.owner ? p : { ...p, by: o.by };
    else if (canEdit(cur, o)) people[id] = { ...p, by: cur.by ?? p.by };
  }
  const removed = new Set(
    (o.removed || []).filter((id) => base.people[id] && id !== base.meId && (o.owner || (!!o.by && base.people[id].by === o.by))),
  );
  for (const id of removed) delete people[id];

  const parents = {};
  const addParents = (src) => {
    for (const [c, ps] of Object.entries(src || {})) {
      if (!people[c] || !Array.isArray(ps)) continue;
      const list = parents[c] || [];
      for (const p of ps) if (people[p] && p !== c && !list.includes(p) && list.length < 2) list.push(p);
      if (list.length) parents[c] = list;
    }
  };
  addParents(base.parents);
  addParents(inc.parents);

  const seen = new Set();
  const spouses = [];
  for (const pair of [...(base.spouses || []), ...(inc.spouses || [])]) {
    if (!Array.isArray(pair) || pair.length !== 2) continue;
    const [a, b] = pair;
    if (!people[a] || !people[b] || a === b) continue;
    const k = [a, b].sort().join('|');
    if (seen.has(k)) continue;
    seen.add(k);
    spouses.push([a, b]);
  }
  const meId = base.meId && people[base.meId] ? base.meId : o.owner ? inc.meId : base.meId;
  return { version: 1, meId, people, parents, spouses };
}
