import { newAlly, withAllyFields, type Ally, type AllyFields } from '@/domain/ally';
import { isStorableAlly } from '@/domain/backup';
import type { Campaign } from '@/domain/campaign';
import { newId } from '@/domain/id';
import { inListOrder, sameConditions, type Condition } from '@/rules/conditions';
import { applyHitPoints, canApplyHitPoints, type HitPointDirection } from '@/rules/hitPoints';
import { db } from './db';
import { live } from './live';
import type { Subscribable } from './subscribable';

async function getAlly(id: string): Promise<Ally> {
  const ally = await db.allies.get(id);
  if (ally === undefined) {
    throw new Error(`Ally ${id} does not exist.`);
  }
  return ally;
}

async function putAlly(ally: Ally): Promise<void> {
  if (!isStorableAlly(ally)) {
    throw new Error('Invalid ally.');
  }
  await db.allies.put(ally);
}

export function createAlly(campaignId: string, fields: AllyFields): Promise<Ally> {
  return db.transaction('rw', db.campaigns, db.allies, async () => {
    if ((await db.campaigns.get(campaignId)) === undefined) {
      throw new Error(`Campaign ${campaignId} does not exist.`);
    }
    const ally = newAlly({ id: newId(), campaignId, fields, now: Date.now() });
    await putAlly(ally);
    return ally;
  });
}

export async function editAlly(id: string, fields: AllyFields): Promise<void> {
  await db.transaction('rw', db.allies, async () => {
    const edited = withAllyFields(await getAlly(id), fields, Date.now());
    if (edited !== null) {
      await putAlly(edited);
    }
  });
}

// Reads the ally inside the transaction, so quick taps each count from the value the one before saved.
export async function adjustAllyHitPoints(id: string, direction: HitPointDirection, amount: number): Promise<void> {
  await db.transaction('rw', db.allies, async () => {
    const ally = await getAlly(id);
    if (canApplyHitPoints(ally.hitPoints, direction)) {
      await putAlly({ ...ally, hitPoints: applyHitPoints(ally.hitPoints, direction, amount), updatedAt: Date.now() });
    }
  });
}

export async function setAllyHitPoints(id: string, part: 'current' | 'temporary', value: number): Promise<void> {
  await db.transaction('rw', db.allies, async () => {
    const ally = await getAlly(id);
    if (ally.hitPoints[part] !== value) {
      await putAlly({ ...ally, hitPoints: { ...ally.hitPoints, [part]: value }, updatedAt: Date.now() });
    }
  });
}

export async function setAllyAside(id: string, setAside: boolean): Promise<void> {
  await db.transaction('rw', db.allies, async () => {
    const ally = await getAlly(id);
    if (ally.setAside !== setAside) {
      await putAlly({ ...ally, setAside, updatedAt: Date.now() });
    }
  });
}

export async function setAllyConditions(id: string, conditions: readonly Condition[]): Promise<void> {
  await db.transaction('rw', db.allies, async () => {
    const ally = await getAlly(id);
    if (!sameConditions(ally.conditions, conditions)) {
      await putAlly({ ...ally, conditions: inListOrder(conditions), updatedAt: Date.now() });
    }
  });
}

export async function deleteAlly(id: string): Promise<void> {
  await db.allies.delete(id);
}

export interface AllyWithCampaign {
  ally: Ally;
  campaign: Campaign;
}

export function watchAlly(id: string): Subscribable<AllyWithCampaign | undefined> {
  return live(() =>
    db.transaction('r', db.campaigns, db.allies, async () => {
      const ally = await db.allies.get(id);
      const campaign = ally === undefined ? undefined : await db.campaigns.get(ally.campaignId);
      return ally === undefined || campaign === undefined ? undefined : { ally, campaign };
    }),
  );
}
