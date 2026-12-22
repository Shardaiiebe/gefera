export const ALIGNMENTS = [
  'lawfulGood',
  'neutralGood',
  'chaoticGood',
  'lawfulNeutral',
  'neutral',
  'chaoticNeutral',
  'lawfulEvil',
  'neutralEvil',
  'chaoticEvil',
] as const;

export type Alignment = (typeof ALIGNMENTS)[number];

// The Details field stores the PHB p. 122 name, which calls the middle one Neutral.
export const ALIGNMENT_TEXT: Readonly<Record<Alignment, string>> = {
  lawfulGood: 'Lawful good',
  neutralGood: 'Neutral good',
  chaoticGood: 'Chaotic good',
  lawfulNeutral: 'Lawful neutral',
  neutral: 'Neutral',
  chaoticNeutral: 'Chaotic neutral',
  lawfulEvil: 'Lawful evil',
  neutralEvil: 'Neutral evil',
  chaoticEvil: 'Chaotic evil',
};

export type AlignmentChoice = { kind: 'none' } | { kind: 'grid'; alignment: Alignment } | { kind: 'other'; text: string };

const words = (text: string) => text.trim().toLowerCase().split(/\s+/).join(' ');

export function alignmentChoice(stored: string): AlignmentChoice {
  const typed = words(stored);
  if (typed === '') {
    return { kind: 'none' };
  }
  const wanted = typed === 'true neutral' ? 'neutral' : typed;
  const alignment = ALIGNMENTS.find((candidate) => words(ALIGNMENT_TEXT[candidate]) === wanted);
  return alignment === undefined ? { kind: 'other', text: stored } : { kind: 'grid', alignment };
}

// The Other text worth bringing back: saved text that stays under Other.
export function otherToKeep(saved: string): string {
  return alignmentChoice(saved).kind === 'other' ? saved : '';
}

// What picking Other saves: from a grid choice, the Other text kept from before (or nothing); else no save.
export function savedOnOther(stored: string, kept: string): string | null {
  return alignmentChoice(stored).kind === 'grid' ? kept : null;
}
