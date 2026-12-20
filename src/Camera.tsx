import { useEffect, useRef, useState } from 'react';
import type { Lang } from './types';
import { t } from './i18n';
import { DARK, GOOD, brightness } from './light';

type Props = { lang: Lang; onPhoto: (dataUrl: string) => void; onClose: () => void; onFallback: () => void };

/** Live camera for selfies (front camera first), works on phones and laptops. */
export function Camera({ lang, onPhoto, onClose, onFallback }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facing, setFacing] = useState<'user' | 'environment'>('user');
  const [shot, setShot] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [live, setLive] = useState<number | null>(null); // brightness of the live picture
  const [dark, setDark] = useState(false); // the photo just taken is too dark

  useEffect(() => {
    let cancelled = false;
    const start = async () => {
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('no camera');
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 1280 } }, audio: false });
        if (cancelled) return s.getTracks().forEach((tr) => tr.stop());
        streamRef.current = s;
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          await videoRef.current.play().catch(() => {});
        }
      } catch {
        if (!cancelled) setError(true);
      }
    };
    start();
    return () => {
      cancelled = true;
    };
  }, [facing]);

  useEffect(() => () => streamRef.current?.getTracks().forEach((tr) => tr.stop()), []);

  // a live light meter while the camera is on
  useEffect(() => {
    if (shot || error) return;
    const h = setInterval(() => {
      const v = videoRef.current;
      if (v && v.videoWidth) setLive(brightness(v, v.videoWidth, v.videoHeight));
    }, 450);
    return () => clearInterval(h);
  }, [shot, error]);

  const capture = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const size = 360;
    const s = Math.min(v.videoWidth, v.videoHeight);
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d')!;
    if (facing === 'user') {
      // keep the selfie as the person saw it on screen
      ctx.translate(size, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(v, (v.videoWidth - s) / 2, (v.videoHeight - s) / 2, s, s, 0, 0, size, size);
    setDark(brightness(c, size, size) < DARK);
    setShot(c.toDataURL('image/jpeg', 0.86));
  };

  return (
    <div
      className="modal-back camera-back"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <div className="camera" onClick={(e) => e.stopPropagation()}>
        {error ? (
          <div className="camera-error">
            <p>{t(lang, 'cameraError')}</p>
            <div className="actions">
              <button type="button" className="btn quiet" onClick={onClose}>
                {t(lang, 'cancel')}
              </button>
              <button type="button" className="btn primary" onClick={onFallback}>
                {t(lang, 'choosePhoto')}
              </button>
            </div>
          </div>
        ) : (
          <>
            {!shot && (
              <ul className="cam-tips">
                <li>☀️ {t(lang, 'camTip1')}</li>
                <li>🙂 {t(lang, 'camTip2')}</li>
                <li>📱 {t(lang, 'camTip3')}</li>
              </ul>
            )}
            <div className={'camera-frame' + (shot && dark ? ' is-dark' : '')}>
              {shot ? (
                <img src={shot} alt="" />
              ) : (
                <video ref={videoRef} playsInline muted className={facing === 'user' ? 'mirror' : ''} />
              )}
              <span className={'camera-ring' + (!shot && live !== null ? (live >= GOOD ? ' good' : live < DARK ? ' low' : '') : '')} aria-hidden="true" />
            </div>
            {!shot && live !== null && (
              <p className={'light-pill ' + (live < DARK ? 'low' : 'good')} role="status">
                {live < DARK ? t(lang, 'lightLow') : t(lang, 'lightGood')}
              </p>
            )}
            {shot && dark && (
              <p className="light-pill low" role="alert">
                {t(lang, 'photoDark')}
              </p>
            )}
            <div className="camera-actions">
              {shot ? (
                <>
                  <button type="button" className={'btn' + (dark ? ' primary' : '')} onClick={() => setShot(null)}>
                    {t(lang, 'retake')}
                  </button>
                  {!dark && (
                    <button type="button" className="btn primary" onClick={() => onPhoto(shot)}>
                      {t(lang, 'usePhoto')}
                    </button>
                  )}
                </>
              ) : (
                <>
                  <button type="button" className="btn quiet" onClick={onClose}>
                    {t(lang, 'cancel')}
                  </button>
                  <button type="button" className="shutter" aria-label={t(lang, 'capture')} onClick={capture} />
                  <button type="button" className="btn" onClick={() => setFacing(facing === 'user' ? 'environment' : 'user')}>
                    {t(lang, 'switchCamera')}
                  </button>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
