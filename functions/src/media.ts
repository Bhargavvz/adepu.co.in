import { encode } from 'blurhash'
import exifr from 'exifr'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'
import { getStorage } from 'firebase-admin/storage'
import { logger } from 'firebase-functions'
import { onObjectFinalized } from 'firebase-functions/storage'
import convertHeic from 'heic-convert'
import sharp, { type Sharp } from 'sharp'
import { today } from '../../src/shared/dates'
import { widthsFor } from '../../src/shared/images'

const CLEANED = 'gps-removed'

async function takenOn(file: Buffer): Promise<string | null> {
  const exif = await exifr.parse(file, ['DateTimeOriginal']).catch(() => null)
  const date: unknown = exif?.DateTimeOriginal
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return null
  // Cameras write local time without a zone, and exifr reads it in this machine's zone. These parts undo that.
  const day = [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
  return day <= today() ? day : null
}

async function blurhashOf(image: Sharp): Promise<string> {
  const { data, info } = await image
    .clone()
    .resize(32, 32, { fit: 'inside' })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  return encode(new Uint8ClampedArray(data), info.width, info.height, 4, 3)
}

/** Turns an upload into AVIF and WebP sizes, reads its date, and removes the place it was taken. */
export const onMediaUploaded = onObjectFinalized(
  { memory: '2GiB', cpu: 2, timeoutSeconds: 300, concurrency: 1 },
  async ({ data: object }) => {
    const [, uid, mediaId] = /^originals\/([^/]+)\/([^/]+)$/.exec(object.name) ?? []
    if (!uid || !mediaId || object.metadata?.[CLEANED]) return

    const bucket = getStorage().bucket(object.bucket)
    const original = bucket.file(object.name)
    const ref = getFirestore().collection('media').doc(mediaId)
    const media = await ref.get()
    if (!media.exists || media.get('uploadedBy') !== uid) {
      logger.warn('Upload without a matching media document', { mediaId })
      await original.delete({ ignoreNotFound: true })
      return
    }
    const done = { path: object.name, processing: 'ready', updatedAt: FieldValue.serverTimestamp() }

    try {
      if (media.get('type') === 'video') {
        await ref.update(done)
        return
      }

      const [upload] = await original.download()
      const takenAt = await takenOn(upload)
      const isHeic = /hei[cf]$/.test(object.contentType ?? '')
      const file = isHeic
        ? Buffer.from(
            await convertHeic({ buffer: upload as unknown as ArrayBuffer, format: 'JPEG', quality: 0.95 }),
          )
        : upload

      // rotate() applies the camera's orientation. sharp drops all other metadata, GPS included.
      const { data: upright, info } = await sharp(file, { limitInputPixels: 120_000_000 })
        .rotate()
        .jpeg({ quality: 95, chromaSubsampling: '4:4:4' })
        .toBuffer({ resolveWithObject: true })
      const image = sharp(upright)
      const widths = widthsFor(info.width)

      for (const width of widths) {
        const sized = image.clone().resize({ width, withoutEnlargement: true })
        const [avif, webp] = await Promise.all([
          sized.clone().avif({ quality: 52 }).toBuffer(),
          sized.clone().webp({ quality: 76 }).toBuffer(),
        ])
        await Promise.all([
          bucket
            .file(`media/${mediaId}/${width}.avif`)
            .save(avif, { contentType: 'image/avif', resumable: false }),
          bucket
            .file(`media/${mediaId}/${width}.webp`)
            .save(webp, { contentType: 'image/webp', resumable: false }),
        ])
      }

      // The kept original would still say where it was taken, so the clean copy replaces it.
      await original.save(upright, {
        contentType: 'image/jpeg',
        resumable: false,
        metadata: { metadata: { [CLEANED]: 'yes' } },
      })

      await ref.update({
        ...done,
        variants: widths,
        w: info.width,
        h: info.height,
        blurhash: await blurhashOf(image),
        ...(takenAt && !media.get('takenAt') && { takenAt }),
      })
    } catch (error) {
      logger.error('Could not process upload', { mediaId, error })
      await ref.update({ path: object.name, processing: 'failed', updatedAt: FieldValue.serverTimestamp() })
    }
  },
)
