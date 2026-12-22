import Link from 'next/link';
import { GameIcon } from '@/components/icons/GameIcon';
import type { Character } from '@/domain/character';
import { initialOf } from '@/domain/initial';
import { characterHref } from '@/navigation/hrefs';
import { archiveCharacter, deleteCharacter, restoreCharacter } from '@/platform/storage/characters';
import { ArchiveOrDeleteButton } from './ArchiveOrDeleteButton';
import { classIconOf } from './classIcon';
import styles from './CharacterRow.module.scss';

export function CharacterRow({ character, hasCompanions, onRemoved }: { character: Character; hasCompanions: boolean; onRemoved: () => void }) {
  function leaveList(write: (id: string) => Promise<void>) {
    return async () => {
      await write(character.id);
      onRemoved();
    };
  }

  const icon = classIconOf(character.build?.classes ?? []);

  return (
    <li className={character.archived ? [styles.row, styles.archived].join(' ') : styles.row}>
      <span className={styles.initial} aria-hidden="true">
        {icon === null ? initialOf(character.name) : <GameIcon icon={icon} />}
      </span>
      <span className={styles.name}>
        <Link href={characterHref(character.id)} className={styles.link}>
          {character.name}
        </Link>
      </span>
      <div className={styles.actions}>
        <ArchiveOrDeleteButton
          look="text"
          name={character.name}
          archived={character.archived}
          hasCompanions={hasCompanions}
          onArchive={leaveList(archiveCharacter)}
          onRestore={leaveList(restoreCharacter)}
          onDelete={leaveList(deleteCharacter)}
        />
      </div>
    </li>
  );
}
