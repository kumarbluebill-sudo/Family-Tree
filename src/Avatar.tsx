import type { Gender } from './types';

/** Soft silhouette shown until a photo is added, so the tree still reads as people, not letters. */
export function Avatar({ gender }: { gender: Gender }) {
  const female = gender === 'female';
  const bg = female ? '#f7e4ea' : '#e2efe6';
  const fg = female ? '#b55a74' : '#4f8668';
  const hair = female ? '#8e3c55' : '#35614a';
  return (
    <svg className="avatar" viewBox="0 0 100 100" aria-hidden="true">
      <rect width="100" height="100" fill={bg} />
      {female && <path d="M27,52 C24,24 40,16 50,16 C60,16 76,24 73,52 C73,64 68,72 64,74 L36,74 C32,72 27,64 27,52Z" fill={hair} opacity="0.75" />}
      <circle cx="50" cy="42" r="17" fill={fg} opacity="0.9" />
      {!female && <path d="M33,38 C33,24 44,21 50,21 C58,21 68,25 67,38 C63,31 56,30 50,30 C44,30 37,31 33,38Z" fill={hair} opacity="0.85" />}
      <path d="M14,104 C14,76 32,63 50,63 C68,63 86,76 86,104Z" fill={fg} opacity="0.9" />
    </svg>
  );
}
