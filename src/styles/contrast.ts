const HEX_COLOUR = /^#[0-9a-f]{6}$/i;

function channelLuminance(hex: string): number {
  const c = parseInt(hex, 16) / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(colour: string): number {
  if (!HEX_COLOUR.test(colour)) {
    throw new Error(`Not a #rrggbb colour: ${colour}`);
  }
  const channel = (start: number) => channelLuminance(colour.slice(start, start + 2));
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
