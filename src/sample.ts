import type { FamilyData, Gender, Person } from './types';

export function sampleFamily(): FamilyData {
  const people: Record<string, Person> = {};
  let t = 1;
  const add = (id: string, name: string, gender: Gender, dob?: string, extra: Partial<Person> = {}) => {
    people[id] = { id, name, gender, dob, createdAt: t++, ...extra };
  };
  // grandparents
  add('gf1', 'Ramasamy', 'male', '1935-03-02', { late: true, place: 'Madurai' });
  add('gm1', 'Valliammal', 'female', '1940-07-19', { place: 'Madurai' });
  add('gf2', 'Subramani', 'male', '1938-11-05', { place: 'Tiruchi' });
  add('gm2', 'Kamala', 'female', '1942-01-23', { late: true, place: 'Tiruchi' });
  // father's side
  add('u1', 'Senthil', 'male', '1960-04-11');
  add('u1w', 'Vasantha', 'female', '1964-09-30');
  add('f', 'Murugan', 'male', '1963-08-15');
  add('u2', 'Ganesan', 'male', '1968-02-03');
  add('u2w', 'Revathi', 'female', '1972-06-21');
  add('a1', 'Meenakshi', 'female', '1966-12-01');
  add('a1h', 'Raju', 'male', '1961-05-14');
  // mother's side
  add('m', 'Lakshmi', 'female', '1967-10-09');
  add('mm', 'Selvam', 'male', '1965-03-27');
  add('mmw', 'Geetha', 'female', '1970-08-08');
  add('ms', 'Saroja', 'female', '1971-04-04');
  // my generation
  add('me', 'Karthik', 'male', '1990-05-12', { place: 'Chennai' });
  add('sis', 'Divya', 'female', '1993-02-17');
  add('sish', 'Arun', 'male', '1990-09-09');
  add('wife', 'Priya', 'female', '1993-11-25');
  add('c1', 'Prakash', 'male', '1988-01-30');
  add('c2', 'Nandhini', 'female', '1995-07-07');
  add('c3', 'Harish', 'male', '1996-03-13');
  // wife's family
  add('wf', 'Rajendran', 'male', '1962-06-06');
  add('wm', 'Shanthi', 'female', '1966-12-12');
  add('wb', 'Vignesh', 'male', '1996-10-10');
  // children
  add('k1', 'Arjun', 'male', '2018-08-20');
  add('k2', 'Kavya', 'female', '2021-04-14');
  add('nep', 'Aadhav', 'male', '2022-01-05');

  const parents: Record<string, string[]> = {
    u1: ['gf1', 'gm1'], f: ['gf1', 'gm1'], u2: ['gf1', 'gm1'], a1: ['gf1', 'gm1'],
    mm: ['gf2', 'gm2'], m: ['gf2', 'gm2'], ms: ['gf2', 'gm2'],
    me: ['f', 'm'], sis: ['f', 'm'],
    c1: ['u1', 'u1w'], c2: ['u2', 'u2w'], c3: ['mm', 'mmw'],
    wife: ['wf', 'wm'], wb: ['wf', 'wm'],
    k1: ['me', 'wife'], k2: ['me', 'wife'],
    nep: ['sish', 'sis'],
  };
  const spouses: [string, string][] = [
    ['gf1', 'gm1'], ['gf2', 'gm2'], ['u1', 'u1w'], ['f', 'm'], ['u2', 'u2w'], ['a1h', 'a1'],
    ['mm', 'mmw'], ['me', 'wife'], ['sish', 'sis'], ['wf', 'wm'],
  ];
  return { version: 1, meId: 'me', people, parents, spouses };
}
