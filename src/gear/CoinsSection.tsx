import { useTranslation } from 'react-i18next';
import { Section } from '@/characters/Section';
import { Stat } from '@/characters/Stat';
import { ValidatedField } from '@/characters/ValidatedField';
import { parseNumberField } from '@/domain/characterInput';
import { COIN_LIMITS, COINS, type Coin, type Coins } from '@/domain/coins';
import type { GearOwner } from './gearView';
import { MoveCoinsButton } from './MoveCoinsButton';
import type { MoveTargetLists } from './moveDestinations';
import styles from './CoinsSection.module.scss';

interface CoinsSectionProps {
  owner: GearOwner;
  coins: Readonly<Coins>;
  targets: MoveTargetLists;
  playValues: boolean;
  onChange: (coin: Coin, value: number) => void;
}

export function CoinsSection({ owner, coins, targets, playValues, onChange }: CoinsSectionProps) {
  const { t } = useTranslation();

  return (
    <Section title={t('gear.coins')}>
      <div className={styles.card}>
        {COINS.map((coin) =>
          playValues ? (
            <ValidatedField
              key={coin}
              numeric
              label={t(`gear.coinNames.${coin}`)}
              savedText={String(coins[coin])}
              parse={(text) => parseNumberField(text, COIN_LIMITS.amount)}
              onValid={(value) => {
                onChange(coin, value);
              }}
            />
          ) : (
            <Stat key={coin} label={t(`gear.coinNames.${coin}`)} value={String(coins[coin])} />
          ),
        )}
      </div>
      {playValues && <MoveCoinsButton owner={owner} targets={targets} />}
    </Section>
  );
}
