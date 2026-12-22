import { Channel, invoke } from '@tauri-apps/api/core';

const MAXIMIZE_BUTTON_COMMAND = 'plugin:title-bar|set_maximize_button';

export interface ButtonPlace {
  right: number;
  width: number;
  height: number;
}

async function currentWindow() {
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  return getCurrentWindow();
}

export async function minimizeWindow(): Promise<void> {
  await (await currentWindow()).minimize();
}

export async function toggleMaximizeWindow(): Promise<void> {
  await (await currentWindow()).toggleMaximize();
}

export async function closeWindow(): Promise<void> {
  await (await currentWindow()).close();
}

export async function isWindowMaximized(): Promise<boolean> {
  return (await currentWindow()).isMaximized();
}

export function maximizeButtonPlace(
  rect: Pick<DOMRectReadOnly, 'right' | 'width' | 'height'>,
  viewportWidth: number,
): ButtonPlace {
  return { right: viewportWidth - rect.right, width: rect.width, height: rect.height };
}

// A native overlay takes the mouse over the maximise button, so Windows shows snap layouts; it reports hover.
export async function attachMaximizeButton(place: ButtonPlace, onHover: (hover: boolean) => void): Promise<void> {
  await invoke(MAXIMIZE_BUTTON_COMMAND, { ...place, onHover: new Channel<boolean>(onHover) });
}
