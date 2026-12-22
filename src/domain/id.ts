const UUID_BYTE_LENGTH = 16;

export function formatUuidV4(bytes: Uint8Array): string {
  if (bytes.length !== UUID_BYTE_LENGTH) {
    throw new RangeError(`A UUID needs ${String(UUID_BYTE_LENGTH)} bytes, got ${String(bytes.length)}.`);
  }
  const hex = Array.from(bytes, (byte, index) => withVersionAndVariant(byte, index).toString(16).padStart(2, '0')).join(
    '',
  );
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function withVersionAndVariant(byte: number, index: number): number {
  if (index === 6) {
    return (byte & 0x0f) | 0x40;
  }
  if (index === 8) {
    return (byte & 0x3f) | 0x80;
  }
  return byte;
}

const RANDOM_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// Whether a slug is an id newId made, as a homebrew entry's is, so it names nothing.
export function isRandomId(slug: string): boolean {
  return RANDOM_ID.test(slug);
}

// Not crypto.randomUUID(): it only exists in secure contexts, and phone dev runs on plain http.
export function newId(): string {
  return formatUuidV4(crypto.getRandomValues(new Uint8Array(UUID_BYTE_LENGTH)));
}
