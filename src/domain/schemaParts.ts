import { z } from './zodConfig';
import type { Range } from './character';
import { PLAY_LIMITS } from './play';

export const timestamp = z.int().nonnegative();

export const ranged = ({ min, max }: Range) => z.int().min(min).max(max);

export const unique = (values: readonly string[]) => new Set(values).size === values.length;

const recoverAmountSchema = z.union([
  z.strictObject({ kind: z.literal('all') }),
  z.strictObject({ kind: z.literal('fixed'), amount: ranged(PLAY_LIMITS.recoverAmount) }),
  z.strictObject({ kind: z.literal('entered') }),
]);

export const recoverySchema = z.union([
  z.strictObject({ on: z.enum(['shortRest', 'dawn']), amount: recoverAmountSchema }),
  z.strictObject({
    on: z.literal('longRest'),
    amount: recoverAmountSchema,
    onShortRest: ranged(PLAY_LIMITS.recoverAmount).nullable(),
  }),
  z.strictObject({ on: z.literal('manual') }),
]);
