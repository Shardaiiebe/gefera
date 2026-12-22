let context: AudioContext | null = null;
let awake: AudioContext | null = null;
let wakes = 0;

// Browsers start sound only after a tap (autoplay rules), so call this inside the tap that will make a sound.
export function wakeAudio(): void {
  try {
    context ??= new AudioContext();
  } catch {
    // Sound is decoration: a device without Web Audio, or one that refuses it, rolls in silence.
    return;
  }
  const woken = context;
  wakes += 1;
  const wake = wakes;
  awake = woken;
  if (woken.state !== 'running' && woken.state !== 'closed') {
    woken.resume().catch(() => {
      if (wake === wakes) {
        awake = null;
      }
    });
  }
}

// Holds the sound until the next wakeAudio.
export function sleepAudio(): void {
  wakes += 1;
  awake = null;
  if (context !== null && context.state !== 'closed') {
    context.suspend().catch(() => undefined);
  }
}

// The context from the tap on, before it reports running: sounds are timed from its clock, so a late start skips only
// the sounds already past.
export function playingAudio(): AudioContext | null {
  return awake?.state === 'closed' ? null : awake;
}
