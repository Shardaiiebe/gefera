import type { AllyFields } from '@/domain/ally';
import type { CompanionFields } from '@/domain/companion';
import { newCharacter, type Character } from '@/domain/character';
import { newId } from '@/domain/id';
import { parseName, type Name } from '@/domain/name';
import { testCreature } from '@/domain/testPacks';
import { db } from './db';
import type { Subscribable } from './subscribable';

export function validName(input: string): Name {
  const result = parseName(input);
  if (!result.ok) {
    throw new Error(`Invalid test name: ${input}`);
  }
  return result.name;
}

export function allyFields(name: string): AllyFields {
  return {
    name: validName(name),
    maxHitPoints: 11,
    armorClass: 13,
    speed: '40 ft.',
    initiativeBonus: 2,
    attacks: [{ name: 'Bite', toHit: 4, damage: '2d4 + 2 piercing' }],
    about: '',
  };
}

export function companionFields(): CompanionFields {
  const creature = testCreature('srd-5.1', 'wolf', {
    actions: [{ name: 'Howl', text: 'The wolf howls.', uses: { kind: 'perDay', count: 2 }, timing: 'bonusAction' }],
  });
  return {
    grant: 'srd-5.1:feature:pact-of-the-chain#familiar',
    role: 'familiar',
    state: null,
    nickname: null,
    creature,
    libraryRef: { packId: 'srd-5.1', entryId: creature.id },
    castLevel: 1,
    creatureType: null,
    maxHitPoints: 11,
  };
}

export async function createCharacter(campaignId: string, name: Name): Promise<Character> {
  return db.transaction('rw', db.campaigns, db.characters, async () => {
    if ((await db.campaigns.get(campaignId)) === undefined) {
      throw new Error(`Campaign ${campaignId} does not exist.`);
    }
    const character = newCharacter({ id: newId(), campaignId, name, now: Date.now() });
    await db.characters.add(character);
    return character;
  });
}

export function readOnce<T>(source: Subscribable<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const subscription = source.subscribe({
      next: (value) => {
        resolve(value);
        queueMicrotask(() => {
          subscription.unsubscribe();
        });
      },
      error: reject,
    });
  });
}
