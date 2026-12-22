import { describe, expect, it } from 'vitest';
import { formatUuidV4, isRandomId, newId } from './id';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('formatUuidV4', () => {
  it('formats sixteen bytes as lowercase 8-4-4-4-12 hex', () => {
    const bytes = Uint8Array.from([
      0x01, 0x23, 0x45, 0x67, 0x89, 0xab, 0x4d, 0xef, 0x81, 0x23, 0x45, 0x67, 0x89, 0xab, 0xcd, 0xef,
    ]);
    expect(formatUuidV4(bytes)).toBe('01234567-89ab-4def-8123-456789abcdef');
  });

  it('sets the version to 4 and the variant to 10', () => {
    expect(formatUuidV4(new Uint8Array(16).fill(0xff))).toBe('ffffffff-ffff-4fff-bfff-ffffffffffff');
    expect(formatUuidV4(new Uint8Array(16))).toBe('00000000-0000-4000-8000-000000000000');
  });

  it('does not change the input bytes', () => {
    const bytes = new Uint8Array(16).fill(0xff);
    formatUuidV4(bytes);
    expect(Array.from(bytes)).toEqual(new Array<number>(16).fill(0xff));
  });

  it.each([0, 15, 17])('rejects %i bytes', (length) => {
    expect(() => formatUuidV4(new Uint8Array(length))).toThrow(RangeError);
  });
});

describe('newId', () => {
  it('returns a version 4 UUID', () => {
    expect(newId()).toMatch(UUID_V4);
  });

  it('returns a different id each time', () => {
    expect(newId()).not.toBe(newId());
  });

  it('tells its ids from slugs and plain text', () => {
    expect(isRandomId(newId())).toBe(true);
    expect(isRandomId('gift-of-the-deep')).toBe(false);
    expect(isRandomId('Vehicles (land)')).toBe(false);
  });
});
