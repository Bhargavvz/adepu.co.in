import { hierarchy, tree } from 'd3-hierarchy'
import type { Family } from '@/shared/kinship'

export interface PlacedPerson {
  id: string
  x: number
  y: number
}
export interface PlacedLink {
  /** The child this line leads to. */
  child: string
  d: string
}
export interface PlacedCouple {
  key: string
  x1: number
  x2: number
  y: number
}
export interface TreeLayout {
  people: PlacedPerson[]
  links: PlacedLink[]
  couples: PlacedCouple[]
  box: { x: number; y: number; width: number; height: number }
}

interface Unit {
  id: string
  spouse: string | null
  children: Unit[]
}

const PERSON = 118
const LEVEL = 250
export const coupleKey = (a: string, b: string) => [a, b].sort().join('+')

/**
 * Grandparents at the root, grandchildren at the top, like the tree in the logo. Each couple is one unit, so
 * a husband or wife always stands next to their partner.
 */
export function layoutTree(family: Family, rootId: string): TreeLayout {
  const unit = (id: string): Unit => ({
    id,
    spouse: family.spouses(id)[0] ?? null,
    children: family.children(id).map(unit),
  })
  const width = (node: Unit) => (node.spouse ? PERSON * 2 : PERSON)
  const root = tree<Unit>()
    .nodeSize([1, LEVEL])
    .separation((a, b) => (width(a.data) + width(b.data)) / 2 + (a.parent === b.parent ? 10 : 46))(
    hierarchy(unit(rootId)),
  )

  const people: PlacedPerson[] = []
  const links: PlacedLink[] = []
  const couples: PlacedCouple[] = []
  for (const node of root.descendants()) {
    const { id, spouse } = node.data
    const x = node.x
    const y = -node.y
    const own = spouse ? x - PERSON / 2 : x
    people.push({ id, x: own, y })
    if (spouse) {
      people.push({ id: spouse, x: x + PERSON / 2, y })
      couples.push({ key: coupleKey(id, spouse), x1: own, x2: x + PERSON / 2, y })
    }
    if (node.parent) {
      const from = { x: node.parent.x, y: -node.parent.y }
      const top = y + 74
      links.push({
        child: id,
        d: `M${from.x} ${from.y - 2}C${from.x} ${from.y - 130} ${own} ${top + 90} ${own} ${top}`,
      })
    }
  }

  const xs = people.map((p) => p.x)
  const ys = people.map((p) => p.y)
  const box = { x: Math.min(...xs) - 90, y: Math.min(...ys) - 80 }
  return {
    people,
    links,
    couples,
    box: { ...box, width: Math.max(...xs) + 90 - box.x, height: Math.max(...ys) + 120 - box.y },
  }
}

/** The lines to light up for a path of people. */
export function pathEdges(family: Family, path: string[]): Set<string> {
  const edges = new Set<string>()
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1] as string
    const b = path[i] as string
    if (family.children(a).includes(b)) edges.add(b)
    else if (family.children(b).includes(a)) edges.add(a)
    else if (family.spouses(a).includes(b)) edges.add(coupleKey(a, b))
    else {
      // Brothers and sisters meet at their parents.
      edges.add(a)
      edges.add(b)
    }
  }
  return edges
}
