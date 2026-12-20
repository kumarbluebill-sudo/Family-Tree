export type Gender = 'male' | 'female';

export type Person = {
  id: string;
  name: string;
  gender: Gender;
  dob?: string; // yyyy-mm-dd
  dod?: string; // yyyy-mm-dd, date of passing
  late?: boolean; // passed away (date may be unknown)
  photo?: string; // small jpeg data URL
  place?: string;
  placeholder?: boolean; // auto-created, name not given yet
  by?: string; // in a shared tree: the relative's phone that added this person
  createdAt: number;
};

export type FamilyData = {
  version: 1;
  meId?: string;
  people: Record<string, Person>;
  parents: Record<string, string[]>; // childId -> parent ids (max 2)
  spouses: [string, string][];
};

export const emptyFamily = (): FamilyData => ({ version: 1, people: {}, parents: {}, spouses: [] });

export type Lang = 'en' | 'ta' | 'hi' | 'te' | 'kn' | 'ml' | 'bn' | 'mr' | 'gu' | 'pa' | 'or';
