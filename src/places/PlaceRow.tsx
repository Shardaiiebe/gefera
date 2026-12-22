import Link from 'next/link';
import type { Place } from '@/domain/place';
import { placeHref } from '@/navigation/hrefs';
import styles from './PlaceRow.module.scss';

export function PlaceRow({ place }: { place: Place }) {
  return (
    <li className={styles.row}>
      <span className={styles.name}>
        <Link href={placeHref(place.id)} className={styles.link}>
          {place.name}
        </Link>
      </span>
    </li>
  );
}
