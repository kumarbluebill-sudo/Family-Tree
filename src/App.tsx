import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LogoMark, Wordmark } from './Logo';
import { toPng } from 'html-to-image';
import type { FamilyData, Gender, Lang, Person } from './types';
import { emptyFamily } from './types';
import { addRelative, isFamilyData, makePerson, removePerson, upsertPerson, useFamily } from './store';
import type { Relation } from './store';
import { compareAge, connected, parentsOf, personalTree, siblingsOf, spousesOf } from './graph';
import type { Kin } from './kinship';
import { kinLabel, kinMap, kinMeaning } from './kinship';
import { layoutFamily } from './layout';
import type { Layout } from './layout';
import { buildScene } from './scene';
import type { TreeStyle } from './scene';
import { TreeView } from './TreeView';
import type { TreeHandle } from './TreeView';
import { PersonForm } from './PersonForm';
import { Avatar } from './Avatar';
import { ghostRel, withGhosts } from './ghosts';
import { ShareSheet } from './ShareSheet';
import { FamilyIdSheet } from './FamilyIdSheet';
import { growPairs, remap, type Pair } from './join';
import { LANGUAGES, ageOf, fmtDate, guessLang, t } from './i18n';
import type { Key } from './i18n';
import { sampleFamily } from './sample';
import type { ShareInfo } from './cloud';
import {
  CloudError,
  addRemoved,
  clearHash,
  clearRemoved,
  contribute,
  familyCode,
  getJoined,
  setJoined,
  moveShare,
  type Loaded,
  contributorId,
  createShare,
  editUrl,
  getLocalShare,
  getPhone,
  getRemoved,
  getSelf,
  loadShare,
  parseHash,
  savePhone,
  setLocalShare,
  setSelf,
  stopShare,
  updateShare,
  viewUrl,
  waNumber,
} from './cloud';

type View = 'mine' | 'all';
export type Layer = 'all' | 'back' | 'body' | 'front' | 'tree' | 'gen';
type FormState = { mode: 'edit'; id: string } | { mode: 'add'; anchor: string; rel: Relation; gender: Gender; anyGender?: boolean } | { mode: 'first' };

const FONT_BY_LANG: Record<Lang, string> = {
  en: "'Catamaran'",
  ta: "'Catamaran'",
  hi: "'Noto Sans Devanagari'",
  mr: "'Noto Sans Devanagari'",
  te: "'Noto Sans Telugu'",
  kn: "'Noto Sans Kannada'",
  ml: "'Noto Sans Malayalam'",
  bn: "'Noto Sans Bengali'",
  gu: "'Noto Sans Gujarati'",
  pa: "'Noto Sans Gurmukhi'",
  or: "'Noto Sans Oriya'",
};

export default function App() {
  const fam = useFamily();
  // a family tree opened from a family link: everyone with the link can add their family to it.
  // `data` is the tree as saved on the website; `self` is who this phone is in it.
  const [shared, setShared] = useState<{ id: string; owner: string; data: FamilyData; self?: string } | null>(null);
  const [linkState, setLinkState] = useState<'idle' | 'loading' | 'missing' | 'offline'>(() => (parseHash() || getJoined() ? 'loading' : 'idle'));
  const [share, setShareState] = useState<ShareInfo | null>(getLocalShare);
  const readOnly = false;
  const contributor = useMemo(() => contributorId(), []);
  // the owner's tree opened with the edit link: applied once this phone's storage has loaded
  const [pendingEdit, setPendingEdit] = useState<FamilyData | null>(null);
  useEffect(() => {
    if (pendingEdit && fam.data) {
      fam.setData(pendingEdit);
      lastSynced.current = pendingEdit;
      setPendingEdit(null);
      firstFit.current = true;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingEdit, fam.data]);
  const [waFor, setWaFor] = useState<{ id: string; num: string; err: string } | null>(null);
  const data = useMemo(() => (shared ? { ...shared.data, meId: shared.self && shared.data.people[shared.self] ? shared.self : shared.data.meId } : fam.data), [shared, fam.data]);
  const setData = useCallback(
    (d: FamilyData) => (shared ? setShared((s) => (s ? { ...s, data: { ...d, meId: s.data.meId } } : s)) : fam.setData(d)),
    [shared, fam],
  );
  const update = useCallback(
    (fn: (d: FamilyData) => FamilyData) =>
      shared
        ? setShared((s) => {
            if (!s) return s;
            const view = { ...s.data, meId: s.self && s.data.people[s.self] ? s.self : s.data.meId };
            return { ...s, data: { ...fn(view), meId: s.data.meId } };
          })
        : fam.update(fn),
    [shared, fam],
  );
  /** in someone else's shared tree you may change yourself and the people you added */
  const canEditP = (p: Person) => !shared || p.id === shared.self || p.by === contributor;
  const linkId = shared ? shared.id : share?.id;
  const [lang, setLang] = useState<Lang>(guessLang);
  const [style, setStyle] = useState<TreeStyle>(() => (localStorage.getItem('kudumbam-style') as TreeStyle) || 'tree');
  const [view, setView] = useState<View>('mine');
  const [focusId, setFocusId] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [layout, setLayout] = useState<(Layout & { key: string }) | null>(null);
  const [menu, setMenu] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [toast, setToast] = useState('');
  const treeRef = useRef<TreeHandle>(null);
  const restoreRef = useRef<HTMLInputElement>(null);
  const firstFit = useRef(true);

  // open a family link (#/t/id[/person] to see and add to it, #/e/id.key for the owner's other phone)
  useEffect(() => {
    // a tree this phone joined with a Family ID opens like a family link
    const joined = getJoined();
    const h = parseHash() || (joined ? { view: joined } : null);
    if (!h) return;
    const asked = 'view' in h ? h.view : h.edit.id;
    loadShare(asked)
      .then((r) => {
        // a family that joined another one: carry on in the joined tree
        const id = r.id;
        if (id !== asked) {
          if (!getSelf(id) && getSelf(asked)) setSelf(id, getSelf(asked));
          if (getJoined() === asked) setJoined(id);
          if ('view' in h && parseHash()) history.replaceState(null, '', `#/t/${id}${h.person ? '/' + h.person : ''}`);
        }
        if ('edit' in h && id !== asked) {
          // the owner's tree joined another family: this phone follows the joined tree
          setJoined(id);
          clearHash();
          location.reload();
          return;
        }
        if ('view' in h) {
          // the link opens from the point of view of the person it was sent to, or of whoever this phone said it is
          const saved = getSelf(id);
          const self = saved && r.data.people[saved] ? saved : h.person && r.data.people[h.person] ? h.person : undefined;
          if (self && !saved) setSelf(id, self);
          lastSynced.current = r.data;
          setShared({ id, owner: r.owner, data: r.data, self });
        } else {
          setPendingEdit(r.data);
          setLocalShare(h.edit);
          setShareState(h.edit);
          clearHash();
          setToast(t(lang, 'openedEdit'));
        }
        firstFit.current = true;
        setLinkState('idle');
      })
      .catch((e) => {
        if (!parseHash() && joined && !(e instanceof CloudError && e.message === 'offline')) {
          // the joined tree is gone: go back to this phone's own tree
          setJoined(null);
          setLinkState('idle');
          return;
        }
        setLinkState(e instanceof CloudError && e.message === 'offline' ? 'offline' : 'missing');
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** the tree we were in joined another family: follow it there */
  const followMove = (from: string, to: string) => {
    if (!getSelf(to) && getSelf(from)) setSelf(to, getSelf(from));
    if (shared) {
      if (parseHash()) history.replaceState(null, '', `#/t/${to}`);
      else setJoined(to);
    } else {
      setLocalShare(null);
      setJoined(to);
    }
    location.reload();
  };

  // a family link opened while the app is already open in this tab
  useEffect(() => {
    const onHash = () => parseHash() && location.reload();
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // keep this phone and the family link in step, both ways:
  // changes made here are sent a moment later (the website merges them with everyone else's),
  // and what others added is fetched when the app opens, comes back to the screen, and every 30 seconds
  const lastSynced = useRef<FamilyData | null>(null);
  const local = shared ? shared.data : share ? fam.data : null;
  const applyRemote = useCallback(
    (d: FamilyData) => {
      lastSynced.current = d;
      if (shared) setShared((s) => (s ? { ...s, data: d } : s));
      else fam.setData({ ...d, meId: fam.data?.meId && d.people[fam.data.meId] ? fam.data.meId : d.meId });
    },
    [shared, fam],
  );
  useEffect(() => {
    if (!local || !linkId || local === lastSynced.current) return;
    if (!lastSynced.current) {
      lastSynced.current = local; // first load on the owner's phone: nothing changed yet
      return;
    }
    const d = local;
    const h = setTimeout(() => {
      const removed = getRemoved(linkId);
      const req = shared
        ? contribute(linkId, d, shared.self, removed)
        : updateShare(share!, d, d.meId && d.people[d.meId] ? d.people[d.meId].name : '', removed);
      req
        .then((r) => {
          clearRemoved(linkId);
          if ((shared ? shared.data : fam.data) === d) applyRemote(r.data);
          else lastSynced.current = d;
        })
        .catch((e) => {
          if (e instanceof CloudError && e.message === 'moved' && e.to) return followMove(linkId, e.to);
          if (!shared && e instanceof CloudError && (e.message === 'not_found' || e.message === 'wrong_key')) {
            setLocalShare(null);
            setShareState(null);
          }
        });
    }, 1200);
    return () => clearTimeout(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [local, linkId]);
  useEffect(() => {
    if (!linkId) return;
    const pull = () => {
      if (document.visibilityState !== 'visible') return;
      const cur = shared ? shared.data : fam.data;
      if (cur && cur !== lastSynced.current) return; // a change of ours is about to be sent
      loadShare(linkId)
        .then((r) => {
          if (r.id !== linkId) return followMove(linkId, r.id);
          const now = shared ? shared.data : fam.data;
          if (now === cur && JSON.stringify(r.data) !== JSON.stringify(cur)) applyRemote(r.data);
        })
        .catch(() => {});
    };
    if (!shared) pull();
    const timer = setInterval(pull, 30000);
    document.addEventListener('visibilitychange', pull);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', pull);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkId, shared?.self]);

  const makeLink = useCallback(async () => {
    if (!fam.data || shared) return '';
    const d = fam.data;
    const owner = d.meId && d.people[d.meId] ? d.people[d.meId].name : '';
    try {
      const s = await createShare(d, owner);
      setLocalShare(s);
      setShareState(s);
      lastSynced.current = d;
      return viewUrl(s.id);
    } catch (e) {
      const m = e instanceof CloudError ? e.message : '';
      throw new Error(t(lang, m === 'too_big' ? 'tooBig' : 'linkOffline'));
    }
  }, [fam.data, shared, lang]);

  const endLink = useCallback(async () => {
    if (!share) return;
    try {
      await stopShare(share);
    } catch {
      /* already gone */
    }
    setLocalShare(null);
    setShareState(null);
  }, [share]);

  // ---------- Family ID ----------
  const [familySheet, setFamilySheet] = useState<false | 'id' | 'join'>(false);
  const [sharedCode, setSharedCode] = useState<string | null>(null);
  const getFamilyCode = useCallback(async () => {
    try {
      if (shared) {
        const c = await familyCode(shared.id);
        setSharedCode(c);
        return c;
      }
      let s = share;
      if (!s) {
        await makeLink();
        s = getLocalShare();
      }
      if (!s) throw new Error(t(lang, 'linkOffline'));
      if (s.code) return s.code;
      const c = await familyCode(s.id);
      const n = { ...s, code: c };
      setLocalShare(n);
      setShareState(n);
      return c;
    } catch (e) {
      if (e instanceof CloudError) throw new Error(t(lang, 'linkOffline'));
      throw e;
    }
  }, [shared, share, makeLink, lang]);

  /** join this phone's tree to the family found with a Family ID */
  const joinFamily = async (found: Loaded, pairs: Pair[]) => {
    const mine = fam.data;
    let merged = found.data;
    let self = getSelf(found.id) || undefined;
    if (mine && Object.values(mine.people).some((p) => !p.placeholder)) {
      const d = remap(mine, growPairs(mine, found.data, pairs));
      self = d.meId;
      const r = await contribute(found.id, d, self, []);
      merged = r.data;
      // our own family link and Family ID now lead to the joined tree
      if (share) {
        try {
          await moveShare(share, found.id);
        } catch {
          /* the old link simply stays as it was */
        }
        setLocalShare(null);
        setShareState(null);
      }
      // keep a copy on this phone too
      fam.setData({ ...merged, meId: self && merged.people[self] ? self : merged.meId });
    }
    if (self) setSelf(found.id, self);
    setJoined(found.id);
    lastSynced.current = merged;
    setShared({ id: found.id, owner: found.owner, data: merged, self: self && merged.people[self] ? self : undefined });
    setFocusId(null);
    setSelected(null);
    firstFit.current = true;
  };

  const sendToWhatsApp = async (personId: string, raw: string) => {
    const num = waNumber(raw);
    if (!num) return setWaFor((w) => (w ? { ...w, err: t(lang, 'badNumber') } : w));
    savePhone(personId, raw);
    const p = data!.people[personId];
    const sender = meId ? data!.people[meId].name : '';
    // open the window now (phones block windows opened after a wait), then point it at WhatsApp
    const win = window.open('', '_blank');
    try {
      const id = shared ? shared.id : share ? share.id : (await makeLink(), getLocalShare()!.id);
      const text = `${t(lang, 'waMessage', { name: p.name, owner: sender })}\n${viewUrl(id, personId)}`;
      const url = `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
      if (win) win.location.href = url;
      else location.href = url;
      setWaFor(null);
    } catch (e) {
      win?.close();
      setWaFor((w) => (w ? { ...w, err: (e as Error).message } : w));
    }
  };

  const makeMine = () => {
    if (!shared) return;
    const mine = fam.data;
    if (mine && Object.keys(mine.people).length && !confirm(t(lang, 'makeMineConfirm'))) return;
    fam.setData(structuredClone({ ...shared.data, meId: data?.meId }));
    // the copy is a new tree: it is not linked to the family link
    setLocalShare(null);
    setShareState(null);
    setShared(null);
    setJoined(null);
    lastSynced.current = null;
    clearHash();
    setFocusId(null);
    setSelected(null);
    firstFit.current = true;
    setToast(t(lang, 'madeMine'));
  };

  useEffect(() => {
    localStorage.setItem('kudumbam-lang', lang);
    document.documentElement.lang = lang;
    document.documentElement.style.setProperty('--script-font', FONT_BY_LANG[lang]);
  }, [lang]);
  useEffect(() => localStorage.setItem('kudumbam-style', style), [style]);

  const meId = data?.meId && data.people[data.meId] ? data.meId : null;
  const focus = focusId && data?.people[focusId] ? focusId : meId;

  // empty "+ seats" for a missing father, mother, spouse or child, in the person's own tree
  const viewData = useMemo(() => (data && focus && view === 'mine' && !readOnly ? withGhosts(data, focus) : data), [data, focus, view, readOnly]);

  const visible = useMemo(() => {
    if (!viewData || !focus) return new Set<string>();
    return view === 'all' ? connected(viewData, meId || focus) : personalTree(viewData, focus);
  }, [viewData, focus, meId, view]);

  const kin = useMemo(() => (data && focus ? kinMap(data, focus) : new Map<string, Kin>()), [data, focus]);

  const viewKey = `${view}|${focus}|${style}`;
  useEffect(() => {
    if (!viewData || !visible.size) return setLayout(null);
    let live = true;
    layoutFamily(viewData, visible).then((l) => live && setLayout({ ...l, key: viewKey }));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewData, visible, style]);

  const scene = useMemo(() => (layout ? buildScene(layout, style) : null), [layout, style]);

  // when the view switches, show the whole tree on every screen size
  const lastKey = useRef('');
  useEffect(() => {
    if (!layout || !scene) return;
    if (lastKey.current !== layout.key || firstFit.current) {
      lastKey.current = layout.key;
      firstFit.current = false;
      requestAnimationFrame(() => {
        // always open on the whole tree, fitted to the screen
        treeRef.current?.fit();
      });
    }
  }, [layout, scene, focus]);

  useEffect(() => {
    if (!toast) return;
    const h = setTimeout(() => setToast(''), 3200);
    return () => clearTimeout(h);
  }, [toast]);

  const render = useCallback(async (pixelRatio: number, layer: Layer = 'all', rowTops: number[] = []) => {
    const el = treeRef.current?.sheet();
    if (!el) throw new Error('no tree');
    // the empty "+" seats are for editing only, so they stay out of the picture.
    // For the video the tree look is also rendered as three layers: sky, tree, ground.
    const has = (node: HTMLElement, c: string) => node instanceof Element && node.classList?.contains(c);
    const skip: Record<Layer, string[]> = {
      all: [],
      back: ['sway', 'front', 'sheet-foot', 'flock', 'falling', 'brand-x'],
      body: ['back', 'front', 'sheet-head', 'sheet-foot', 'brand-x'],
      front: ['back', 'sway', 'sheet-head', 'falling', 'brand-x'],
      // the tree alone, and one generation of people alone, for the video's opening
      tree: ['back', 'front', 'sheet-head', 'sheet-foot', 'brand-x', 'person'],
      gen: ['back', 'front', 'sheet-head', 'sheet-foot', 'brand-x', 'body'],
    };
    const inRow = (node: HTMLElement) =>
      layer !== 'gen' || !has(node, 'person') || rowTops.includes(Math.round(parseFloat(node.style.top)));
    const filter = (node: HTMLElement) => !has(node, 'ghost') && !skip[layer].some((c) => has(node, c)) && inRow(node);
    const clear = layer !== 'all' && layer !== 'back';
    el.classList.add('exporting');
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    try {
      return await toPng(el, {
        pixelRatio,
        backgroundColor: clear ? undefined : '#fafaf5',
        style: clear ? { transform: 'none', background: 'transparent', boxShadow: 'none' } : { transform: 'none' },
        cacheBust: false,
        filter,
      });
    } finally {
      el.classList.remove('exporting');
    }
  }, []);

  if (linkState !== 'idle') {
    return (
      <div className="start link-state">
        <div className="start-top">
          <Brand lang={lang} />
          {null}
        </div>
        <main className="link-msg">
          <HeroTree />
          <p>{t(lang, linkState === 'loading' ? 'loadingTree' : linkState === 'offline' ? 'linkOffline' : 'linkMissing')}</p>
          {linkState !== 'loading' && (
            <button
              className="btn primary"
              type="button"
              onClick={() => {
                if (linkState === 'offline') location.reload();
                else {
                  clearHash();
                  setLinkState('idle');
                }
              }}
            >
              {linkState === 'offline' ? '↻' : t(lang, 'myTree')}
            </button>
          )}
        </main>
      </div>
    );
  }
  if (!data) return <div className="boot" />;

  const people = data.people;
  const sel = selected ? people[selected] : null;
  const meName = meId ? people[meId].name : '';
  const focusName = focus ? people[focus].name : '';
  const title = t(lang, 'familyOf', { name: view === 'all' ? meName : focusName });
  const fileBase = `${(view === 'all' ? meName : focusName) || 'family'}-family-tree`.replace(/\s+/g, '-');

  const saveForm = (vals: Partial<Person> & { name: string; gender: Gender }) => {
    if (!form) return;
    if (form.mode === 'edit') {
      update((d) => upsertPerson(d, { ...d.people[form.id], ...vals }));
    } else if (form.mode === 'first') {
      const p = makePerson(vals);
      // no panel here: the empty "+" seats around the new person show what to add next
      setData({ ...emptyFamily(), meId: p.id, people: { [p.id]: p } });
    } else {
      const p = makePerson(shared ? { ...vals, by: contributor } : vals);
      const rel: Relation = form.rel === 'son' || form.rel === 'daughter' ? (vals.gender === 'male' ? 'son' : 'daughter') : form.rel;
      update((d) => addRelative(d, form.anchor, rel, p));
      setToast(t(lang, 'added', { name: p.name }));
    }
    setForm(null);
  };

  const onGhost = (id: string) => {
    if (!focus) return;
    const rel = ghostRel(id);
    const g = viewData!.people[id].gender;
    setSelected(null);
    if (rel === 'child') setForm({ mode: 'add', anchor: focus, rel: 'son', gender: 'male', anyGender: true });
    else setForm({ mode: 'add', anchor: focus, rel: rel === 'spouse' ? 'spouse' : rel, gender: g });
  };

  const downloadPicture = async () => {
    setMenu(false);
    const url = await render(2);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${fileBase}.png`;
    a.click();
    setToast(t(lang, 'savedPicture'));
  };

  const saveBackup = () => {
    setMenu(false);
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `family-tree-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  };

  const restore = async (f: File) => {
    try {
      const v = JSON.parse(await f.text());
      if (!isFamilyData(v)) throw new Error('bad');
      setData(v as FamilyData);
      setFocusId(null);
      setSelected(null);
      firstFit.current = true;
      setToast(t(lang, 'restored'));
    } catch {
      setToast(t(lang, 'badFile'));
    }
  };

  const langPicker = (
    <label className="lang-pick">
      <span className="sr">{t(lang, 'language')}</span>
      <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <circle cx="10" cy="10" r="8" />
        <path d="M2 10h16M10 2c2.5 2.2 3.6 5 3.6 8s-1.1 5.8-3.6 8c-2.5-2.2-3.6-5-3.6-8S7.5 4.2 10 2z" />
      </svg>
      <select value={lang} onChange={(e) => setLang(e.target.value as Lang)} aria-label={t(lang, 'language')}>
        {LANGUAGES.map((l) => (
          <option key={l.code} value={l.code}>
            {l.name}
          </option>
        ))}
      </select>
    </label>
  );

  // ---------- empty state ----------
  if (!meId) {
    return (
      <div className="start">
        <div className="start-top">
          <Brand lang={lang} />
          {langPicker}
        </div>
        <main className="start-main">
          <HeroTree />
          <div className="start-copy">
            <h1>{t(lang, 'startTitle')}</h1>
            <p>{t(lang, 'startBody')}</p>
            <div className="start-actions">
              <button className="btn primary big" type="button" onClick={() => setForm({ mode: 'first' })}>
                {t(lang, 'addMyself')}
              </button>
              <button
                className="btn big"
                type="button"
                onClick={() => {
                  setData(sampleFamily());
                  firstFit.current = true;
                }}
              >
                {t(lang, 'trySample')}
              </button>
              <button className="btn big" type="button" onClick={() => setFamilySheet('join')}>
                {t(lang, 'joinWithId')}
              </button>
              <button className="btn quiet" type="button" onClick={() => restoreRef.current?.click()}>
                {t(lang, 'restore')}
              </button>
            </div>
          </div>
        </main>
        <input ref={restoreRef} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && restore(e.target.files[0])} />
        {form && <PersonForm lang={lang} heading={t(lang, 'addMyself')} initial={{}} onSave={saveForm} onCancel={() => setForm(null)} />}
      {familySheet && (
        <FamilyIdSheet
          lang={lang}
          code={shared ? sharedCode : share?.code || null}
          autoGet={!!(shared || share)}
          onGetCode={getFamilyCode}
          url={shared ? viewUrl(shared.id) : share ? viewUrl(share.id) : null}
          mine={shared ? null : fam.data || emptyFamily()}
          ownId={share?.id}
          onJoin={joinFamily}
          onToast={setToast}
          onClose={() => setFamilySheet(false)}
          startJoin={familySheet === 'join'}
        />
      )}
        {toast && <div className="toast">{toast}</div>}
      </div>
    );
  }

  // ---------- relative buttons for the selected person ----------
  const relButtons: { rel: Relation; gender: Gender; key: Key }[] = [];
  if (sel) {
    const ps = parentsOf(data, sel.id);
    if (!ps.some((p) => people[p].gender === 'male')) relButtons.push({ rel: 'father', gender: 'male', key: 'father' });
    if (!ps.some((p) => people[p].gender === 'female')) relButtons.push({ rel: 'mother', gender: 'female', key: 'mother' });
    if (!spousesOf(data, sel.id).length)
      relButtons.push(sel.gender === 'male' ? { rel: 'spouse', gender: 'female', key: 'wife' } : { rel: 'spouse', gender: 'male', key: 'husband' });
    relButtons.push({ rel: 'son', gender: 'male', key: 'son' }, { rel: 'daughter', gender: 'female', key: 'daughter' });
    relButtons.push({ rel: 'brother', gender: 'male', key: 'brother' }, { rel: 'sister', gender: 'female', key: 'sister' });
  }
  const selKin = sel && sel.id !== focus ? kin.get(sel.id) : undefined;
  const needsAgeTip =
    !!sel &&
    [...siblingsOf(data, sel.id), ...parentsOf(data, sel.id).flatMap((p) => siblingsOf(data, p))].some((s) => s !== sel.id && compareAge(data, s, sel.id) === 0);

  return (
    <div className="app">
      <header className="bar">
        <Brand lang={lang} />
        <div className="views" role="tablist">
          <button role="tab" aria-selected={view === 'mine'} className={view === 'mine' ? 'on' : ''} onClick={() => setView('mine')} type="button">
            {focus === meId ? t(lang, 'myTree') : t(lang, 'theirTree', { name: focusName })}
          </button>
          <button role="tab" aria-selected={view === 'all'} className={view === 'all' ? 'on' : ''} onClick={() => setView('all')} type="button">
            {t(lang, 'wholeFamily')}
          </button>
        </div>
        <div className="bar-actions">
          <div className="style-toggle" role="group" aria-label={t(lang, 'styleTree') + ' / ' + t(lang, 'styleChart')}>
            <button type="button" className={style === 'tree' ? 'on' : ''} aria-pressed={style === 'tree'} onClick={() => setStyle('tree')} title={t(lang, 'styleTree')}>
              <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
                <circle cx="10" cy="7" r="6" fill="currentColor" opacity=".85" />
                <rect x="8.8" y="11" width="2.4" height="8" rx="1" fill="currentColor" />
              </svg>
              <span>{t(lang, 'styleTree')}</span>
            </button>
            <button type="button" className={style === 'chart' ? 'on' : ''} aria-pressed={style === 'chart'} onClick={() => setStyle('chart')} title={t(lang, 'styleChart')}>
              <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <rect x="7" y="1.5" width="6" height="4.5" rx="1" />
                <rect x="1.5" y="14" width="6" height="4.5" rx="1" />
                <rect x="12.5" y="14" width="6" height="4.5" rx="1" />
                <path d="M10 6v4M4.5 14v-4h11v4" />
              </svg>
              <span>{t(lang, 'styleChart')}</span>
            </button>
          </div>
          <button className="btn hide-phone" type="button" onClick={downloadPicture}>
            {t(lang, 'download')}
          </button>
          <button className="btn primary" type="button" onClick={() => (setMenu(false), setSharing(true))}>
            {t(lang, 'share')}
          </button>
          {langPicker}
          <div className="menu-wrap">
            <button className="btn icon" type="button" aria-label={t(lang, 'more')} aria-expanded={menu} onClick={() => setMenu(!menu)}>
              <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
                <circle cx="3" cy="9" r="1.8" />
                <circle cx="9" cy="9" r="1.8" />
                <circle cx="15" cy="9" r="1.8" />
              </svg>
            </button>
            {menu && (
              <div className="menu" role="menu">
                <button role="menuitem" type="button" onClick={() => (setMenu(false), setFamilySheet('id'))}>
                  {t(lang, 'familyId')}
                </button>
                <button role="menuitem" type="button" onClick={downloadPicture}>
                  {t(lang, 'download')}
                </button>
                {!shared && (
                  <>
                <button role="menuitem" type="button" onClick={saveBackup}>
                  {t(lang, 'backup')}
                </button>
                <button role="menuitem" type="button" onClick={() => (setMenu(false), restoreRef.current?.click())}>
                  {t(lang, 'restore')}
                </button>
                <button
                  role="menuitem"
                  type="button"
                  className="danger"
                  onClick={() => {
                    setMenu(false);
                    if (confirm(t(lang, 'startOverConfirm'))) {
                      setData(emptyFamily());
                      setFocusId(null);
                      setSelected(null);
                    }
                  }}
                >
                  {t(lang, 'startOver')}
                </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </header>
      {shared && (
        <div className="viewer-bar" role="status">
          <span>{t(lang, 'contribBar', { name: shared.owner || meName })}</span>
          <button className="btn quiet" type="button" onClick={makeMine}>
            {t(lang, 'makeMine')}
          </button>
        </div>
      )}

      <main className="canvas-wrap">
        {scene && (
          <TreeView
            ref={treeRef}
            data={viewData!}
            onGhost={onGhost}
            scene={scene}
            lang={lang}
            kin={kin}
            focusId={focus!}
            selectedId={selected}
            title={title}
            onSelect={(id) => {
              setSelected(id);
              setMenu(false);
              if (id) requestAnimationFrame(() => treeRef.current?.ensureVisible(id));
            }}
          />
        )}
        <div className="zoom">
          <button type="button" className="btn icon" aria-label={t(lang, 'zoomIn')} onClick={() => treeRef.current?.zoomBy(1.25)}>
            +
          </button>
          <button type="button" className="btn icon" aria-label={t(lang, 'zoomOut')} onClick={() => treeRef.current?.zoomBy(0.8)}>
            −
          </button>
          <button type="button" className="btn icon" aria-label={t(lang, 'fit')} title={t(lang, 'fit')} onClick={() => treeRef.current?.fit()}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="M1 5V1h4M11 1h4v4M15 11v4h-4M5 15H1v-4" />
            </svg>
          </button>
        </div>

        {sel && (
          <aside className="panel" aria-label={sel.name}>
            <button className="close" type="button" aria-label={t(lang, 'close')} onClick={() => setSelected(null)}>
              ×
            </button>
            <div className="panel-head">
              <span className={'medal big ' + sel.gender + (sel.late || sel.dod ? ' late' : '')}>
                {sel.photo ? <img src={sel.photo} alt="" /> : sel.placeholder ? <span className="initials">+</span> : <Avatar gender={sel.gender} />}
              </span>
              <div>
                <h3>{sel.placeholder ? t(lang, 'addName') : sel.name}</h3>
                {selKin && (
                  <p className="panel-kin">
                    <strong>{kinLabel(selKin, lang)}</strong>
                    {(lang !== 'en' || kinMeaning(selKin) !== kinLabel(selKin, lang)) && <span> {kinMeaning(selKin)}</span>}
                  </p>
                )}
                <p className="panel-meta">
                  {sel.dob && (
                    <>
                      {fmtDate(lang, sel.dob)}
                      {ageOf(sel.dob) !== null && !sel.late && !sel.dod && <> · {t(lang, 'years', { n: ageOf(sel.dob)! })}</>}
                    </>
                  )}
                  {sel.dod && <> – {fmtDate(lang, sel.dod)}</>}
                  {sel.place && <span className="place">{sel.place}</span>}
                </p>
              </div>
            </div>
            <div className="panel-actions">
              {canEditP(sel) && (
                <button className="btn" type="button" onClick={() => setForm({ mode: 'edit', id: sel.id })}>
                  {t(lang, 'edit')}
                </button>
              )}
              {sel.id !== focus && !sel.placeholder && (
                <button
                  className="btn"
                  type="button"
                  onClick={() => {
                    setFocusId(sel.id);
                    setView('mine');
                  }}
                >
                  {t(lang, 'showTree', { name: sel.name })}
                </button>
              )}
              {focus !== meId && sel.id === focus && (
                <button className="btn" type="button" onClick={() => setFocusId(null)}>
                  {t(lang, 'myTree')}
                </button>
              )}
              {sel.id !== meId && !sel.placeholder && (
                <button
                  className="btn quiet"
                  type="button"
                  onClick={() => {
                    if (shared) {
                      setSelf(shared.id, sel.id);
                      setShared({ ...shared, self: sel.id });
                      setFocusId(null);
                    } else update((d) => ({ ...d, meId: sel.id }));
                  }}
                >
                  {t(lang, 'thisIsMe')}
                </button>
              )}
            </div>
            {!readOnly && !sel.placeholder && sel.id !== meId && !sel.late && !sel.dod && (
              <div className="wa-send">
                {waFor?.id === sel.id ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      sendToWhatsApp(sel.id, waFor.num);
                    }}
                  >
                    <label className="field">
                      <span>{t(lang, 'waNumberLabel')}</span>
                      <input type="tel" inputMode="tel" autoFocus placeholder="98765 43210" value={waFor.num} onChange={(e) => setWaFor({ ...waFor, num: e.target.value, err: '' })} />
                    </label>
                    {waFor.err && <em className="err">{waFor.err}</em>}
                    <div className="share-row">
                      <button type="submit" className="app-btn wa">
                        {t(lang, 'sendWhatsApp')}
                      </button>
                      <button type="button" className="btn quiet" onClick={() => setWaFor(null)}>
                        {t(lang, 'cancel')}
                      </button>
                    </div>
                  </form>
                ) : (
                  <button type="button" className="app-btn wa" onClick={() => setWaFor({ id: sel.id, num: getPhone(sel.id), err: '' })}>
                    {t(lang, 'sendTheirTree', { name: sel.name })}
                  </button>
                )}
              </div>
            )}
            {!readOnly && <h4>{t(lang, 'addRelative')}</h4>}
            {!readOnly && <div className="rel-grid">
              {relButtons.map((b) => (
                <button key={b.key} type="button" className={'rel ' + b.gender} onClick={() => setForm({ mode: 'add', anchor: sel.id, rel: b.rel, gender: b.gender })}>
                  <span className="rel-ico" aria-hidden="true">
                    <Avatar gender={b.gender} />
                    <b>+</b>
                  </span>
                  {t(lang, b.key)}
                </button>
              ))}
            </div>}
            {needsAgeTip && !readOnly && <p className="tip">{t(lang, 'ageTip')}</p>}
            {sel.id !== meId && (!shared || sel.by === contributor) && (
              <button
                type="button"
                className="btn danger-link"
                onClick={() => {
                  if (confirm(t(lang, 'removeConfirm', { name: sel.name || t(lang, 'addName') }))) {
                    if (linkId) addRemoved(linkId, [sel.id]);
                    update((d) => removePerson(d, sel.id));
                    setSelected(null);
                    if (focusId === sel.id) setFocusId(null);
                  }
                }}
              >
                {t(lang, 'remove')}
              </button>
            )}
          </aside>
        )}
      </main>

      <input ref={restoreRef} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && restore(e.target.files[0])} />

      {form && (
        <PersonForm
          lang={lang}
          heading={
            form.mode === 'edit'
              ? t(lang, 'editPerson')
              : form.mode === 'add'
                ? form.anyGender
                  ? `${t(lang, 'son')} / ${t(lang, 'daughter')}`
                  : t(lang, form.rel === 'spouse' ? (form.gender === 'male' ? 'husband' : 'wife') : form.rel)
                : t(lang, 'addMyself')
          }
          initial={form.mode === 'edit' ? people[form.id] : form.mode === 'add' ? { gender: form.gender } : {}}
          lockGender={form.mode === 'add' && !form.anyGender}
          anchor={form.mode === 'add' ? people[form.anchor] : undefined}
          onSave={saveForm}
          onCancel={() => setForm(null)}
        />
      )}
      {sharing && scene && (
        <ShareSheet
          lang={lang}
          title={title}
          fileBase={fileBase}
          scene={scene}
          names={Object.fromEntries(Object.values(people).map((p) => [p.id, p.placeholder ? '' : p.name]))}
          fontFamily={`${FONT_BY_LANG[lang]}, 'Catamaran', sans-serif`}
          render={render}
          link={
            shared
              ? { url: viewUrl(shared.id), canCreate: false }
              : { url: share ? viewUrl(share.id) : null, editUrl: share ? editUrl(share) : undefined, canCreate: true, onCreate: makeLink, onStop: endLink }
          }
          onToast={setToast}
          onClose={() => setSharing(false)}
        />
      )}
      {familySheet && (
        <FamilyIdSheet
          lang={lang}
          code={shared ? sharedCode : share?.code || null}
          autoGet={!!(shared || share)}
          onGetCode={getFamilyCode}
          url={shared ? viewUrl(shared.id) : share ? viewUrl(share.id) : null}
          mine={shared ? null : fam.data || emptyFamily()}
          ownId={share?.id}
          onJoin={joinFamily}
          onToast={setToast}
          onClose={() => setFamilySheet(false)}
          startJoin={familySheet === 'join'}
        />
      )}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

function Brand({ lang }: { lang: Lang }) {
  return (
    <div className="brand">
      {/* the banyan with VAMSHAVALI written under it */}
      <span className="brand-stack">
        <LogoMark size={38} />
        <Wordmark />
      </span>
      <div>
        <span>{t(lang, 'appSub')}</span>
      </div>
    </div>
  );
}

function HeroTree() {
  // the start screen's illustrated tree with empty photo frames waiting to be filled
  const spots: [number, number, string][] = [
    [160, 120, '#c8385c'], [250, 92, '#2f6b4f'], [340, 120, '#c8385c'],
    [115, 200, '#2f6b4f'], [205, 185, '#e0a526'], [295, 185, '#2f6b4f'], [385, 200, '#c8385c'],
    [180, 268, '#2f6b4f'], [320, 268, '#c8385c'],
  ];
  return (
    <svg className="hero" viewBox="0 0 500 470" aria-hidden="true">
      <defs>
        <linearGradient id="hbark" x1="0" x2="1">
          <stop offset="0" stopColor="#4a2e17" />
          <stop offset=".5" stopColor="#7a4d29" />
          <stop offset="1" stopColor="#4a2e17" />
        </linearGradient>
      </defs>
      <circle cx="420" cy="70" r="34" fill="#f3c04f" />
      <path d="M40,420 Q250,360 460,420 L460,470 L40,470Z" fill="#7fb35a" />
      <path d="M215,425 C225,380 232,350 236,300 L264,300 C268,350 275,380 285,425 Z" fill="url(#hbark)" />
      <path d="M250,310 C250,270 180,280 180,268 M250,310 C250,270 320,280 320,268 M250,305 C240,240 205,200 205,185 M250,305 C262,240 295,200 295,185" stroke="#5b391d" strokeWidth="10" fill="none" strokeLinecap="round" />
      {[
        [250, 170, 150], [150, 190, 95], [350, 190, 95], [200, 110, 90], [300, 110, 90], [250, 245, 110],
      ].map(([x, y, r], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill={['#5f9f47', '#4f8f3e', '#6aaa50'][i % 3]} opacity={0.55} />
      ))}
      {spots.map(([x, y, c], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r="27" fill="#fffdf6" stroke={c} strokeWidth="5" />
          <circle cx={x} cy={y - 5} r="8" fill={c} opacity=".35" />
          <path d={`M${x - 13},${y + 15} q13,-16 26,0`} fill={c} opacity=".35" />
        </g>
      ))}
    </svg>
  );
}
