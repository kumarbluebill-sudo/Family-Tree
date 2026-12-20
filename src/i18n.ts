import type { Lang } from './types';
import en from './locales/en';
import type { Strings } from './locales/en';
import ta from './locales/ta';
import hi from './locales/hi';
import te from './locales/te';
import kn from './locales/kn';
import ml from './locales/ml';
import bn from './locales/bn';
import mr from './locales/mr';
import gu from './locales/gu';
import pa from './locales/pa';
import or from './locales/or';

const ALL: Record<Lang, Strings> = { en, ta, hi, te, kn, ml, bn, mr, gu, pa, or };

/** Language list in the picker, each written in its own script. */
export const LANGUAGES: { code: Lang; name: string; locale: string }[] = [
  { code: 'en', name: 'English', locale: 'en-IN' },
  { code: 'hi', name: 'हिन्दी', locale: 'hi-IN' },
  { code: 'ta', name: 'தமிழ்', locale: 'ta-IN' },
  { code: 'te', name: 'తెలుగు', locale: 'te-IN' },
  { code: 'kn', name: 'ಕನ್ನಡ', locale: 'kn-IN' },
  { code: 'ml', name: 'മലയാളം', locale: 'ml-IN' },
  { code: 'bn', name: 'বাংলা', locale: 'bn-IN' },
  { code: 'mr', name: 'मराठी', locale: 'mr-IN' },
  { code: 'gu', name: 'ગુજરાતી', locale: 'gu-IN' },
  { code: 'pa', name: 'ਪੰਜਾਬੀ', locale: 'pa-IN' },
  { code: 'or', name: 'ଓଡ଼ିଆ', locale: 'or-IN' },
];

export type Key = keyof Strings;

export function t(lang: Lang, key: Key, vars: Record<string, string | number> = {}): string {
  let s: string = (ALL[lang] || en)[key] ?? en[key];
  for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
  return s;
}

export function guessLang(): Lang {
  const saved = localStorage.getItem('kudumbam-lang') as Lang | null;
  if (saved && ALL[saved]) return saved;
  for (const l of navigator.languages || [navigator.language]) {
    const code = l.slice(0, 2) as Lang;
    if (ALL[code]) return code;
  }
  return 'en';
}

export function fmtDate(lang: Lang, iso?: string): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const locale = LANGUAGES.find((l) => l.code === lang)?.locale || 'en-IN';
  try {
    return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(dt);
  } catch {
    return iso;
  }
}

export function ageOf(dob?: string, until?: string): number | null {
  if (!dob) return null;
  const end = until ? new Date(until) : new Date();
  const b = new Date(dob);
  let a = end.getFullYear() - b.getFullYear();
  const md = end.getMonth() - b.getMonth();
  if (md < 0 || (md === 0 && end.getDate() < b.getDate())) a--;
  return a >= 0 ? a : null;
}
