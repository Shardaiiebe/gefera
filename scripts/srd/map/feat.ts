import type { Ability } from '@/rules/abilities';
import type { FeatEntry } from '@/domain/pack';
import { abilityName, entryBase, joinList } from '../common.ts';
import type { RawFeat } from '../source.ts';
import { toBlocks } from '../text.ts';

export function mapFeat(raw: RawFeat): FeatEntry {
  const prerequisites = raw.prerequisites.map(
    (p) => `${abilityName(p.ability_score.index)} ${String(p.minimum_score)} or higher`,
  );
  return {
    ...entryBase('feat', raw.index, raw.name, [], toBlocks(raw.desc)),
    prerequisite: prerequisites.length === 0 ? null : joinList(prerequisites),
    requires:
      raw.prerequisites.length === 0
        ? null
        : {
            abilities: raw.prerequisites.map((p) => ({
              ability: p.ability_score.index as Ability,
              min: p.minimum_score,
            })),
          },
  };
}
