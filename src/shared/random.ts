/** Small seeded generator: the same seed always gives the same sequence, on the server and in the browser. */
export function seeded(seed: string): () => number {
  let h = 2166136261
  for (const char of seed) h = Math.imul(h ^ (char.codePointAt(0) ?? 0), 16777619)
  return () => {
    h = (h + 0x6d2b79f5) | 0
    let t = Math.imul(h ^ (h >>> 15), 1 | h)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A stable tilt in degrees for a photo print. */
export const tilt = (seed: string, max = 1.8): number =>
  Math.round((seeded(seed)() * 2 - 1) * max * 100) / 100
