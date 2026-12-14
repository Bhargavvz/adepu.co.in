export const IMAGE_WIDTHS = [480, 960, 1600, 2400] as const

/** The sizes made for an image of this width. Nothing is ever enlarged. */
export const widthsFor = (width: number): number[] => {
  const fitting = IMAGE_WIDTHS.filter((size) => size <= width)
  return fitting.length > 0 ? fitting : [width]
}

export const mediaIdOf = (path: string): string => path.replace(/^media\//, '')
export const srcSet = (path: string, width: number, format: 'avif' | 'webp'): string =>
  widthsFor(width)
    .map((size) => `/${path}/${size}.${format} ${size}w`)
    .join(', ')
/** One size, for places that cannot use srcset. */
export const imageUrl = (path: string, width: number, want = 960): string => {
  const sizes = widthsFor(width)
  return `/${path}/${sizes.find((size) => size >= want) ?? sizes.at(-1)}.webp`
}
