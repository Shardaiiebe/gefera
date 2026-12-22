import Link from 'next/link';
import { ConditionChips } from '@/conditions/ConditionChips';
import { initialOf } from '@/domain/initial';
import type { PartyMember } from '@/domain/party';
import { partyMemberHref } from '@/navigation/hrefs';
import { useMemberSummary } from './useMemberSummary';
import { PartyStats } from './PartyStats';
import styles from './PartyMemberCard.module.scss';

export function PartyMemberCard({ member }: { member: PartyMember }) {
  const summary = useMemberSummary(member);

  return (
    <li className={styles.card}>
      <span className={styles.initial} aria-hidden="true">
        {initialOf(member.name)}
      </span>
      <span className={styles.name}>
        <Link href={partyMemberHref(member.id)} className={styles.link}>
          {member.name}
        </Link>
      </span>
      {summary !== '' && <p className={styles.summary}>{summary}</p>}
      {member.conditions.length > 0 && (
        <div className={styles.conditions}>
          <ConditionChips conditions={member.conditions} exhaustion={0} tap={null} />
        </div>
      )}
      <div className={styles.stats}>
        <PartyStats member={member} />
      </div>
    </li>
  );
}
