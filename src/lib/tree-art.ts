import { seeded } from '@/shared/random'

export interface Leaf<T> {
  x: number
  y: number
  angle: number
  bough: number
  item: T
}
export interface Stroke {
  d: string
  width: number
  /** -1 for roots and trunk, otherwise the index of the bough. */
  bough: number
  /** 0 at the roots, 1 at the last twig. Decides when a stroke draws itself. */
  at: number
}

export const TREE_VIEW = { width: 800, height: 860 }
export const LEAF_PATH = 'M0 0C9-15 33-19 52-3C35 11 12 12 0 0ZM3-.6C18-5 33-5.500 45-3.200'

const rad = (degrees: number) => (degrees * Math.PI) / 180
const n = (value: number) => Math.round(value * 10) / 10

/**
 * The olive tree: roots, a trunk, five boughs, and one leaf per person. The first group sits on the trunk
 * (the grandparents), every other group on its own bough. The supplied logo can replace this drawing later.
 */
export function growTree<T>(groups: T[][]): { strokes: Stroke[]; leaves: Leaf<T>[] } {
  const random = seeded('adepu-1975')
  const strokes: Stroke[] = []
  const leaves: Leaf<T>[] = []
  const [trunk = [], ...boughs] = groups

  for (const [dx, dy] of [
    [-190, 62],
    [-118, 92],
    [-46, 104],
    [38, 106],
    [124, 88],
    [196, 58],
  ] as const) {
    strokes.push({
      d: `M${400 + dx / 14} 742C${400 + dx * 0.2} ${748 + dy * 0.3} ${400 + dx * 0.55} ${742 + dy * 0.4} ${400 + dx} ${742 + dy}`,
      width: 5,
      bough: -1,
      at: 0,
    })
  }
  strokes.push(
    { d: 'M386 746C380 660 398 600 388 520C384 480 392 450 400 418', width: 9, bough: -1, at: 0.12 },
    { d: 'M414 746C424 668 404 606 414 528C418 486 408 452 400 418', width: 9, bough: -1, at: 0.12 },
  )

  trunk.forEach((item, i) => {
    const side = i % 2 ? 1 : -1
    const y = 596 - i * 8
    strokes.push({
      d: `M${400 + side * 8} ${y + 14}Q${400 + side * 22} ${y + 8} ${400 + side * 34} ${y}`,
      width: 3,
      bough: -1,
      at: 0.3,
    })
    leaves.push({ x: 400 + side * 34, y, angle: side > 0 ? -24 : 204, bough: -1, item })
  })

  boughs.forEach((people, bough) => {
    const spread = boughs.length > 1 ? bough / (boughs.length - 1) : 0.5
    const edge = Math.abs(spread - 0.5) * 2
    const angle = -162 + spread * 144
    const length = 330 - edge * 30
    const from = { x: 400, y: 420 + edge * 92 }
    const to = { x: from.x + Math.cos(rad(angle)) * length, y: from.y + Math.sin(rad(angle)) * length }
    const bend = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 - 52 * edge }
    strokes.push({
      d: `M${n(from.x)} ${n(from.y)}Q${n(bend.x)} ${n(bend.y)} ${n(to.x)} ${n(to.y)}`,
      width: 5,
      bough,
      at: 0.4,
    })

    people.forEach((item, i) => {
      const last = i === people.length - 1
      const p = last ? 1 : 0.42 + (i / Math.max(1, people.length - 1)) * 0.56
      const x = (1 - p) ** 2 * from.x + 2 * (1 - p) * p * bend.x + p ** 2 * to.x
      const y = (1 - p) ** 2 * from.y + 2 * (1 - p) * p * bend.y + p ** 2 * to.y
      const heading =
        (Math.atan2(
          (1 - p) * (bend.y - from.y) + p * (to.y - bend.y),
          (1 - p) * (bend.x - from.x) + p * (to.x - bend.x),
        ) *
          180) /
        Math.PI
      const turn = last ? 0 : (i % 2 ? 1 : -1) * (48 + random() * 16)
      const twig = last ? 0 : 26 + random() * 12
      const tip = { x: x + Math.cos(rad(heading + turn)) * twig, y: y + Math.sin(rad(heading + turn)) * twig }
      if (!last)
        strokes.push({ d: `M${n(x)} ${n(y)}L${n(tip.x)} ${n(tip.y)}`, width: 3, bough, at: 0.6 + p * 0.2 })
      leaves.push({ x: n(tip.x), y: n(tip.y), angle: n(heading + turn * 0.8), bough, item })
    })
  })

  return { strokes, leaves }
}
