import { growTree, LEAF_PATH } from './tree-art'

const BRANCHES = ['#7c5e3c', '#6b7c5c', '#5c6b7c', '#7c5c6b', '#5c7c6b']
// Solid versions of the festival accents in global.css.
const FESTIVAL: Record<string, string> = {
  sankranti: '#4f7a2b',
  ugadi: '#5f7a1f',
  dasara: '#9e2a2b',
  diwali: '#b3720c',
}

/** The olive tree with few, large leaves, so it still reads at 16 pixels. `room` is the empty margin around it. */
export function iconSvg({
  festival,
  room = 40,
  size = 64,
}: {
  festival?: string
  room?: number
  size?: number
} = {}): string {
  const { strokes, leaves } = growTree([[], ...BRANCHES.map(() => [1, 1, 1])])
  const color = (bough: number) =>
    (festival && FESTIVAL[festival]) || (bough < 0 ? '#6e4d32' : BRANCHES[bough]) || '#6e4d32'
  const box = 800 + room * 2
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-room} ${-room} ${box} ${box}" width="${size}" height="${size}"><rect x="${-room}" y="${-room}" width="${box}" height="${box}" fill="#f6f0e4"/><g transform="translate(0 -35)"><g fill="none" stroke-linecap="round">${strokes
    .map((s) => `<path d="${s.d}" stroke="${color(s.bough)}" stroke-width="${s.width * 3.2}"/>`)
    .join('')}</g>${leaves
    .map(
      (l) =>
        `<path d="${LEAF_PATH}" transform="translate(${l.x} ${l.y}) rotate(${l.angle}) scale(2.6)" fill="${color(l.bough)}"/>`,
    )
    .join('')}</g></svg>`
}
