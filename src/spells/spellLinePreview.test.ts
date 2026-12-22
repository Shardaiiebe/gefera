import { describe, expect, it } from 'vitest';
import { i18n } from '@/i18n/i18n';
import type { SpellLineData } from '@/rules/spellLine';
import { previewContext, spellLinePreview } from './spellLinePreview';

const t = i18n.t;

const preview = (data: SpellLineData) => spellLinePreview(data, t).map((parts) => parts.join(' · '));

describe('spell line preview', () => {
  it("shows a spell at its own level with its growth and at 9th, a +3 caster's numbers at each", () => {
    const fireball: SpellLineData = {
      level: 3,
      save: { ability: 'dex', success: 'half' },
      damage: { rolls: [{ type: 'fire', atSlotLevel: { 3: '8d6', 4: '9d6', 5: '10d6', 6: '11d6', 7: '12d6', 8: '13d6', 9: '14d6' } }] },
    };
    expect(preview(fireball)).toEqual(['Level 3 · DC 14 DEX · 8d6 fire · half on save · +1d6 per slot level', 'Level 9 · DC 17 DEX · 14d6 fire · half on save']);
  });

  it('shows a cantrip at character level 1 and 17, with its condition', () => {
    const lash: SpellLineData = {
      level: 0,
      attack: 'ranged',
      damage: { rolls: [{ type: 'cold', atCharacterLevel: { 1: '1d8', 5: '2d8', 11: '3d8', 17: '4d8' } }] },
      conditions: ['prone'],
    };
    expect(preview(lash)).toEqual(['Character level 1 · +5 to hit · 1d8 cold · prone', 'Character level 17 · +9 to hit · 4d8 cold · prone']);
  });

  it('shows a 9th-level spell once, adds the modifier where the line says, and leaves out a level with nothing', () => {
    expect(preview({ level: 9, heal: { kind: 'hitPoints', atSlotLevel: { 9: '700' } } })).toEqual(['Level 9 · 700 hit points']);
    expect(preview({ level: 1, heal: { kind: 'hitPoints', atSlotLevel: { 1: '1d8', 2: '2d8' }, plusModifier: true } })).toEqual([
      'Level 1 · 1d8 + 3 hit points · +1d8 per slot level',
      'Level 9 · 2d8 + 3 hit points',
    ]);
    expect(preview({ level: 0, attack: 'weapon', damage: { rolls: [{ type: 'thunder', atCharacterLevel: { 5: '1d8', 17: '3d8' } }] } })).toEqual([
      'Character level 1 · On a weapon hit',
      'Character level 17 · On a weapon hit · +3d8 thunder',
    ]);
    expect(preview({ level: 2 })).toEqual([]);
  });

  it('reads with a +3 modifier and the proficiency of the character level', () => {
    expect(previewContext(3, 5)).toMatchObject({ attack: 6, dc: 14, modifier: 3, characterLevel: 5, baseLevel: 3, higherSlots: true });
  });
});
