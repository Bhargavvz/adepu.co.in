import { decode } from 'blurhash'

const W = 8
const H = 6

/** Turns a blurhash into a tiny BMP data URI. The browser smooths it while the real photo loads. */
export function blurBackground(hash: string): string | undefined {
  if (hash.length < 6) return undefined
  let pixels: Uint8ClampedArray
  try {
    pixels = decode(hash, W, H)
  } catch {
    return undefined
  }
  const file = Buffer.alloc(54 + W * H * 3)
  file.write('BM')
  file.writeUInt32LE(file.length, 2)
  file.writeUInt32LE(54, 10)
  file.writeUInt32LE(40, 14)
  file.writeInt32LE(W, 18)
  file.writeInt32LE(-H, 22)
  file.writeUInt16LE(1, 26)
  file.writeUInt16LE(24, 28)
  for (let i = 0; i < W * H; i++) {
    file[54 + i * 3] = pixels[i * 4 + 2] ?? 0
    file[55 + i * 3] = pixels[i * 4 + 1] ?? 0
    file[56 + i * 3] = pixels[i * 4] ?? 0
  }
  return `url(data:image/bmp;base64,${file.toString('base64')}) center / cover`
}
