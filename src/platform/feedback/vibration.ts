// Does nothing without vibration (WebView2, desktop browsers, iOS). Android WebView needs the VIBRATE permission.
export function buzz(ms: number): void {
  if ('vibrate' in navigator) {
    try {
      navigator.vibrate(ms);
    } catch {
      // A refused buzz is decoration lost, never a broken roll.
    }
  }
}
