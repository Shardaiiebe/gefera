import { GAME_ICONS, type GameIconKey } from '@/components/icons/gameIcons';
import { slugOfId } from '@/domain/library';
import { entryIdPrefix, SRD_PACK_ID, type LibraryRef } from '@/domain/pack';

const SRD_CLASS_PREFIX = entryIdPrefix(SRD_PACK_ID, 'class');

function isGameIconKey(key: string): key is GameIconKey {
  return Object.hasOwn(GAME_ICONS, key);
}

export function classIconOf(classes: readonly { class: LibraryRef; levels: readonly unknown[] }[]): GameIconKey | null {
  const main = classes.reduce<(typeof classes)[number] | null>(
    (kept, cls) => (kept === null || cls.levels.length > kept.levels.length ? cls : kept),
    null,
  );
  if (main === null || !main.class.entryId.startsWith(SRD_CLASS_PREFIX)) {
    return null;
  }
  const key = `class.${slugOfId(main.class.entryId)}`;
  return isGameIconKey(key) ? key : null;
}
