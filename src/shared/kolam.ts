import { seeded } from './random'

/**
 * A sikku kolam: one dot grid with lines that loop around every dot.
 *
 * Each dot sits in a square cell. The line passes through the middle of each side of the cell. Between two
 * cells it either crosses into the neighbour or turns back; at the outer edge it always turns back. Choosing
 * crossings that mirror left to right and top to bottom, from a seeded generator gives each person their own closed pattern.
 */
export interface Kolam {
  size: number
  dots: { x: number; y: number }[]
  /** One closed SVG path per loop. */
  loops: string[]
}

type Side = 0 | 1 | 2 | 3 // north, east, south, west
const STEP: readonly (readonly [number, number])[] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
]
type Grid = (x: number, y: number, radius: number) => boolean
const GRIDS: readonly Grid[] = [
  (x, y, r) => x + y <= r, // diamond
  (x, y, r) => Math.max(x, y) < r, // square
  (x, y, r) => x * x + y * y <= r * r + 1, // round
  (x, y, r) => Math.max(x, y) <= r && Math.min(x, y) <= 1, // cross
  (x, y, r) => Math.max(x, y) < r || (Math.max(x, y) === r && Math.min(x, y) === 0), // square with four points
]
const opposite = (side: Side) => ((side + 2) % 4) as Side

export function kolam(seed: string, radius = 3): Kolam {
  const random = seeded(`kolam:${seed}`)
  const span = radius * 2 + 1
  const unit = 10
  const size = (span + 1) * unit
  // Small kolams stand for people, so each also gets one of five dot grids. Large ones are always a diamond.
  const grid = radius > 4 ? GRIDS[0] : GRIDS[Math.floor(seeded(`grid:${seed}`)() * GRIDS.length)]
  const inside = (x: number, y: number) => (grid as Grid)(Math.abs(x), Math.abs(y), radius)

  // One decision per set of mirrored edges, so the pattern mirrors both ways.
  const decisions = new Map<string, boolean>()
  const crosses = (x: number, y: number, side: Side): boolean => {
    const [dx, dy] = STEP[side] as readonly [number, number]
    if (!inside(x + dx, y + dy)) return false
    const key = `${Math.abs(2 * x + dx)}:${Math.abs(2 * y + dy)}`
    let decision = decisions.get(key)
    if (decision === undefined) {
      decision = random() < 0.66
      decisions.set(key, decision)
    }
    return decision
  }

  const point = (x: number, y: number, side: Side) => {
    const [dx, dy] = STEP[side] as readonly [number, number]
    return { x: size / 2 + (x + dx / 2) * unit, y: size / 2 + (y + dy / 2) * unit }
  }

  const cells: { x: number; y: number }[] = []
  for (let y = -radius; y <= radius; y++)
    for (let x = -radius; x <= radius; x++) if (inside(x, y)) cells.push({ x, y })

  const seen = new Set<string>()
  const arcKey = (x: number, y: number, a: Side, b: Side) => `${x},${y},${Math.min(a, b)}${Math.max(a, b)}`
  const loops: string[] = []
  const n = (value: number) => Number(value.toFixed(2))

  for (const cell of cells) {
    for (const start of [0, 1, 2, 3] as const) {
      let { x, y } = cell
      let from: Side = start
      let to = ((start + 1) % 4) as Side
      if (seen.has(arcKey(x, y, from, to))) continue

      const first = point(x, y, from)
      let path = `M${n(first.x)} ${n(first.y)}`
      while (!seen.has(arcKey(x, y, from, to))) {
        seen.add(arcKey(x, y, from, to))
        const a = point(x, y, from)
        const b = point(x, y, to)
        // A crossing meets the edge at 45 degrees; a turn runs along it.
        const control = (side: Side, towards: Side) => {
          const [ox, oy] = STEP[side] as readonly [number, number]
          const [tx, ty] = STEP[towards] as readonly [number, number]
          const inward = crosses(x, y, side) ? 0.2 : 0
          return { x: (tx * 0.28 - ox * inward) * unit, y: (ty * 0.28 - oy * inward) * unit }
        }
        const c1 = control(from, to)
        const c2 = control(to, from)
        path += `C${n(a.x + c1.x)} ${n(a.y + c1.y)} ${n(b.x + c2.x)} ${n(b.y + c2.y)} ${n(b.x)} ${n(b.y)}`

        // Leaving through `to`, the line keeps drifting away from `from`.
        const drift = opposite(from)
        if (crosses(x, y, to)) {
          const [dx, dy] = STEP[to] as readonly [number, number]
          x += dx
          y += dy
          from = opposite(to)
        } else {
          from = to
        }
        to = drift
      }
      loops.push(`${path}Z`)
    }
  }

  return { size, loops, dots: cells.map(({ x, y }) => ({ x: size / 2 + x * unit, y: size / 2 + y * unit })) }
}

export function kolamSvg(seed: string, color: string, radius = 3): string {
  const { size, dots, loops } = kolam(seed, radius)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size * 4}" height="${size * 4}"><g fill="none" stroke="${color}" stroke-width="0.9">${loops.map((d) => `<path d="${d}"/>`).join('')}</g><g fill="${color}">${dots.map((p) => `<circle cx="${p.x}" cy="${p.y}" r="0.95"/>`).join('')}</g></svg>`
}
