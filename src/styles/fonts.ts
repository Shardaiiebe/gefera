import {
  Alegreya,
  Alegreya_Sans,
  Atkinson_Hyperlegible,
  EB_Garamond,
  Grenze,
  Grenze_Gotisch,
  IM_Fell_English,
  Uncial_Antiqua,
} from 'next/font/google';

const uncialAntiqua = Uncial_Antiqua({
  weight: '400',
  variable: '--font-uncial-antiqua',
  preload: false,
  display: 'block',
});

const alegreyaSans = Alegreya_Sans({
  weight: ['400', '700'],
  variable: '--font-alegreya-sans',
  preload: false,
  display: 'block',
});

const alegreya = Alegreya({
  variable: '--font-alegreya',
  preload: false,
  display: 'block',
});

const atkinsonHyperlegible = Atkinson_Hyperlegible({
  weight: ['400', '700'],
  variable: '--font-atkinson-hyperlegible',
  preload: false,
  display: 'block',
});

const imFellEnglish = IM_Fell_English({
  weight: '400',
  variable: '--font-im-fell-english',
  preload: false,
  display: 'block',
});

const ebGaramond = EB_Garamond({
  variable: '--font-eb-garamond',
  preload: false,
  display: 'block',
});

const grenzeGotisch = Grenze_Gotisch({
  variable: '--font-grenze-gotisch',
  preload: false,
  display: 'block',
});

const grenze = Grenze({
  variable: '--font-grenze',
  preload: false,
  display: 'block',
});

export const fontVariables = [
  uncialAntiqua,
  alegreyaSans,
  alegreya,
  atkinsonHyperlegible,
  imFellEnglish,
  ebGaramond,
  grenzeGotisch,
  grenze,
]
  .map((font) => font.variable)
  .join(' ');
