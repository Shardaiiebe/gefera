import type { SpellcastingSource } from './derive';

export interface PreparedOver {
  key: string;
  name: string;
  have: number;
  max: number;
}

type Lines = { spellcasting: readonly Pick<SpellcastingSource, 'key' | 'name' | 'prepared'>[] };

// The class lines over their maximum to prepare.
export function classesOver(sheet: Lines): PreparedOver[] {
  return sheet.spellcasting.flatMap(({ key, name, prepared }) =>
    prepared !== null && prepared.have > prepared.max ? [{ key, name, have: prepared.have, max: prepared.max }] : [],
  );
}

// The class lines a change leaves over their maximum to prepare with more prepared than before, also when they were
// over already. Takes the sheets before and after the change.
export function preparedOver(before: Lines, after: Lines): PreparedOver[] {
  return classesOver(after).filter(({ key, have }) => have > (before.spellcasting.find((line) => line.key === key)?.prepared?.have ?? 0));
}
