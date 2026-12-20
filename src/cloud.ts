// Family links: the tree is saved on the website so anyone with the view link can open it.
// The owner's phone keeps a secret edit key; every change is saved to the link automatically.
import type { FamilyData } from './types';

export type ShareInfo = { id: string; key: string };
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

export class CloudError extends Error {}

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
  if (!r.ok) throw new CloudError(j.error || 'failed');
  return j;
}

export const createShare = (data: FamilyData, owner: string): Promise<ShareInfo> => call('POST', '', { data, owner });
export const updateShare = (s: ShareInfo, data: FamilyData, owner: string) => call('PUT', '/' + s.id, { data, owner }, s.key);
export const stopShare = (s: ShareInfo) => call('DELETE', '/' + s.id, undefined, s.key);
export const loadShare = (id: string): Promise<{ data: FamilyData; owner: string; updatedAt: number }> => call('GET', '/' + id);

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
