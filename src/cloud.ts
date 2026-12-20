// Family links: the tree is saved on the website so anyone with the view link can open it.
// The owner's phone keeps a secret edit key; every change is saved to the link automatically.
import type { FamilyData } from './types';

export type ShareInfo = { id: string; key: string; code?: string };
const LOCAL = 'vamshavali-share';
const API = './api/tree';

export const getLocalShare = (): ShareInfo | null => {
  try {
    const v = JSON.parse(localStorage.getItem(LOCAL) || 'null');
    return v && typeof v.id === 'string' && typeof v.key === 'string' ? v : null;
  } catch {
    return null;
  }
};
export const setLocalShare = (s: ShareInfo | null) => (s ? localStorage.setItem(LOCAL, JSON.stringify(s)) : localStorage.removeItem(LOCAL));

const base = () => location.origin + location.pathname;
export const viewUrl = (id: string, person?: string) => `${base()}#/t/${id}${person ? '/' + person : ''}`;
export const editUrl = (s: ShareInfo) => `${base()}#/e/${s.id}.${s.key}`;

export function parseHash(h = location.hash): { view: string; person?: string } | { edit: ShareInfo } | null {
  let m = h.match(/^#\/t\/([a-z0-9]{12})(?:\/([A-Za-z0-9_-]{1,32}))?$/);
  if (m) return { view: m[1], person: m[2] };
  m = h.match(/^#\/e\/([a-z0-9]{12})\.([a-z0-9]{28})$/);
  if (m) return { edit: { id: m[1], key: m[2] } };
  return null;
}
export const clearHash = () => history.replaceState(null, '', location.pathname + location.search);

export class CloudError extends Error {
  to?: string; // for 'moved': the family tree this one joined
}

async function call(method: string, path: string, body?: unknown, key?: string) {
  let r: Response;
  try {
    r = await fetch(API + path, {
      method,
      headers: { 'content-type': 'application/json', ...(key ? { 'x-edit-key': key } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new CloudError('offline');
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw cloudError(j);
  return j;
}
function cloudError(j: { error?: string; to?: string }) {
  const e = new CloudError(j.error || 'failed');
  if (j.to) e.to = j.to;
  return e;
}

export const createShare = (data: FamilyData, owner: string): Promise<ShareInfo> => call('POST', '', { data, owner });
export type Synced = { data: FamilyData; owner: string; updatedAt: number };
/** owner's change: merged on the website with what relatives added; returns the merged tree */
export const updateShare = (s: ShareInfo, data: FamilyData, owner: string, removed: string[]): Promise<Synced> =>
  call('PUT', '/' + s.id, { data, owner, removed }, s.key);
/** a relative's change through the link: they may add people and change only themselves and what they added */
export async function contribute(id: string, data: FamilyData, self: string | undefined, removed: string[]): Promise<Synced> {
  let r: Response;
  try {
    r = await fetch(API + '/' + id, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', 'x-contributor': contributorId(), ...(self ? { 'x-self': self } : {}) },
      body: JSON.stringify({ data, removed }),
    });
  } catch {
    throw new CloudError('offline');
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw cloudError(j);
  return j;
}
export const stopShare = (s: ShareInfo) => call('DELETE', '/' + s.id, undefined, s.key);
export type Loaded = { id: string; data: FamilyData; owner: string; updatedAt: number; code?: string };
/** read a family tree; a family that joined another one comes back as the tree it joined (with its id) */
export async function loadShare(id: string): Promise<Loaded> {
  const r = await call('GET', '/' + id);
  return { ...r, id: r.movedTo || id };
}

// ---- Family ID: a code like VAM-7K3Q-9XPD that relatives type to join their tree to this one ----
const CODE_CHARS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
/** VAM-7K3Q-9XPD for showing */
export const showCode = (c: string) => `VAM-${c.slice(0, 4)}-${c.slice(4)}`;
/** what someone typed or pasted (with or without VAM, dashes, spaces, small letters) -> 8-letter code */
export function readCode(raw: string): string | null {
  let s = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (s.startsWith('VAM') && s.length === 11) s = s.slice(3);
  return s.length === 8 && [...s].every((ch) => CODE_CHARS.includes(ch)) ? s : null;
}
export const findByCode = (code: string): Promise<Loaded & { code: string }> => call('GET', '/code/' + code);
/** the Family ID of a saved tree (made the first time it is asked for) */
export const familyCode = async (id: string): Promise<string> => (await call('POST', '/' + id + '/code')).code;
/** the owner joined another family: point their old tree, link and Family ID there */
export const moveShare = (s: ShareInfo, to: string) => call('POST', '/' + s.id + '/move', { to }, s.key);

/** the family tree this phone joined with a Family ID; it opens on start like a family link */
const JOINED = 'vamshavali-joined';
export const getJoined = (): string | null => {
  const v = localStorage.getItem(JOINED);
  return v && /^[a-z0-9]{12}$/.test(v) ? v : null;
};
export const setJoined = (id: string | null) => (id ? localStorage.setItem(JOINED, id) : localStorage.removeItem(JOINED));

// WhatsApp numbers stay on this phone only; they are never put in the shared tree
const PHONES = 'vamshavali-phones';
export const getPhone = (id: string): string => {
  try {
    return JSON.parse(localStorage.getItem(PHONES) || '{}')[id] || '';
  } catch {
    return '';
  }
};
export const savePhone = (id: string, n: string) => {
  let all: Record<string, string> = {};
  try {
    all = JSON.parse(localStorage.getItem(PHONES) || '{}');
  } catch {
    /* start fresh */
  }
  all[id] = n;
  localStorage.setItem(PHONES, JSON.stringify(all));
};
/** digits for wa.me: a 10-digit Indian mobile gets 91 in front */
export function waNumber(raw: string): string | null {
  let d = raw.replace(/\D/g, '');
  if (d.startsWith('0')) d = d.replace(/^0+/, '');
  if (d.length === 10) d = '91' + d;
  return d.length >= 11 && d.length <= 15 ? d : null;
}

/** a random id for this phone, so a relative can change the people they added */
export function contributorId(): string {
  let id = localStorage.getItem('vamshavali-contributor') || '';
  if (!/^[a-z0-9]{16}$/.test(id)) {
    const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => chars[b % 36]).join('');
    localStorage.setItem('vamshavali-contributor', id);
  }
  return id;
}
/** who this phone is in a shared tree (chosen with "This is me") */
export const getSelf = (linkId: string) => localStorage.getItem('vamshavali-self-' + linkId) || '';
export const setSelf = (linkId: string, personId: string) => localStorage.setItem('vamshavali-self-' + linkId, personId);
/** people removed on this phone, waiting to be removed on the website too */
export const getRemoved = (linkId: string): string[] => {
  try {
    return JSON.parse(localStorage.getItem('vamshavali-removed-' + linkId) || '[]');
  } catch {
    return [];
  }
};
export const addRemoved = (linkId: string, ids: string[]) => localStorage.setItem('vamshavali-removed-' + linkId, JSON.stringify([...new Set([...getRemoved(linkId), ...ids])]));
export const clearRemoved = (linkId: string) => localStorage.removeItem('vamshavali-removed-' + linkId);
