// 32 lowercase hex characters: the throw seed of a pollyroll roll event, which only shapes the motion.
export function randomSeed(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
