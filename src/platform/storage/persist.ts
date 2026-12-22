let request: Promise<void> | undefined;

export function requestPersistentStorage(): Promise<void> {
  request ??= persist();
  return request;
}

async function persist(): Promise<void> {
  // navigator.storage is secure-context only, so it is missing on the plain-http phone dev origin.
  if (!('storage' in navigator) || !('persist' in navigator.storage)) {
    return;
  }
  await navigator.storage.persist();
}
