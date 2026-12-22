// The part of pdfkit 0.21 that pdfRender.ts uses. pdfkit ships no types.
declare module 'pdfkit' {
  export interface StandardFontData {
    readonly name: string;
  }

  export interface PDFDocumentOptions {
    size: [number, number];
    margin: number;
    autoFirstPage: boolean;
    compress: boolean;
    font: string | null;
    info: { Title: string };
  }

  // fontkit feature tags; false turns off one that is on by default.
  export type TextFeatures = Readonly<Record<string, boolean>>;

  export interface TextOptions {
    lineBreak: boolean;
    baseline: 'alphabetic';
    fill: boolean;
    stroke: boolean;
    features: TextFeatures;
  }

  export class PDFDocument {
    constructor(options: PDFDocumentOptions);
    registerFont(name: string, src: Uint8Array | string, family?: string): this;
    font(name: string): this;
    fontSize(size: number): this;
    widthOfString(text: string, options: { features: TextFeatures }): number;
    text(text: string, x: number, y: number, options: TextOptions): this;
    addPage(): this;
    lineWidth(width: number): this;
    moveTo(x: number, y: number): this;
    lineTo(x: number, y: number): this;
    rect(x: number, y: number, width: number, height: number): this;
    roundedRect(x: number, y: number, width: number, height: number, radius: number): this;
    circle(x: number, y: number, radius: number): this;
    fillColor(color: string): this;
    strokeColor(color: string): this;
    fill(): this;
    stroke(): this;
    on(event: 'data', listener: (chunk: Uint8Array) => void): this;
    on(event: 'end', listener: () => void): this;
    on(event: 'error', listener: (error: unknown) => void): this;
    end(): void;
  }

  export function registerStdFonts(...fonts: StandardFontData[]): void;
}

declare module 'pdfkit/standard-fonts/Helvetica' {
  const font: import('pdfkit').StandardFontData;
  export default font;
}

declare module 'pdfkit/standard-fonts/HelveticaBold' {
  const font: import('pdfkit').StandardFontData;
  export default font;
}

declare module 'pdfkit/standard-fonts/TimesRoman' {
  const font: import('pdfkit').StandardFontData;
  export default font;
}

declare module 'pdfkit/standard-fonts/TimesBold' {
  const font: import('pdfkit').StandardFontData;
  export default font;
}
