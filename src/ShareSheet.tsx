import { useEffect, useRef, useState } from 'react';
import type { Lang } from './types';
import { t } from './i18n';
import type { Scene } from './scene';
import { makeVideo } from './video';

type Props = {
  lang: Lang;
  title: string;
  fileBase: string;
  scene: Scene;
  fontFamily: string;
  render: (pixelRatio: number) => Promise<string>; // tree sheet as a PNG data URL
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

export function ShareSheet({ lang, title, fileBase, scene, fontFamily, render, onToast, onClose }: Props) {
  const [png, setPng] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [video, setVideo] = useState<{ url: string; file: File } | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [music, setMusic] = useState(true);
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
      const url = await render(scale);
      const img = new Image();
      img.src = url;
      await img.decode();
      await document.fonts.ready;
      const { blob, ext } = await makeVideo({
        image: img,
        scale,
        scene,
        music,
        fontFamily,
        text: { title, subtitle: t(lang, 'people', { n: scene.people.length }), generation: (n) => t(lang, 'generation', { n }), madeWith: t(lang, 'madeWith') },
        onProgress: setProgress,
      });
      const f = new File([blob], `${fileBase}.${ext}`, { type: blob.type });
      setVideo({ url: URL.createObjectURL(blob), file: f });
    } catch (e) {
      setErr((e as Error).message);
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
              <button type="button" className="btn video-btn" disabled={progress !== null || !png} onClick={makeIt}>
                {progress !== null ? t(lang, 'makingVideo', { n: progress }) : t(lang, 'makeVideo')}
              </button>
              <label className="check">
                <input type="checkbox" checked={music} onChange={(e) => setMusic(e.target.checked)} disabled={progress !== null} />
                {t(lang, 'music')}
              </label>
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
