import { Aref_Ruqaa, Cormorant_Garamond, IBM_Plex_Sans_Arabic, Manrope, Markazi_Text, Pinyon_Script } from 'next/font/google';

// Stacks list the Latin font first, then the Arabic one. No metric fallbacks: they contain Arabic letters and would win over the Arabic fonts.
const cormorant = Cormorant_Garamond({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--f-serif', display: 'swap', adjustFontFallback: false });
const manrope = Manrope({ subsets: ['latin'], variable: '--f-sans', display: 'swap', adjustFontFallback: false });
const pinyon = Pinyon_Script({ subsets: ['latin'], weight: '400', variable: '--f-script', display: 'swap', preload: false, adjustFontFallback: false });
const markazi = Markazi_Text({ subsets: ['arabic'], variable: '--f-serif-ar', display: 'swap', preload: false, adjustFontFallback: false });
const plex = IBM_Plex_Sans_Arabic({ subsets: ['arabic'], weight: ['400', '500', '600'], variable: '--f-sans-ar', display: 'swap', preload: false, adjustFontFallback: false });
const ruqaa = Aref_Ruqaa({ subsets: ['arabic'], weight: '400', variable: '--f-script-ar', display: 'swap', preload: false, adjustFontFallback: false });

export const fontVars = [cormorant, manrope, pinyon, markazi, plex, ruqaa].map((f) => f.variable).join(' ');
