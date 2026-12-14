import { fontData } from 'astro:assets'

/** True once public/fonts/family-hand.woff2 exists and the config has picked it up. */
export const hasHandFont = '--font-family-hand' in fontData
