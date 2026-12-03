/*
 * Contrôle d'une image d'avatar reçue, sans la décoder : le type vient du contenu, les dimensions de l'en-tête, et
 * le reste du fichier est parcouru segment par segment pour refuser ce que l'on ne sait pas vérifier. Sont refusés
 * les fichiers animés ou à plusieurs images, tout segment de métadonnées hors d'une courte liste (EXIF, XMP,
 * commentaires, texte), les octets après la fin de l'image (fichier à double lecture) et les fichiers tronqués. Ce
 * contrôle ne retire rien : la suppression des métadonnées repose sur le navigateur, qui ré-encode l'image sur un canvas.
 */

// -- Imports bibliothèques --
import { AVATAR_MAX_PX, AVATAR_MIN_PX, AVATAR_SQUARE_TOLERANCE_PX } from '@jalon/shared'
import type { AvatarImageType } from '@jalon/shared'

// -- Imports internes --
import { sniffType } from '../attachments/sniff.js'

/** Motifs de refus, que le serveur rend tels quels au navigateur. */
export type AvatarRejection =
  | 'unsupported_type'
  | 'malformed'
  | 'animated'
  | 'metadata'
  | 'trailing_data'
  | 'dimensions'
  | 'not_square'

export class AvatarImageError extends Error {
  constructor(readonly reason: AvatarRejection) {
    super(reason)
    this.name = 'AvatarImageError'
  }
}

export type AvatarImageInfo = { type: AvatarImageType; width: number; height: number }

/** Taille maximale des données d'un profil de couleur toléré (PNG `iCCP`, JPEG et WebP). */
const ICC_MAX_BYTES = 16 * 1024

const malformed = (): AvatarImageError => new AvatarImageError('malformed')

const CRC_TABLE: Uint32Array = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let value = n
    for (let bit = 0; bit < 8; bit += 1) {
      value = (value & 1) === 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
    }
    table[n] = value >>> 0
  }

  return table
})()

/** CRC-32 d'une suite d'octets, tel que les segments PNG le portent. */
const crc32 = (bytes: Uint8Array): number => {
  let crc = 0xffffffff
  for (const byte of bytes) {
    crc = (CRC_TABLE[(crc ^ byte) & 0xff] as number) ^ (crc >>> 8)
  }

  return (crc ^ 0xffffffff) >>> 0
}

/** Segments PNG admis : les critiques et quelques auxiliaires de rendu. Tout autre est refusé. */
const PNG_ALLOWED: ReadonlySet<string> = new Set([
  'IDAT',
  'PLTE',
  'IEND',
  'tRNS',
  'sRGB',
  'gAMA',
  'cHRM',
  'pHYs',
])
const PNG_ANIMATION: ReadonlySet<string> = new Set(['acTL', 'fcTL', 'fdAT'])

const parsePng = (bytes: Buffer): { width: number; height: number } => {
  let offset = 8
  let size: { width: number; height: number } | null = null
  let sawData = false
  let ended = false
  while (offset < bytes.length && !ended) {
    if (offset + 12 > bytes.length) {
      throw malformed()
    }
    const length = bytes.readUInt32BE(offset)
    const end = offset + 12 + length
    if (length > 0x7fffffff || end > bytes.length) {
      throw malformed()
    }
    const type = bytes.toString('latin1', offset + 4, offset + 8)
    if (crc32(bytes.subarray(offset + 4, offset + 8 + length)) !== bytes.readUInt32BE(end - 4)) {
      throw malformed()
    }
    const data = bytes.subarray(offset + 8, offset + 8 + length)
    if (size === null) {
      if (type !== 'IHDR' || length !== 13 || data[10] !== 0 || data[11] !== 0 || data[12]! > 1) {
        throw malformed()
      }
      size = { width: data.readUInt32BE(0), height: data.readUInt32BE(4) }
    } else if (PNG_ANIMATION.has(type)) {
      throw new AvatarImageError('animated')
    } else if (type === 'IHDR') {
      throw malformed()
    } else if (type === 'iCCP' ? length > ICC_MAX_BYTES : !PNG_ALLOWED.has(type)) {
      throw new AvatarImageError('metadata')
    }
    sawData = sawData || type === 'IDAT'
    ended = type === 'IEND'
    offset = end
  }
  if (size === null || !sawData || !ended) {
    throw malformed()
  }
  if (offset !== bytes.length) {
    throw new AvatarImageError('trailing_data')
  }

  return size
}

/** Marqueurs de trame JPEG que l'on sait lire : base, étendu, progressif. */
const JPEG_FRAMES: ReadonlySet<number> = new Set([0xc0, 0xc1, 0xc2])
/** Tables et réglages sans contenu libre : Huffman, quantification, intervalle de redémarrage. */
const JPEG_TABLES: ReadonlySet<number> = new Set([0xc4, 0xdb, 0xdd])

const startsWithText = (data: Buffer, text: string): boolean =>
  data.toString('latin1', 0, text.length) === text

/** Vérifie un segment d'application : JFIF, Adobe et profil ICC court passent, tout le reste (EXIF, XMP, MPF) est refusé. */
const checkJpegApplication = (marker: number, data: Buffer): void => {
  const allowed =
    (marker === 0xe0 && startsWithText(data, 'JFIF\0')) ||
    (marker === 0xe2 && startsWithText(data, 'ICC_PROFILE\0') && data.length <= ICC_MAX_BYTES) ||
    (marker === 0xee && startsWithText(data, 'Adobe') && data.length <= 14)
  if (!allowed) {
    throw new AvatarImageError('metadata')
  }
}

/** Avance au prochain marqueur après les données entropiques d'un balayage (octets bourrés et redémarrages sautés). */
const skipScan = (bytes: Buffer, from: number): number => {
  let offset = from
  while (offset < bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1
      continue
    }
    const next = bytes[offset + 1]
    if (next === 0xff) {
      offset += 1
    } else if (next === 0x00 || (next !== undefined && next >= 0xd0 && next <= 0xd7)) {
      offset += 2
    } else {
      return offset
    }
  }
  throw malformed()
}

const parseJpeg = (bytes: Buffer): { width: number; height: number } => {
  let offset = 2
  let size: { width: number; height: number } | null = null
  let scans = 0
  for (;;) {
    if (bytes[offset] !== 0xff) {
      throw malformed()
    }
    while (bytes[offset + 1] === 0xff) {
      offset += 1
    }
    const marker = bytes[offset + 1]
    offset += 2
    if (marker === undefined) {
      throw malformed()
    }
    if (marker === 0xd9) {
      break
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      throw malformed()
    }
    if (offset + 2 > bytes.length) {
      throw malformed()
    }
    const length = bytes.readUInt16BE(offset)
    if (length < 2 || offset + length > bytes.length) {
      throw malformed()
    }
    const data = bytes.subarray(offset + 2, offset + length)
    if (JPEG_FRAMES.has(marker)) {
      if (size !== null || data.length < 6 || data[0] !== 8) {
        throw malformed()
      }
      size = { height: data.readUInt16BE(1), width: data.readUInt16BE(3) }
    } else if (marker === 0xda) {
      if (size === null) {
        throw malformed()
      }
      scans += 1
      offset = skipScan(bytes, offset + length)
      continue
    } else if (!JPEG_TABLES.has(marker)) {
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc8 && marker !== 0xcc) {
        throw malformed()
      }
      checkJpegApplication(marker, data)
    }
    offset += length
  }
  if (size === null || scans === 0) {
    throw malformed()
  }
  if (offset !== bytes.length) {
    throw new AvatarImageError('trailing_data')
  }

  return size
}

const parseWebp = (bytes: Buffer): { width: number; height: number } => {
  if (bytes.length < 20) {
    throw malformed()
  }
  const declared = bytes.readUInt32LE(4) + 8
  if (declared > bytes.length) {
    throw malformed()
  }
  if (declared < bytes.length) {
    throw new AvatarImageError('trailing_data')
  }
  let canvas: { width: number; height: number } | null = null
  let frame: { width: number; height: number } | null = null
  let offset = 12
  while (offset < bytes.length) {
    if (offset + 8 > bytes.length) {
      throw malformed()
    }
    const type = bytes.toString('latin1', offset, offset + 4)
    const length = bytes.readUInt32LE(offset + 4)
    const end = offset + 8 + length
    if (end + (length & 1) > bytes.length) {
      throw malformed()
    }
    const data = bytes.subarray(offset + 8, end)
    if (type === 'VP8X' && offset === 12) {
      if (length !== 10) {
        throw malformed()
      }
      // Drapeaux : animation, EXIF et XMP refusés ; le profil ICC est lu comme un segment à part.
      if (((data[0] as number) & 0x02) !== 0) {
        throw new AvatarImageError('animated')
      }
      if (((data[0] as number) & 0x0c) !== 0) {
        throw new AvatarImageError('metadata')
      }
      canvas = { width: data.readUIntLE(4, 3) + 1, height: data.readUIntLE(7, 3) + 1 }
    } else if (type === 'VP8 ' || type === 'VP8L') {
      if (frame !== null) {
        throw new AvatarImageError('animated')
      }
      frame = type === 'VP8 ' ? lossyFrame(data) : losslessFrame(data)
    } else if (type === 'ANIM' || type === 'ANMF') {
      throw new AvatarImageError('animated')
    } else if (type === 'ICCP' ? length > ICC_MAX_BYTES : type !== 'ALPH' || canvas === null) {
      throw new AvatarImageError('metadata')
    }
    offset = end + (length & 1)
  }
  if (
    frame === null ||
    (canvas !== null && (canvas.width !== frame.width || canvas.height !== frame.height))
  ) {
    throw malformed()
  }

  return frame
}

/** Dimensions d'une trame WebP avec perte : trois octets d'étiquette, le code de départ `9d 01 2a`, puis deux entiers sur 14 bits. */
const lossyFrame = (data: Buffer): { width: number; height: number } => {
  if (data.length < 10 || data[3] !== 0x9d || data[4] !== 0x01 || data[5] !== 0x2a) {
    throw malformed()
  }

  return { width: data.readUInt16LE(6) & 0x3fff, height: data.readUInt16LE(8) & 0x3fff }
}

/** Dimensions d'une trame WebP sans perte : la signature `2f`, puis deux entiers sur 14 bits, diminués de un. */
const losslessFrame = (data: Buffer): { width: number; height: number } => {
  if (data.length < 5 || data[0] !== 0x2f) {
    throw malformed()
  }
  const bits = data.readUInt32LE(1)

  return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 }
}

/**
 * Reconnaît et contrôle une image d'avatar : type d'après le contenu (PNG, JPEG ou WebP), structure parcourue, puis
 * dimensions bornées et carrées à la tolérance près. Lève `AvatarImageError` avec le motif du refus.
 */
export const inspectAvatarImage = (bytes: Buffer): AvatarImageInfo => {
  const sniffed = sniffType(bytes.subarray(0, 32))
  const size =
    sniffed === 'image/png'
      ? parsePng(bytes)
      : sniffed === 'image/jpeg'
        ? parseJpeg(bytes)
        : sniffed === 'image/webp'
          ? parseWebp(bytes)
          : null
  if (size === null) {
    throw new AvatarImageError('unsupported_type')
  }
  const { width, height } = size
  if (Math.min(width, height) < AVATAR_MIN_PX || Math.max(width, height) > AVATAR_MAX_PX) {
    throw new AvatarImageError('dimensions')
  }
  if (Math.abs(width - height) > AVATAR_SQUARE_TOLERANCE_PX) {
    throw new AvatarImageError('not_square')
  }

  return { type: sniffed as AvatarImageType, width, height }
}
