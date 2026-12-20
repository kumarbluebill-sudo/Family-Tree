import { useRef, useState } from 'react';
import type { Gender, Lang, Person } from './types';
import { photoToDataUrl } from './store';
import { DARK, brightnessOfUrl } from './light';
import { t } from './i18n';
import { Camera } from './Camera';
import { Avatar } from './Avatar';

type Props = {
  lang: Lang;
  heading: string;
  initial: Partial<Person>;
  lockGender?: boolean;
  anchor?: Person; // the person this new relative is added to
  onSave: (p: Partial<Person> & { name: string; gender: Gender }) => void;
  onCancel: () => void;
};

export function PersonForm({ lang, heading, initial, lockGender, anchor, onSave, onCancel }: Props) {
  const [name, setName] = useState(initial.placeholder ? '' : initial.name || '');
  const [gender, setGender] = useState<Gender | undefined>(initial.gender);
  const [genderErr, setGenderErr] = useState(false);
  const [dob, setDob] = useState(initial.dob || '');
  const [late, setLate] = useState(!!(initial.late || initial.dod));
  const [dod, setDod] = useState(initial.dod || '');
  const [place, setPlace] = useState(initial.place || '');
  const [photo, setPhoto] = useState(initial.photo);
  const [camera, setCamera] = useState(false);
  const [err, setErr] = useState('');
  const [photoErr, setPhotoErr] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const selfieRef = useRef<HTMLInputElement>(null);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setErr(t(lang, 'nameNeeded'));
    if (!gender) return setGenderErr(true);
    onSave({
      name: name.trim(),
      gender,
      dob: dob || undefined,
      late: late || undefined,
      dod: late && dod ? dod : undefined,
      place: place.trim() || undefined,
      photo,
      placeholder: undefined,
    });
  };

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    const url = await photoToDataUrl(f);
    // only bright photos are used, so faces show clearly on the tree
    if ((await brightnessOfUrl(url)) < DARK) return setPhotoErr(t(lang, f.name && e.target === selfieRef.current ? 'photoDark' : 'photoDarkFile'));
    setPhotoErr('');
    setPhoto(url);
  };

  return (
    <div className="modal-back" onClick={onCancel}>
      <form className="modal" onSubmit={submit} onClick={(e) => e.stopPropagation()}>
        {anchor && (
          <div className="anchor-chip">
            <span className={'medal mini ' + anchor.gender}>{anchor.photo ? <img src={anchor.photo} alt="" /> : <Avatar gender={anchor.gender} />}</span>
            <span>{anchor.name}</span>
            <span aria-hidden="true" className="anchor-arrow">›</span>
          </div>
        )}
        <h3>{heading}</h3>
        <div className="photo-row">
          <span className={'medal big ' + (gender || '')}>{photo ? <img src={photo} alt="" /> : <Avatar gender={gender || 'male'} />}</span>
          <div className="photo-actions">
            <button type="button" className="btn primary" onClick={() => setCamera(true)}>
              {t(lang, 'takeSelfie')}
            </button>
            <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
              {t(lang, 'choosePhoto')}
            </button>
            {photo && (
              <button type="button" className="btn quiet" onClick={() => setPhoto(undefined)}>
                {t(lang, 'removePhoto')}
              </button>
            )}
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={onFile} />
            {/* phones open the front camera straight away if the live camera is blocked */}
            <input ref={selfieRef} type="file" accept="image/*" capture="user" hidden onChange={onFile} />
          </div>
        </div>
        {photoErr && (
          <p className="photo-err" role="alert">
            {photoErr}
          </p>
        )}
        <label className="field">
          <span>{t(lang, 'name')}</span>
          <input autoFocus value={name} onChange={(e) => (setName(e.target.value), setErr(''))} />
          {err && <em className="err">{err}</em>}
        </label>
        {!lockGender && (
          <fieldset className={'field seg' + (genderErr ? ' invalid' : '')}>
            <legend>{t(lang, 'gender')}</legend>
            {(['male', 'female'] as Gender[]).map((g) => (
              <label key={g} className={gender === g ? 'on' : ''}>
                <input type="radio" name="g" checked={gender === g} onChange={() => (setGender(g), setGenderErr(false))} />
                {t(lang, g)}
              </label>
            ))}
          </fieldset>
        )}
        <div className="two">
          <label className="field">
            <span>{t(lang, 'dob')}</span>
            <input type="date" value={dob} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setDob(e.target.value)} />
          </label>
          <label className="field">
            <span>{t(lang, 'place')}</span>
            <input value={place} onChange={(e) => setPlace(e.target.value)} />
          </label>
        </div>
        <label className="check">
          <input type="checkbox" checked={late} onChange={(e) => setLate(e.target.checked)} />
          {t(lang, 'late')}
        </label>
        {late && (
          <label className="field">
            <span>{t(lang, 'dod')}</span>
            <input type="date" value={dod} onChange={(e) => setDod(e.target.value)} />
          </label>
        )}
        <div className="actions">
          <button type="button" className="btn quiet" onClick={onCancel}>
            {t(lang, 'cancel')}
          </button>
          <button type="submit" className="btn primary">
            {t(lang, 'save')}
          </button>
        </div>
      </form>
      {camera && (
        <Camera
          lang={lang}
          onPhoto={(d) => {
            setPhoto(d);
            setPhotoErr('');
            setCamera(false);
          }}
          onClose={() => setCamera(false)}
          onFallback={() => {
            setCamera(false);
            selfieRef.current?.click();
          }}
        />
      )}
    </div>
  );
}
