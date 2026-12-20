// Super admin: only for the owner of Vamshavali. The website checks the key against the secret the
// owner set in the hosting settings (VAMSHAVALI_ADMIN_KEY, on Vercel or Netlify); the key is kept only in this browser tab.
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FamilyData } from './types';
import { showCode } from './cloud';

type Row = { id: string; owner: string; people: number; photos: number; contributors: number; code: string; blocked: boolean; movedTo: string; createdAt: number; updatedAt: number };
type Detail = { id: string; data: FamilyData; owner: string; code: string; blocked: boolean };

const KEY = 'vamshavali-admin';
const API = './api/tree/admin/';
const when = (t: number) => (t ? new Date(t).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');

const ERR: Record<string, string> = {
  admin_not_set: 'Admin key இன்னும் வைக்கல. Vercel → vamshavali project → Settings → Environment Variables-ல VAMSHAVALI_ADMIN_KEY சேர்த்து, மறுபடி deploy பண்ணுங்க.',
  storage_not_connected: 'Storage இன்னும் இணைக்கல. Vercel → vamshavali project-ல Upstash Redis இணைச்சிருக்கணும் (Production-க்கும்), அப்புறம் Redeploy.',
  wrong_admin_key: 'Key தவறு. / Wrong key.',
  locked: 'பல தவறான முயற்சிகள். 15 நிமிடம் கழித்து முயற்சி செய்யுங்கள். / Too many wrong tries, wait 15 minutes.',
  offline: 'Internet கிடைக்கவில்லை. / No internet.',
};

export default function AdminPage() {
  const [key, setKey] = useState(() => sessionStorage.getItem(KEY) || '');
  const [typed, setTyped] = useState('');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<Detail | null>(null);

  const call = useCallback(
    async (path: string, body?: unknown, k = key) => {
      let r: Response;
      try {
        r = await fetch(API + path, {
          method: body ? 'POST' : 'GET',
          headers: { 'x-admin-key': k, ...(body ? { 'content-type': 'application/json' } : {}) },
          body: body ? JSON.stringify(body) : undefined,
        });
      } catch {
        throw new Error('offline');
      }
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error((j.error || 'failed') + (Array.isArray(j.seen) ? '|' + j.seen.join(', ') : ''));
      return j;
    },
    [key],
  );

  const load = useCallback(
    async (k = key) => {
      setBusy(true);
      setErr('');
      try {
        const j = await call('list', undefined, k);
        setRows(j.trees);
        sessionStorage.setItem(KEY, k);
        setKey(k);
      } catch (e) {
        const [m, seen] = (e as Error).message.split('|');
        setErr((ERR[m] || m) + (m === 'storage_not_connected' ? ' Settings-ல தெரியும் பெயர்கள்: ' + (seen || 'எதுவும் இல்லை') : ''));
        if (m === 'wrong_admin_key' || m === 'admin_not_set') {
          sessionStorage.removeItem(KEY);
          setKey('');
          setRows(null);
        }
      } finally {
        setBusy(false);
      }
    },
    [call, key],
  );

  useEffect(() => {
    if (key) load(key);
    document.title = 'Vamshavali admin';
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase().replace(/[^a-z0-9\u0080-\uffff ]/g, '');
    if (!rows) return [];
    if (!s) return rows;
    return rows.filter((r) => r.owner.toLowerCase().includes(s) || r.code.toLowerCase().includes(s.replace(/^vam/, '').replace(/ /g, '')) || r.id.includes(s));
  }, [rows, q]);

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setErr('');
    try {
      await fn();
      await load();
    } catch (e) {
      const m = (e as Error).message;
      setErr(ERR[m] || m);
    } finally {
      setBusy(false);
    }
  };
  const openTree = (id: string) =>
    act(async () => {
      setOpen(await call('tree?id=' + id));
    });

  if (!key || !rows) {
    return (
      <div className="admin">
        <h1>Vamshavali · Super admin</h1>
        <form
          className="admin-login"
          onSubmit={(e) => {
            e.preventDefault();
            if (typed.trim()) load(typed.trim());
          }}
        >
          <label>
            Admin key
            <input type="password" autoComplete="current-password" value={typed} onChange={(e) => setTyped(e.target.value)} />
          </label>
          <button className="btn primary" type="submit" disabled={busy || !typed.trim()}>
            {busy ? '…' : 'திற / Open'}
          </button>
        </form>
        {err && <p className="err">{err}</p>}
      </div>
    );
  }

  const totalPeople = rows.reduce((n, r) => n + r.people, 0);
  return (
    <div className="admin">
      <header className="admin-head">
        <h1>Vamshavali · Super admin</h1>
        <button
          className="btn quiet"
          type="button"
          onClick={() => {
            sessionStorage.removeItem(KEY);
            setKey('');
            setRows(null);
            setTyped('');
          }}
        >
          Log out
        </button>
      </header>
      <div className="admin-stats">
        <div>
          <b>{rows.length}</b> குடும்ப மரங்கள் / trees
        </div>
        <div>
          <b>{totalPeople}</b> பேர் / people
        </div>
        <div>
          <b>{rows.filter((r) => r.blocked).length}</b> blocked
        </div>
      </div>
      <input className="admin-search" placeholder="தேடு: பெயர் அல்லது குடும்ப ID / Search" value={q} onChange={(e) => setQ(e.target.value)} />
      {err && <p className="err">{err}</p>}
      <ul className="admin-list">
        {shown.map((r) => (
          <li key={r.id} className={r.blocked ? 'blocked' : r.movedTo ? 'moved' : ''}>
            <div className="admin-row-main">
              <b>{r.owner || '—'}</b>
              <span>
                {r.people} பேர் · {r.photos} photos · {r.contributors} relatives
              </span>
              <span>
                {r.code ? showCode(r.code) : 'no ID'} · {when(r.updatedAt)}
                {r.blocked ? ' · BLOCKED' : ''}
                {r.movedTo ? ' · joined another tree' : ''}
              </span>
            </div>
            <div className="admin-actions">
              <button className="btn" type="button" disabled={busy} onClick={() => openTree(r.id)}>
                பார் / View
              </button>
              <button className="btn" type="button" disabled={busy} onClick={() => act(() => call('block', { id: r.id, blocked: !r.blocked }))}>
                {r.blocked ? 'Unblock' : 'Block'}
              </button>
              <button
                className="btn danger-link"
                type="button"
                disabled={busy}
                onClick={() => confirm(`"${r.owner || r.id}" மரத்தை நிரந்தரமாக நீக்கவா? / Delete for good?`) && act(() => call('delete', { id: r.id }))}
              >
                Delete
              </button>
            </div>
          </li>
        ))}
      </ul>
      {open && (
        <div className="modal-back" onClick={() => setOpen(null)}>
          <div className="modal admin-tree" onClick={(e) => e.stopPropagation()} role="dialog">
            <button className="close" type="button" aria-label="Close" onClick={() => setOpen(null)}>
              ×
            </button>
            <h3>
              {open.owner || '—'} {open.code ? `· ${showCode(open.code)}` : ''}
            </h3>
            {!open.blocked && (
              <p>
                <a href={`./#/t/${open.id}`} target="_blank" rel="noopener">
                  மரத்தைத் திற / Open the tree
                </a>
              </p>
            )}
            <ul className="admin-people">
              {Object.values(open.data.people)
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((p) => (
                  <li key={p.id}>
                    {p.photo ? <img src={p.photo} alt="" /> : <span className="admin-nophoto" />}
                    <span>
                      <b>{p.name || '—'}</b>
                      <small>
                        {p.dob ? p.dob.slice(0, 4) : ''} {p.by ? '· added by a relative' : ''} {p.id === open.data.meId ? '· owner' : ''}
                      </small>
                    </span>
                    <button
                      className="btn quiet danger-link"
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        confirm(`"${p.name}" நீக்கவா? / Remove?`) &&
                        act(async () => {
                          await call('remove-person', { id: open.id, person: p.id });
                          setOpen(await call('tree?id=' + open.id));
                        })
                      }
                    >
                      Remove
                    </button>
                  </li>
                ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
