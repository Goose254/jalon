/*
 * Contrôle et nettoyage d'une image d'avatar reçue, sans la décoder : le type vient du contenu, les dimensions de
 * l'en-tête, et le fichier est parcouru segment par segment. Seuls les segments d'une courte liste sont gardés : tout
 * autre segment auxiliaire (EXIF, XMP, commentaires, texte, profil de couleur trop gros) est retiré, ainsi que les
 * octets après la fin de l'image. Sont refusés les fichiers animés ou à plusieurs images, les fichiers tronqués et
 * les segments critiques inconnus. Le navigateur ré-encode déjà l'image sur un canvas ; ce nettoyage ne s'y fie pas.
 */

// -- Imports bibliothèques --
import { AVATAR_MAX_PX, AVATAR_MIN_PX, AVATAR_SQUARE_TOLERANCE_PX } from '@jalon/shared'
import type { AvatarImageType } from '@jalon/shared'

// -- Imports internes --
import { crc32 } from './crc32.js'
import { sniffType } from '../attachments/sniff.js'

/** Motifs de refus, que le serveur rend tels quels au navigateur. */
export type AvatarRejection =
  'unsupported_type' | 'malformed' | 'animated' | 'dimensions' | 'not_square'

export class AvatarImageError extends Error {
  constructor(readonly reason: AvatarRejection) {
    super(reason)
    this.name = 'AvatarImageError'
  }
}

/** Image contrôlée : son type, ses dimensions et ses octets nettoyés, les seuls à stocker. */
export type AvatarImageInfo = {
  type: AvatarImageType
  width: number
  height: number
  bytes: Buffer
}

type Parsed = { width: number; height: number; bytes: Buffer }

/** Taille maximale des données d'un profil de couleur toléré (PNG `iCCP`, JPEG et WebP). */
const ICC_MAX_BYTES = 16 * 1024

const malformed = (): AvatarImageError => new AvatarImageError('malformed')

/** Segments PNG gardés : les critiques et quelques auxiliaires de rendu. Tout autre auxiliaire est retiré. */
const PNG_KEPT: ReadonlySet<string> = new Set([
  'IHDR',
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

/** Un segment PNG est auxiliaire quand la première lettre de son nom est une minuscule. */
const isAncillary = (type: string): boolean => type.charCodeAt(0) >= 0x61

const parsePng = (bytes: Buffer): Parsed => {
  const kept: Buffer[] = [bytes.subarray(0, 8)]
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
    }
    const keep = type === 'iCCP' ? length <= ICC_MAX_BYTES : PNG_KEPT.has(type)
    if (keep) {
      kept.push(bytes.subarray(offset, end))
    } else if (!isAncillary(type)) {
      // Segment critique inconnu : l'image ne se lit pas sans lui.
      throw malformed()
    }
    sawData = sawData || type === 'IDAT'
    ended = type === 'IEND'
    offset = end
  }
  if (size === null || !sawData || !ended) {
    throw malformed()
  }

  return { ...size, bytes: Buffer.concat(kept) }
}

/** Marqueurs de trame JPEG que l'on sait lire : base, étendu, progressif. */
const JPEG_FRAMES: ReadonlySet<number> = new Set([0xc0, 0xc1, 0xc2])
/** Tables et réglages sans contenu libre : Huffman, quantification, intervalle de redémarrage. */
const JPEG_TABLES: ReadonlySet<number> = new Set([0xc4, 0xdb, 0xdd])

const startsWithText = (data: Buffer, text: string): boolean =>
  data.toString('latin1', 0, text.length) === text

const isIccSegment = (marker: number, data: Buffer): boolean =>
  marker === 0xe2 && startsWithText(data, 'ICC_PROFILE\0')

/** Segment d'application gardé : JFIF et Adobe. Le profil ICC se décide à part ; EXIF, XMP, MPF et le reste sont retirés. */
const keepsJpegApplication = (marker: number, data: Buffer): boolean =>
  (marker === 0xe0 && startsWithText(data, 'JFIF\0')) ||
  (marker === 0xee && startsWithText(data, 'Adobe') && data.length <= 14)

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

const parseJpeg = (bytes: Buffer): Parsed => {
  const kept: Buffer[] = [bytes.subarray(0, 2)]
  const profile: Buffer[] = []
  let profileBytes = 0
  let profileAt = 1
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
    const start = offset
    offset += 2
    if (marker === undefined) {
      throw malformed()
    }
    if (marker === 0xd9) {
      kept.push(bytes.subarray(start, offset))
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
    const segment = bytes.subarray(start, offset + length)
    if (JPEG_FRAMES.has(marker)) {
      if (size !== null || data.length < 6 || data[0] !== 8) {
        throw malformed()
      }
      size = { height: data.readUInt16BE(1), width: data.readUInt16BE(3) }
      kept.push(segment)
    } else if (marker === 0xda) {
      if (size === null) {
        throw malformed()
      }
      scans += 1
      const next = skipScan(bytes, offset + length)
      kept.push(bytes.subarray(start, next))
      offset = next
      continue
    } else if (JPEG_TABLES.has(marker)) {
      kept.push(segment)
    } else if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc8 && marker !== 0xcc) {
      throw malformed()
    } else if (isIccSegment(marker, data)) {
      // Le profil peut tenir en plusieurs segments : il est gardé entier ou retiré entier.
      if (profile.length === 0) {
        profileAt = kept.length
      }
      profile.push(segment)
      profileBytes += data.length
    } else if (keepsJpegApplication(marker, data)) {
      kept.push(segment)
    }
    offset += length
  }
  if (size === null || scans === 0) {
    throw malformed()
  }
  if (profile.length > 0 && profileBytes <= ICC_MAX_BYTES) {
    kept.splice(profileAt, 0, ...profile)
  }

  return { ...size, bytes: Buffer.concat(kept) }
}

/** Drapeaux de l'en-tête étendu WebP : profil de couleur, EXIF, XMP, animation. */
const WEBP_ICC = 0x20
const WEBP_EXIF = 0x08
const WEBP_XMP = 0x04
const WEBP_ANIMATION = 0x02

const parseWebp = (bytes: Buffer): Parsed => {
  if (bytes.length < 20) {
    throw malformed()
  }
  const declared = bytes.readUInt32LE(4) + 8
  if (declared > bytes.length) {
    throw malformed()
  }
  const kept: Buffer[] = []
  let header: Buffer | null = null
  let keptProfile = false
  let canvas: { width: number; height: number } | null = null
  let frame: { width: number; height: number } | null = null
  let offset = 12
  while (offset < declared) {
    if (offset + 8 > declared) {
      throw malformed()
    }
    const type = bytes.toString('latin1', offset, offset + 4)
    const length = bytes.readUInt32LE(offset + 4)
    const end = offset + 8 + length
    const padded = end + (length & 1)
    if (padded > declared) {
      throw malformed()
    }
    const data = bytes.subarray(offset + 8, end)
    if (type === 'VP8X' && offset === 12) {
      if (length !== 10) {
        throw malformed()
      }
      if (((data[0] as number) & WEBP_ANIMATION) !== 0) {
        throw new AvatarImageError('animated')
      }
      canvas = { width: data.readUIntLE(4, 3) + 1, height: data.readUIntLE(7, 3) + 1 }
      header = Buffer.from(bytes.subarray(offset, padded))
      kept.push(header)
    } else if (type === 'VP8 ' || type === 'VP8L') {
      if (frame !== null) {
        throw new AvatarImageError('animated')
      }
      frame = type === 'VP8 ' ? lossyFrame(data) : losslessFrame(data)
      kept.push(bytes.subarray(offset, padded))
    } else if (type === 'ANIM' || type === 'ANMF') {
      throw new AvatarImageError('animated')
    } else if (type === 'VP8X') {
      throw malformed()
    } else if (canvas !== null && type === 'ALPH') {
      kept.push(bytes.subarray(offset, padded))
    } else if (canvas !== null && type === 'ICCP' && length <= ICC_MAX_BYTES && !keptProfile) {
      keptProfile = true
      kept.push(bytes.subarray(offset, padded))
    }
    // Tout autre segment (EXIF, XMP, profil trop gros, inconnu) est retiré.
    offset = padded
  }
  if (
    frame === null ||
    (canvas !== null && (canvas.width !== frame.width || canvas.height !== frame.height))
  ) {
    throw malformed()
  }
  if (header !== null) {
    // Les drapeaux suivent ce qui reste : ni EXIF ni XMP, et le profil seulement s'il est gardé.
    const flags = (header[8] as number) & ~(WEBP_EXIF | WEBP_XMP | WEBP_ICC)
    header[8] = keptProfile ? flags | WEBP_ICC : flags
  }
  const body = Buffer.concat(kept)
  const riff = Buffer.from(bytes.subarray(0, 12))
  riff.writeUInt32LE(body.length + 4, 4)

  return { ...frame, bytes: Buffer.concat([riff, body]) }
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
 * Reconnaît, contrôle et nettoie une image d'avatar : type d'après le contenu (PNG, JPEG ou WebP), structure parcourue
 * et débarrassée de ses métadonnées, puis dimensions bornées et carrées à la tolérance près. Lève `AvatarImageError`
 * avec le motif du refus ; les octets rendus sont les seuls à stocker.
 */
export const inspectAvatarImage = (bytes: Buffer): AvatarImageInfo => {
  const sniffed = sniffType(bytes.subarray(0, 32))
  const parsed: Parsed | null =
    sniffed === 'image/png'
      ? parsePng(bytes)
      : sniffed === 'image/jpeg'
        ? parseJpeg(bytes)
        : sniffed === 'image/webp'
          ? parseWebp(bytes)
          : null
  if (parsed === null) {
    throw new AvatarImageError('unsupported_type')
  }
  const { width, height } = parsed
  if (Math.min(width, height) < AVATAR_MIN_PX || Math.max(width, height) > AVATAR_MAX_PX) {
    throw new AvatarImageError('dimensions')
  }
  if (Math.abs(width - height) > AVATAR_SQUARE_TOLERANCE_PX) {
    throw new AvatarImageError('not_square')
  }

  return { type: sniffed as AvatarImageType, width, height, bytes: parsed.bytes }
}
