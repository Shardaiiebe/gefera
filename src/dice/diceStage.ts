import type { RollEvent } from 'pollyroll';
import type { DiceTray } from 'pollyroll/render';
import { diceFeelSetting, throwDiceSetting } from '@/platform/device/diceSettings';
import { playingAudio, sleepAudio, wakeAudio } from '@/platform/feedback/audio';
import { buzz } from '@/platform/feedback/vibration';
import { diceSkin } from './physicalDice';
import { createStage } from './stageMachine';

// One canvas and one pollyroll tray for the app session, moved into the dice area of whichever dialog throws, so the
// shaders compile once. pollyroll's frame loop stops once the dice settle, so the idle tray costs nothing.
let canvas: HTMLCanvasElement | null = null;

export function stageCanvas(): HTMLCanvasElement {
  if (canvas === null) {
    canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
  }
  return canvas;
}

export function after(ms: number, run: () => void): () => void {
  const timer = setTimeout(run, ms);
  return () => {
    clearTimeout(timer);
  };
}

function themeColour(name: string): string {
  return getComputedStyle(stageCanvas()).getPropertyValue(name).trim();
}

const stage = createStage<DiceTray, RollEvent>({
  load: () =>
    Promise.all([import('pollyroll/render'), import('pollyroll/sounds')]).then(([{ createDiceTray }, { diceClacks }]) =>
      createDiceTray(stageCanvas(), { reducedMotion: 'auto', clacks: diceClacks, audio: playingAudio }),
    ),
  play: async (tray, event, volume) => {
    if (!stageCanvas().isConnected) {
      return false;
    }
    tray.setSkin(diceSkin({ body: themeColour('--color-accent'), label: themeColour('--color-on-accent') }));
    tray.setSound(volume);
    await tray.playRoll(event);
    return true;
  },
  enabled: throwDiceSetting.read,
  feel: diceFeelSetting.read,
  wakeSound: wakeAudio,
  sleepSound: sleepAudio,
  watchFeel: diceFeelSetting.subscribe,
  buzz,
  reducedMotion: () => matchMedia('(prefers-reduced-motion: reduce)').matches,
  webgl2: () => 'WebGL2RenderingContext' in window,
  after,
});

export const { throws: throwsDice, wake: wakeDice, play: playOnStage, clear: clearStage } = stage;
