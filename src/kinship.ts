import type { FamilyData, Lang } from './types';
import { childrenOf, compareAge, parentsOf, siblingsOf, spousesOf } from './graph';
import { EN_DESC, JOIN, KIN } from './locales/kin';

type StepType = 'P' | 'C' | 'S' | 'B';
type Step = { t: StepType; id: string; from: string };

/** A relation: a named word (id) and, for languages without that word, a described form. */
export type Kin = {
  id: string | null;
  speakerMale: boolean;
  prev?: Kin; // described form: <prev>'s <base>
  base?: string;
  baseMale?: boolean;
};

/** Shortest relationship path from `from` to every person. */
export function paths(d: FamilyData, from: string): Map<string, Step[]> {
  const res = new Map<string, Step[]>([[from, []]]);
  const q = [from];
  while (q.length) {
    const x = q.shift()!;
    const base = res.get(x)!;
    const next: [StepType, string[]][] = [
      ['P', parentsOf(d, x)],
      ['C', childrenOf(d, x)],
      ['B', siblingsOf(d, x)],
      ['S', spousesOf(d, x)],
    ];
    for (const [t, ids] of next) {
      for (const y of ids) {
        if (res.has(y)) continue;
        res.set(y, [...base, { t, id: y, from: x }]);
        q.push(y);
      }
    }
  }
  return res;
}

function stepKey(d: FamilyData, s: Step): string {
  const g = d.people[s.id].gender === 'male' ? 'm' : 'f';
  if (s.t !== 'B') return s.t + g;
  const c = compareAge(d, s.id, s.from);
  return 'B' + g + (c < 0 ? 'e' : c > 0 ? 'y' : '?');
}

const EXACT: Record<string, string> = {
  Pm: 'father', Pf: 'mother',
  PmPm: 'gfP', PmPf: 'gmP', PfPm: 'gfM', PfPf: 'gmM',
  Cm: 'son', Cf: 'daughter',
  CmCm: 'grandsonS', CfCm: 'grandsonD', CmCf: 'granddaughterS', CfCf: 'granddaughterD',
  Sm: 'husband', Sf: 'wife',
  Bme: 'broE', Bmy: 'broY', 'Bm?': 'bro', Bfe: 'sisE', Bfy: 'sisY', 'Bf?': 'sis',
  PmBme: 'fBroE', PmBmy: 'fBroY', 'PmBm?': 'fBro',
  PfBfe: 'mSisE', PfBfy: 'mSisY', 'PfBf?': 'mSis',
  PmBmeSf: 'fBroEW', PmBmySf: 'fBroYW', 'PmBm?Sf': 'fBroW',
  PfBfeSm: 'mSisEH', PfBfySm: 'mSisYH', 'PfBf?Sm': 'mSisH',
  CmSf: 'dil', CfSm: 'sil',
  BmeSf: 'broEW', BmySf: 'broYW', 'Bm?Sf': 'broW',
  BfeSm: 'sisEH', BfySm: 'sisYH', 'Bf?Sm': 'sisH',
  SmBme: 'hBroE', SmBmy: 'hBroY', 'SmBm?': 'hBro',
};

const PATTERNS: [RegExp, string][] = [
  [/^PmBf.$/, 'fSis'],
  [/^PfBm.$/, 'mBro'],
  [/^PmBf.Sm$/, 'fSisH'],
  [/^PfBm.Sf$/, 'mBroW'],
  [/^S.Pm$/, 'fil'],
  [/^S.Pf$/, 'mil'],
  [/^SfBm.$/, 'wBro'],
  [/^SfBf.$/, 'wSis'],
  [/^SmBf.$/, 'hSis'],
  [/^C.S.Pm$/, 'cofilM'],
  [/^C.S.Pf$/, 'cofilF'],
  [/^Bm.Cm$/, 'broSon'],
  [/^Bm.Cf$/, 'broDau'],
  [/^Bf.Cm$/, 'sisSon'],
  [/^Bf.Cf$/, 'sisDau'],
  [/^(P.){3}$/, 'gg'],
  [/^(P.){4}$/, 'ggg'],
  [/^(C.){3}$/, 'ggc'],
];

function resolve(d: FamilyData, steps: Step[], speakerMale: boolean): Kin | null {
  if (!steps.length) return null;
  const key = steps.map((s) => stepKey(d, s)).join('');
  const lastMale = d.people[steps[steps.length - 1].id].gender === 'male';
  let id: string | null = EXACT[key] ?? null;
  if (!id) {
    for (const [re, v] of PATTERNS) {
      if (re.test(key)) {
        id = v === 'gg' ? (lastMale ? 'ggf' : 'ggm') : v === 'ggg' ? (lastMale ? 'gggf' : 'gggm') : v === 'ggc' ? (lastMale ? 'ggs' : 'ggd') : v;
        break;
      }
    }
  }
  if (steps.length === 1) return { id, speakerMale };
  const lastStep = steps[steps.length - 1];
  return {
    id,
    speakerMale,
    prev: resolve(d, steps.slice(0, -1), speakerMale)!,
    base: EXACT[stepKey(d, { ...lastStep })],
    baseMale: lastMale,
  };
}

export function kinMap(d: FamilyData, from: string): Map<string, Kin> {
  const out = new Map<string, Kin>();
  const speakerMale = d.people[from]?.gender === 'male';
  for (const [id, steps] of paths(d, from)) {
    const k = resolve(d, steps, speakerMale);
    if (k) out.set(id, k);
  }
  return out;
}

function lookup(lang: Lang, k: Kin): string | undefined {
  if (!k.id) return undefined;
  const t = KIN[lang];
  return t[`${k.id}@${k.speakerMale ? 'm' : 'f'}`] ?? t[k.id];
}

/** The relation word shown on the tree, in the chosen language. */
export function kinLabel(k: Kin, lang: Lang): string {
  const w = lookup(lang, k);
  if (w) return w;
  if (k.prev && k.base) return JOIN[lang](kinLabel(k.prev, lang), KIN[lang][k.base] ?? KIN.en[k.base], !!k.baseMale);
  return '';
}

/** Plain-English meaning, shown under the word in the details panel. */
export function kinMeaning(k: Kin): string {
  if (k.id && (EN_DESC[k.id] || KIN.en[k.id])) return EN_DESC[k.id] ?? KIN.en[k.id];
  if (k.prev && k.base) return `${kinMeaning(k.prev)}'s ${(KIN.en[k.base] || '').toLowerCase()}`;
  return '';
}
