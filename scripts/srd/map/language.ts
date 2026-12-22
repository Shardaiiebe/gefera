import type { LanguageEntry } from '@/domain/pack';
import { entryBase } from '../common.ts';
import type { RawLanguage } from '../source.ts';
import { toBlocks } from '../text.ts';

export function mapLanguage(raw: RawLanguage): LanguageEntry {
  return {
    ...entryBase('language', raw.index, raw.name, [], toBlocks(raw.desc === undefined ? [] : [raw.desc])),
    kind: raw.type === 'Standard' ? 'standard' : 'exotic',
    script: raw.script ?? null,
    speakers: raw.typical_speakers.join(', '),
  };
}
