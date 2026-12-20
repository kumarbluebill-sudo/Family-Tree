import { useEffect, useMemo, useState } from 'react';
import type { FamilyData, Lang } from './types';
import { t } from './i18n';
import { CloudError, findByCode, readCode, showCode, type Loaded } from './cloud';
import { growPairs, suggestPairs, type Pair } from './join';

type Props = {
  lang: Lang;
  /** the Family ID, if this tree already has one */
  code: string | null;
  /** make (or fetch) this tree's Family ID; may save the tree on the website first */
  onGetCode: () => Promise<string>;
  /** start the Family ID fetch at once (the tree is already on the website) */
  autoGet: boolean;
  /** a view link to send with the ID */
  url: string | null;
  /** this phone's own tree, to join to another family (absent inside someone else's tree) */
  mine: FamilyData | null;
  ownId?: string;
  onJoin: (found: Loaded, pairs: Pair[]) => Promise<void>;
  onToast: (s: string) => void;
  onClose: () => void;
  startJoin?: boolean;
};

const label = (d: FamilyData, id: string) => {
  const p = d.people[id];
  if (!p) return '';
  return p.name + (p.dob ? ` (${p.dob.slice(0, 4)})` : '');
};

export function FamilyIdSheet({ lang, code, onGetCode, autoGet, url, mine, ownId, onJoin, onToast, onClose, startJoin }: Props) {
  const [myCode, setMyCode] = useState(code);
  const [codeBusy, setCodeBusy] = useState(false);
  const [codeErr, setCodeErr] = useState('');
  const [typed, setTyped] = useState('');
  const [finding, setFinding] = useState(false);
  const [findErr, setFindErr] = useState('');
  const [found, setFound] = useState<Loaded | null>(null);
  const [pairs, setPairs] = useState<{ pair: Pair; on: boolean }[]>([]);
  const [pickMine, setPickMine] = useState('');
  const [pickTheirs, setPickTheirs] = useState('');
  const [joining, setJoining] = useState(false);
  const hasMine = !!mine && Object.values(mine.people).some((p) => !p.placeholder);

  const getCode = async () => {
    setCodeBusy(true);
    setCodeErr('');
    try {
      setMyCode(await onGetCode());
    } catch (e) {
      setCodeErr((e as Error).message || t(lang, 'linkOffline'));
    } finally {
      setCodeBusy(false);
    }
  };
  useEffect(() => {
    if (!myCode && autoGet) getCode();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const find = async () => {
    const c = readCode(typed);
    setFound(null);
    setFindErr('');
    if (!c) return setFindErr(t(lang, 'noSuchId'));
    setFinding(true);
    try {
      const r = await findByCode(c);
      if (ownId && r.id === ownId) return setFindErr(t(lang, 'ownId'));
      setFound(r);
      if (mine) {
        const s = suggestPairs(mine, r.data);
        setPairs(s.map((pair) => ({ pair, on: true })));
      }
    } catch (e) {
      setFindErr(t(lang, e instanceof CloudError && e.message === 'offline' ? 'linkOffline' : 'noSuchId'));
    } finally {
      setFinding(false);
    }
  };

  const chosen = pairs.filter((p) => p.on).map((p) => p.pair);
  // everyone who will join at once, counting their matched relatives too
  const total = useMemo(() => (mine && found && chosen.length ? growPairs(mine, found.data, chosen).length : 0), [mine, found, chosen]);

  const join = async () => {
    if (!found) return;
    if (hasMine && !chosen.length) return setFindErr(t(lang, 'needMatch'));
    setJoining(true);
    setFindErr('');
    try {
      await onJoin(found, chosen);
      onToast(t(lang, 'joined'));
      onClose();
    } catch (e) {
      setFindErr(t(lang, e instanceof CloudError && e.message === 'offline' ? 'linkOffline' : 'joinFailed'));
    } finally {
      setJoining(false);
    }
  };

  const copy = async (s: string) => {
    try {
      await navigator.clipboard.writeText(s);
      onToast(t(lang, 'idCopied'));
    } catch {
      /* the code is on screen to copy by hand */
    }
  };

  const usedMine = new Set(pairs.map((p) => p.pair[0]));
  const usedTheirs = new Set(pairs.map((p) => p.pair[1]));
  const byName = (d: FamilyData, skip: Set<string>) =>
    Object.values(d.people)
      .filter((p) => !p.placeholder && p.name.trim() && !skip.has(p.id))
      .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal share family-id" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t(lang, 'familyId')}>
        <button className="close" type="button" aria-label={t(lang, 'close')} onClick={onClose}>
          ×
        </button>
        <h3>{t(lang, 'familyId')}</h3>

        {!startJoin && (
          <section className="fid-mine">
            {myCode ? (
              <>
                <div className="fid-code" aria-label={t(lang, 'familyId')}>
                  {showCode(myCode)}
                </div>
                <div className="share-row">
                  <a
                    className="app-btn wa"
                    href={`https://wa.me/?text=${encodeURIComponent(t(lang, 'waIdMessage', { code: showCode(myCode) }) + (url ? '\n' + url : ''))}`}
                    target="_blank"
                    rel="noopener"
                  >
                    {t(lang, 'sendWhatsApp')}
                  </a>
                  <button type="button" className="btn" onClick={() => copy(showCode(myCode))}>
                    {t(lang, 'copyId')}
                  </button>
                </div>
                <p className="share-note">{t(lang, 'familyIdNote')}</p>
              </>
            ) : codeBusy ? (
              <span className="spinner" />
            ) : (
              <>
                <button type="button" className="btn primary" onClick={getCode}>
                  {t(lang, 'getFamilyId')}
                </button>
                <p className="share-note">{t(lang, 'familyIdSaves')}</p>
              </>
            )}
            {codeErr && <p className="err">{codeErr}</p>}
          </section>
        )}

        {mine && (
          <section className="fid-join">
            <h4>{t(lang, 'joinFamily')}</h4>
            <p className="share-note">{t(lang, 'joinNote')}</p>
            <form
              className="fid-find"
              onSubmit={(e) => {
                e.preventDefault();
                find();
              }}
            >
              <input
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                placeholder="VAM-XXXX-XXXX"
                aria-label={t(lang, 'familyId')}
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
              />
              <button type="submit" className="btn" disabled={finding || !typed.trim()}>
                {finding ? '…' : t(lang, 'findFamily')}
              </button>
            </form>
            {found && (
              <div className="fid-found">
                <p className="fid-who">{t(lang, 'foundFamily', { name: found.owner || '—', n: Object.keys(found.data.people).length })}</p>
                {hasMine && (
                  <>
                    <h5>{t(lang, 'samePeople')}</h5>
                    <p className="share-note">{t(lang, 'samePeopleNote')}</p>
                    {pairs.length > 0 && (
                      <ul className="fid-pairs">
                        {pairs.map((p, i) => (
                          <li key={p.pair.join('|')}>
                            <label>
                              <input type="checkbox" checked={p.on} onChange={() => setPairs((ps) => ps.map((x, j) => (j === i ? { ...x, on: !x.on } : x)))} />
                              <span>
                                <em className="fid-names"><b>{label(mine!, p.pair[0])}</b> = <b>{label(found.data, p.pair[1])}</b></em>
                                <small>
                                  {t(lang, 'inYours')} = {t(lang, 'inTheirs')}
                                </small>
                              </span>
                            </label>
                          </li>
                        ))}
                      </ul>
                    )}
                    <div className="fid-add">
                      <select value={pickMine} onChange={(e) => setPickMine(e.target.value)} aria-label={t(lang, 'inYours')}>
                        <option value="">{t(lang, 'inYours')}</option>
                        {byName(mine!, usedMine).map((p) => (
                          <option key={p.id} value={p.id}>
                            {label(mine!, p.id)}
                          </option>
                        ))}
                      </select>
                      <span aria-hidden="true">=</span>
                      <select value={pickTheirs} onChange={(e) => setPickTheirs(e.target.value)} aria-label={t(lang, 'inTheirs')}>
                        <option value="">{t(lang, 'inTheirs')}</option>
                        {byName(found.data, usedTheirs).map((p) => (
                          <option key={p.id} value={p.id}>
                            {label(found.data, p.id)}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="btn quiet"
                        disabled={!pickMine || !pickTheirs}
                        onClick={() => {
                          setPairs((ps) => [...ps, { pair: [pickMine, pickTheirs], on: true }]);
                          setPickMine('');
                          setPickTheirs('');
                        }}
                      >
                        {t(lang, 'addMatch')}
                      </button>
                    </div>
                    {total > chosen.length && <p className="share-note">{t(lang, 'alsoMatched', { n: total - chosen.length })}</p>}
                  </>
                )}
                <button type="button" className="btn primary" disabled={joining || (hasMine && !chosen.length)} onClick={join}>
                  {joining ? t(lang, 'joining') : t(lang, 'joinNow')}
                </button>
              </div>
            )}
            {findErr && <p className="err">{findErr}</p>}
          </section>
        )}
      </div>
    </div>
  );
}
