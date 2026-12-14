declare module 'heic-convert' {
  export default function convert(options: {
    buffer: ArrayBuffer
    format: 'JPEG' | 'PNG'
    quality?: number
  }): Promise<ArrayBuffer>
}
