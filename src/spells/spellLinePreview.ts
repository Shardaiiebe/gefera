import type { TFunction } from 'i18next';
import { SPELL_LEVELS } from '@/domain/play';
import { proficiencyBonus } from '@/rules/level';
import { isEmptyLine, slotGrowth, spellLineAt, type SpellLineContext, type SpellLineData } from '@/rules/spellLine';
import { spellLinePieces } from './spellLineText';

export const PREVIEW_MODIFIER = 3;

const PREVIEW_CHARACTER_LEVELS = [1, 17] as const;

// A caster with a +3 modifier and no bonuses, proficient at `characterLevel`.
export function previewContext(spellLevel: number, characterLevel: number): SpellLineContext {
  const proficiency = proficiencyBonus(characterLevel);
  return {
    attack: PREVIEW_MODIFIER + proficiency,
    dc: 8 + PREVIEW_MODIFIER + proficiency,
    modifier: PREVIEW_MODIFIER,
    characterLevel,
    bonus: { each: 0, once: 0 },
    adeptTypes: [],
    baseLevel: spellLevel,
    higherSlots: true,
    healBonus: { flat: 0, perLevel: 0 },
    maxHealDice: false,
  };
}

// The first character level of a full caster with slots of that level.
const casterLevel = (slotLevel: number) => slotLevel * 2 - 1;

// The homebrew editor's preview, each line led by its level: a spell at its own level with its growth as the Spells tab
// shows it and at 9th as Cast shows it, a cantrip at character level 1 and 17. A level at which it shows nothing is
// left out.
export function spellLinePreview(data: SpellLineData, t: TFunction): string[][] {
  const levels =
    data.level === 0
      ? PREVIEW_CHARACTER_LEVELS.map((characterLevel) => ({
          label: t('library.homebrew.spellLine.previewCharacterLevel', { level: characterLevel }),
          level: 0,
          context: previewContext(0, characterLevel),
        }))
      : [...new Set([data.level, SPELL_LEVELS])].map((level) => ({
          label: t('spells.level', { level }),
          level,
          context: previewContext(data.level, casterLevel(level)),
        }));
  return levels.flatMap(({ label, level, context }) => {
    const line = spellLineAt(data, context, level);
    const growth = level === data.level ? slotGrowth(data, context) : [];
    return isEmptyLine(line) ? [] : [[label, ...spellLinePieces(line, t, { growth, upperAbility: true }).map((piece) => piece.text)]];
  });
}
