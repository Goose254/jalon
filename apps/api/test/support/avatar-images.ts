import { deflateSync } from 'node:zlib'

/*
 * Images d'avatar fabriquées octet par octet pour les tests : assez de structure pour passer (ou échouer) le contrôle
 * d'en-tête, aucune n'est un vrai dessin. Les dimensions et les segments sont paramétrables.
 */

const CRC_TABLE: number[] = Array.from({ length: 256 }, (_, n) => {
  let value = n
  for (let bit = 0; bit < 8; bit += 1) {
    value = (value & 1) === 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
  }

  return value >>> 0
})

const crc32 = (bytes: Buffer): number => {
  let crc = 0xffffffff
  for (const byte of bytes) {
    crc = (CRC_TABLE[(crc ^ byte) & 0xff] as number) ^ (crc >>> 8)
  }

  return (crc ^ 0xffffffff) >>> 0
}

/** Un segment PNG : longueur, type, données, CRC. `badCrc` casse le CRC. */
export const pngChunk = (type: string, data: Buffer = Buffer.alloc(0), badCrc = false): Buffer => {
  const head = Buffer.alloc(4)
  head.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(badCrc ? 0 : crc32(body))

  return Buffer.concat([head, body, crc])
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

export type PngOptions = {
  /** Segments ajoutés entre l'en-tête et les données. */
  extra?: Buffer[]
  /** Octets après IEND. */
  trailing?: Buffer
  badCrc?: boolean
  /** Dimensions écrites dans l'en-tête, sans les données qui vont avec : de quoi annoncer une image démesurée. */
  declared?: [number, number]
}

/** Un PNG valide de `width` sur `height` pixels, en RVB 8 bits, tout noir. */
export const png = (width: number, height: number, options: PngOptions = {}): Buffer => {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(options.declared?.[0] ?? width, 0)
  header.writeUInt32BE(options.declared?.[1] ?? height, 4)
  header[8] = 8
  header[9] = 2
  const raw = Buffer.alloc((1 + width * 3) * height)

  return Buffer.concat([
    PNG_SIGNATURE,
    pngChunk('IHDR', header, options.badCrc),
    ...(options.extra ?? []),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND'),
    options.trailing ?? Buffer.alloc(0),
  ])
}

const jpegSegment = (marker: number, data: Buffer): Buffer => {
  const length = Buffer.alloc(2)
  length.writeUInt16BE(data.length + 2)

  return Buffer.concat([Buffer.from([0xff, marker]), length, data])
}

export type JpegOptions = {
  /** Segments d'application ajoutés après JFIF : `[marqueur, contenu]`. */
  extra?: [number, Buffer][]
  trailing?: Buffer
  /** Sans marqueur de fin. */
  truncated?: boolean
}

/** Un JPEG de base de `width` sur `height` pixels : JFIF, tables factices, une trame, un balayage. */
export const jpeg = (width: number, height: number, options: JpegOptions = {}): Buffer => {
  const frame = Buffer.alloc(9)
  frame[0] = 8
  frame.writeUInt16BE(height, 1)
  frame.writeUInt16BE(width, 3)
  frame[5] = 1
  frame[6] = 1
  frame[7] = 0x11
  const parts = [
    Buffer.from([0xff, 0xd8]),
    jpegSegment(0xe0, Buffer.from('JFIF\0\x01\x01\0\0\x01\0\x01\0\0', 'latin1')),
    ...(options.extra ?? []).map(([marker, data]) => jpegSegment(marker, data)),
    jpegSegment(0xdb, Buffer.alloc(65)),
    jpegSegment(0xc0, frame),
    jpegSegment(0xc4, Buffer.alloc(17)),
    jpegSegment(0xda, Buffer.from([1, 1, 0, 0, 63, 0])),
    Buffer.from([0x12, 0x34, 0xff, 0x00, 0x56]),
  ]
  if (options.truncated !== true) {
    parts.push(Buffer.from([0xff, 0xd9]))
  }

  return Buffer.concat([...parts, options.trailing ?? Buffer.alloc(0)])
}

const riff = (chunks: Buffer[], declaredDelta = 0): Buffer => {
  const body = Buffer.concat([Buffer.from('WEBP', 'latin1'), ...chunks])
  const head = Buffer.alloc(8)
  head.write('RIFF', 0, 'latin1')
  head.writeUInt32LE(body.length + declaredDelta, 4)

  return Buffer.concat([head, body])
}

const webpChunk = (type: string, data: Buffer): Buffer => {
  const head = Buffer.alloc(8)
  head.write(type, 0, 'latin1')
  head.writeUInt32LE(data.length, 4)

  return Buffer.concat([head, data, data.length % 2 === 1 ? Buffer.alloc(1) : Buffer.alloc(0)])
}

/** Données d'une trame avec perte : étiquette, code de départ, dimensions sur 14 bits. */
const lossyData = (width: number, height: number): Buffer => {
  const data = Buffer.alloc(12)
  data.set([0x9d, 0x01, 0x2a], 3)
  data.writeUInt16LE(width, 6)
  data.writeUInt16LE(height, 8)

  return data
}

export type WebpOptions = {
  /** Écart ajouté à la taille déclarée de l'enveloppe : négatif, des octets suivent ; positif, le fichier est tronqué. */
  declaredDelta?: number
}

/** Un WebP avec perte (simple) de `width` sur `height` pixels. */
export const webpLossy = (width: number, height: number, options: WebpOptions = {}): Buffer =>
  riff([webpChunk('VP8 ', lossyData(width, height))], options.declaredDelta)

/** Un WebP sans perte de `width` sur `height` pixels. */
export const webpLossless = (width: number, height: number): Buffer => {
  const data = Buffer.alloc(10)
  data[0] = 0x2f
  data.writeUInt32LE(((width - 1) & 0x3fff) | (((height - 1) & 0x3fff) << 14), 1)

  return riff([webpChunk('VP8L', data)])
}

/** Un WebP étendu : `flags` porte animation (0x02), XMP (0x04), EXIF (0x08) ; `extra` ajoute des segments. */
export const webpExtended = (
  width: number,
  height: number,
  flags: number,
  extra: Buffer[] = [],
  frames = 1,
): Buffer => {
  const canvas = Buffer.alloc(10)
  canvas[0] = flags
  canvas.writeUIntLE(width - 1, 4, 3)
  canvas.writeUIntLE(height - 1, 7, 3)

  return riff([
    webpChunk('VP8X', canvas),
    ...extra,
    ...Array.from({ length: frames }, () => webpChunk('VP8 ', lossyData(width, height))),
  ])
}

export { webpChunk, jpegSegment }
