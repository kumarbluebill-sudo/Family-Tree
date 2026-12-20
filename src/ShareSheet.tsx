import { useEffect, useRef, useState } from 'react';
import type { Lang } from './types';
import { t } from './i18n';
import type { Family, Scene } from './scene';
import { generationRows, makeVideo } from './video';
const MUSIC_KEY = { festive: 'musicFestive', emotional: 'musicEmotional', celebrate: 'musicCelebrate', melody: 'musicMelody' } as const;
import { MUSIC_STYLES, type MusicStyle } from './music';
import type { Layer } from './App';

type Props = {
  lang: Lang;
  title: string;
  fileBase: string;
  scene: Scene;
  names: Record<string, string>;
  fontFamily: string;
  render: (pixelRatio: number, layer?: Layer, rowTops?: number[]) => Promise<string>; // tree sheet as a PNG data URL
  link: { url: string | null; editUrl?: string; canCreate: boolean; onCreate?: () => Promise<string>; onStop?: () => Promise<void> };
  onToast: (s: string) => void;
  onClose: () => void;
};

const canShareFiles = (f: File) => typeof navigator !== 'undefined' && !!navigator.canShare && navigator.canShare({ files: [f] });

function download(url: string, name: string) {
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

const loadImg = async (url: string) => {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
};

export function ShareSheet({ lang, title, fileBase, scene, names, fontFamily, render, link, onToast, onClose }: Props) {
  const [linkBusy, setLinkBusy] = useState(false);
  const [linkErr, setLinkErr] = useState('');
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    onToast(t(lang, 'linkCopied'));
  };
  const create = async () => {
    if (!link.onCreate || linkBusy) return;
    setLinkBusy(true);
    setLinkErr('');
    try {
      await link.onCreate();
    } catch (e) {
      setLinkErr((e as Error).message);
    } finally {
      setLinkBusy(false);
    }
  };
  const [only, setOnly] = useState('');
  const familyName = (f: Family) => {
    const ns = f.parents.map((id) => names[id]).filter(Boolean);
    return t(lang, 'family', { name: ns.length ? ns.join(' & ') : '…' });
  };
  const [png, setPng] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [video, setVideo] = useState<{ url: string; file: File } | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [music, setMusic] = useState<MusicStyle | 'song' | 'none'>('festive');
  const [song, setSong] = useState<File | null>(null);
  const songRef = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState('');
  const busy = useRef(false);

  useEffect(() => {
    let live = true;
    render(2).then(async (url) => {
      if (!live) return;
      setPng(url);
      const blob = await (await fetch(url)).blob();
      setFile(new File([blob], `${fileBase}.png`, { type: 'image/png' }));
    });
    return () => {
      live = false;
    };
  }, [render, fileBase]);

  const shareFile = async (f: File) => {
    try {
      await navigator.share({ files: [f], title, text: title });
      return true;
    } catch (e) {
      // the person closed the share sheet
      return (e as Error)?.name === 'AbortError';
    }
  };

  const toApp = async (app: 'WhatsApp' | 'Facebook' | 'Instagram') => {
    if (!file || !png) return;
    if (canShareFiles(file) && (await shareFile(file))) return;
    // computers: save the picture and open the app's website to post it
    download(png, file.name);
    onToast(t(lang, 'savedOpenApp', { app }));
    const urls = { WhatsApp: 'https://web.whatsapp.com/', Facebook: 'https://www.facebook.com/', Instagram: 'https://www.instagram.com/' };
    window.open(urls[app], '_blank', 'noopener');
  };

  const makeIt = async () => {
    if (busy.current) return;
    busy.current = true;
    setErr('');
    setProgress(0);
    try {
      const scale = Math.min(1.6, 4200 / Math.max(scene.width, scene.height));
      const all = await loadImg(await render(scale));
      const layered = scene.style === 'tree';
      const layers = layered
        ? {
            all,
            back: await loadImg(await render(scale, 'back')),
            front: await loadImg(await render(scale, 'front')),
            tree: await loadImg(await render(scale, 'tree')),
            gens: await Promise.all(generationRows(scene).map(async (tops) => loadImg(await render(scale, 'gen', tops.map(Math.round))))),
          }
        : { all };
      await document.fonts.ready;
      const fam = only ? scene.families.find((f) => f.id === only) : undefined;
      const count = scene.people.filter((p) => !p.id.startsWith('ghost:')).length;
      const { blob, ext } = await makeVideo({
        layers,
        scale,
        scene,
        music: music === 'song' && song ? { kind: 'song', data: await song.arrayBuffer() } : music === 'none' || music === 'song' ? { kind: 'none' } : { kind: 'built', style: music },
        fontFamily,
        only: fam?.id,
        text: { title: fam ? familyName(fam) : title, subtitle: t(lang, 'people', { n: count }), familyName, madeWith: t(lang, 'madeWith') },
        onProgress: setProgress,
      });
      const f = new File([blob], `${fileBase}.${ext}`, { type: blob.type });
      setVideo({ url: URL.createObjectURL(blob), file: f });
    } catch (e) {
      setErr((e as Error).message === 'song' ? t(lang, 'badSong') : (e as Error).message);
    } finally {
      setProgress(null);
      busy.current = false;
    }
  };

  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal share" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t(lang, 'shareTitle')}>
        <button className="close" type="button" aria-label={t(lang, 'close')} onClick={onClose}>
          ×
        </button>
        <h3>{t(lang, 'shareTitle')}</h3>
        <section className="family-link">
          <h4>{t(lang, 'familyLink')}</h4>
          {link.url ? (
            <>
              <div className="link-box">
                <input readOnly value={link.url} aria-label={t(lang, 'familyLink')} onFocus={(e) => e.target.select()} />
              </div>
              <div className="share-row">
                <a className="app-btn wa" href={`https://wa.me/?text=${encodeURIComponent(title + '\n' + link.url)}`} target="_blank" rel="noopener">
                  {t(lang, 'sendWhatsApp')}
                </a>
                <button type="button" className="btn" onClick={() => copy(link.url!)}>
                  {t(lang, 'copyLink')}
                </button>
              </div>
              <p className="share-note">{t(lang, 'linkNote')}</p>
              {link.editUrl && (
                <details className="link-more">
                  <summary>{t(lang, 'editLink')}</summary>
                  <p className="share-note">{t(lang, 'editLinkNote')}</p>
                  <div className="share-row">
                    <button type="button" className="btn" onClick={() => copy(link.editUrl!)}>
                      {t(lang, 'editLink')}
                    </button>
                    <button type="button" className="btn quiet danger-link" onClick={() => confirm(t(lang, 'stopSharingConfirm')) && link.onStop?.()}>
                      {t(lang, 'stopSharing')}
                    </button>
                  </div>
                </details>
              )}
            </>
          ) : link.canCreate ? (
            <>
              <button type="button" className="btn primary" disabled={linkBusy} onClick={create}>
                {linkBusy ? t(lang, 'makingLink') : t(lang, 'makeLink')}
              </button>
              <p className="share-note">{t(lang, 'linkNote')}</p>
              {linkErr && <p className="err">{linkErr}</p>}
            </>
          ) : null}
        </section>
        <div className="share-preview">{video ? <video src={video.url} controls playsInline /> : png ? <img src={png} alt="" /> : <span className="spinner" />}</div>

        {video ? (
          <>
            <p className="share-note">{t(lang, 'videoReady')}</p>
            <div className="share-row">
              {canShareFiles(video.file) && (
                <button type="button" className="btn primary" onClick={() => shareFile(video.file)}>
                  {t(lang, 'shareVideo')}
                </button>
              )}
              <button type="button" className="btn" onClick={() => download(video.url, video.file.name)}>
                {t(lang, 'downloadVideo')}
              </button>
              <button type="button" className="btn quiet" onClick={() => setVideo(null)}>
                {t(lang, 'sharePicture')}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="share-apps">
              <button type="button" className="app-btn wa" disabled={!file} onClick={() => toApp('WhatsApp')}>
                WhatsApp
              </button>
              <button type="button" className="app-btn fb" disabled={!file} onClick={() => toApp('Facebook')}>
                Facebook
              </button>
              <button type="button" className="app-btn ig" disabled={!file} onClick={() => toApp('Instagram')}>
                Instagram
              </button>
            </div>
            <div className="share-row">
              {file && canShareFiles(file) && (
                <button type="button" className="btn primary" onClick={() => shareFile(file)}>
                  {t(lang, 'sharePicture')}
                </button>
              )}
              <button type="button" className="btn" disabled={!png} onClick={() => png && file && (download(png, file.name), onToast(t(lang, 'savedPicture')))}>
                {t(lang, 'download')}
              </button>
            </div>
            <div className="video-box">
              {scene.families.length > 1 && (
                <label className="fam-pick">
                  <span>{t(lang, 'videoFor')}</span>
                  <select value={only} onChange={(e) => setOnly(e.target.value)} disabled={progress !== null}>
                    <option value="">{t(lang, 'allFamilies')}</option>
                    {scene.families.map((f) => (
                      <option key={f.id} value={f.id}>
                        {familyName(f)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <button type="button" className="btn video-btn" disabled={progress !== null || !png || (music === 'song' && !song)} onClick={makeIt}>
                {progress !== null ? t(lang, 'makingVideo', { n: progress }) : t(lang, 'makeVideo')}
              </button>
              <div className="music-pick" role="radiogroup" aria-label={t(lang, 'music')}>
                {([...MUSIC_STYLES, 'song', 'none'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="radio"
                    aria-checked={music === m}
                    className={'chip' + (music === m ? ' on' : '')}
                    disabled={progress !== null}
                    onClick={() => {
                      setMusic(m);
                      if (m === 'song' && !song) songRef.current?.click();
                    }}
                  >
                    {m === 'song' ? t(lang, 'musicMine') : m === 'none' ? t(lang, 'musicNone') : t(lang, MUSIC_KEY[m])}
                  </button>
                ))}
                <input
                  ref={songRef}
                  type="file"
                  accept="audio/*"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) {
                      setSong(f);
                      setMusic('song');
                    } else if (!song) setMusic('festive');
                  }}
                />
              </div>
              {music === 'song' && (
                <div className="song-row">
                  <button type="button" className="btn quiet" onClick={() => songRef.current?.click()} disabled={progress !== null}>
                    ♪ {song ? song.name : t(lang, 'chooseSong')}
                  </button>
                  <p className="song-note">{t(lang, 'songNote')}</p>
                </div>
              )}
              {progress !== null && (
                <div className="bar-track" aria-hidden="true">
                  <div className="bar-fill" style={{ width: `${progress}%` }} />
                </div>
              )}
              {err && <p className="err">{err}</p>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
