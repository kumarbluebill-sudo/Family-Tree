// The website moved from mk-family-tree.netlify.app to vamshavali.netlify.app. Phones keep their tree
// in the browser, tied to the address, so the old address sends it here once: it opens
// #/import/<token>[/<the link that was opened>]; we read the hand-over note and save it on this phone.
import { get, set } from 'idb-keyval';

const FAMILY = 'kudumbam-family-v1';
const hasPeople = (d: unknown) => !!d && typeof d === 'object' && Object.keys((d as { people?: object }).people || {}).length > 0;

export async function importFromOldAddress(): Promise<void> {
  const m = location.hash.match(/^#\/import\/([a-z0-9]{32})(?:\/(.*))?$/);
  if (!m) return;
  const next = m[2] ? '#' + decodeURIComponent(m[2]) : '';
  try {
    const r = await fetch('./api/tree/handoff/' + m[1]);
    if (r.ok) {
      const { local, idb } = (await r.json()) as { local: Record<string, string>; idb: Record<string, unknown> };
      // settings: keep anything already set on this address
      for (const [k, v] of Object.entries(local || {}))
        if (typeof v === 'string' && /^(vamshavali|kudumbam)-/.test(k) && k !== 'vamshavali-moved' && localStorage.getItem(k) == null) localStorage.setItem(k, v);
      // the family tree: bring it over unless this address already has one
      for (const [k, v] of Object.entries(idb || {})) {
        if (k === FAMILY && hasPeople(await get(FAMILY))) continue;
        if (k === FAMILY && !hasPeople(v)) continue;
        await set(k, v);
      }
    }
  } catch {
    /* offline or already used: carry on with what this address has */
  }
  history.replaceState(null, '', location.pathname + location.search + next);
}
