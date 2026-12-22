declare const nameBrand: unique symbol;

export type Name = string & { readonly [nameBrand]: true };

export type NameError = 'empty' | 'tooLong';

export type NameResult = { ok: true; name: Name } | { ok: false; reason: NameError };

export const NAME_MAX_LENGTH = 100;

export function parseName(input: string): NameResult {
  const name = input.trim();
  if (name === '') {
    return { ok: false, reason: 'empty' };
  }
  // UTF-16 code units, the same measure the input's maxLength uses.
  if (name.length > NAME_MAX_LENGTH) {
    return { ok: false, reason: 'tooLong' };
  }
  return { ok: true, name: name as Name };
}
