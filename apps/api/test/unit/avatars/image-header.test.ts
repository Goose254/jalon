import { describe, expect, it } from 'vitest'

import { AvatarImageError, inspectAvatarImage } from '../../../src/avatars/image-header.js'
import {
  jpeg,
  png,
  pngChunk,
  webpChunk,
  webpExtended,
  webpLossless,
  webpLossy,
} from '../../support/avatar-images.js'

const reasonOf = (bytes: Buffer): string => {
  try {
    inspectAvatarImage(bytes)
  } catch (error) {
    if (error instanceof AvatarImageError) {
      return error.reason
    }
    throw error
  }

  return 'accepted'
}

/** Octets gardés après nettoyage. */
const cleanedOf = (bytes: Buffer): Buffer => inspectAvatarImage(bytes).bytes

describe("contrôle de l'en-tête d'une image d'avatar", () => {
  describe('images valides', () => {
    it('reconnaît PNG, JPEG et WebP (avec perte, sans perte, étendu) par leur contenu', () => {
      expect(inspectAvatarImage(png(256, 256))).toMatchObject({
        type: 'image/png',
        width: 256,
        height: 256,
      })
      expect(inspectAvatarImage(jpeg(256, 256))).toMatchObject({
        type: 'image/jpeg',
        width: 256,
        height: 256,
      })
      expect(inspectAvatarImage(webpLossy(256, 256))).toMatchObject({
        type: 'image/webp',
        width: 256,
        height: 256,
      })
      expect(inspectAvatarImage(webpLossless(128, 128))).toMatchObject({
        type: 'image/webp',
        width: 128,
        height: 128,
      })
      expect(inspectAvatarImage(webpExtended(200, 200, 0x10))).toMatchObject({ width: 200 })
    })

    it('tolère un écart de deux pixels entre les côtés, pas trois', () => {
      expect(reasonOf(png(256, 254))).toBe('accepted')
      expect(reasonOf(png(256, 253))).toBe('not_square')
    })

    it('admet un petit profil de couleur et les segments de rendu', () => {
      const srgb = pngChunk('sRGB', Buffer.from([0]))
      const icc = pngChunk('iCCP', Buffer.alloc(200))

      expect(reasonOf(png(64, 64, { extra: [srgb, icc] }))).toBe('accepted')
      expect(
        reasonOf(jpeg(64, 64, { extra: [[0xe2, Buffer.from('ICC_PROFILE\0abc', 'latin1')]] })),
      ).toBe('accepted')
    })
  })

  describe('type et signature', () => {
    it('refuse de mauvais octets de signature, un fichier vide, du texte et du SVG, quel que soit le nom annoncé', () => {
      const lying = Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0b]),
        Buffer.alloc(80),
      ])

      expect(reasonOf(lying)).toBe('unsupported_type')
      expect(reasonOf(Buffer.alloc(0))).toBe('unsupported_type')
      expect(
        reasonOf(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>')),
      ).toBe('unsupported_type')
      expect(reasonOf(Buffer.from('GIF89a\x00\x01\x00\x01', 'latin1'))).toBe('unsupported_type')
      expect(reasonOf(Buffer.from('%PDF-1.7 ...'))).toBe('unsupported_type')
    })

    it('un fichier qui ouvre sur une signature PNG puis du texte est malformé', () => {
      const body = Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        Buffer.from('<script>alert(1)</script>'),
      ])

      expect(reasonOf(body)).toBe('malformed')
    })
  })

  describe('dimensions', () => {
    it('refuse ce qui dépasse 512 pixels ou descend sous 16, dans les trois formats', () => {
      expect(reasonOf(png(513, 513))).toBe('dimensions')
      expect(reasonOf(png(8, 8))).toBe('dimensions')
      expect(reasonOf(jpeg(600, 600))).toBe('dimensions')
      expect(reasonOf(webpLossy(2000, 2000))).toBe('dimensions')
      expect(reasonOf(webpLossless(16384, 16384))).toBe('dimensions')
    })

    it('refuse une image qui annonce des dimensions démesurées sans les porter', () => {
      expect(reasonOf(png(8, 8, { declared: [65_535, 65_535] }))).toBe('dimensions')
    })

    it("refuse une image qui n'est pas carrée", () => {
      expect(reasonOf(png(256, 200))).toBe('not_square')
      expect(reasonOf(jpeg(300, 256))).toBe('not_square')
      expect(reasonOf(webpLossy(256, 128))).toBe('not_square')
    })
  })

  describe('fichiers tronqués ou abîmés', () => {
    it('refuse un PNG coupé, sans fin, sans données ou au CRC faux', () => {
      const whole = png(64, 64)

      expect(reasonOf(whole.subarray(0, 40))).toBe('malformed')
      expect(reasonOf(whole.subarray(0, whole.length - 12))).toBe('malformed')
      expect(reasonOf(png(64, 64, { badCrc: true }))).toBe('malformed')
    })

    it('refuse un JPEG sans marqueur de fin, ou coupé dans un segment', () => {
      const whole = jpeg(64, 64)

      expect(reasonOf(jpeg(64, 64, { truncated: true }))).toBe('malformed')
      expect(reasonOf(whole.subarray(0, 30))).toBe('malformed')
    })

    it("refuse un WebP dont l'enveloppe annonce plus d'octets qu'il n'en a, ou dont le segment dépasse", () => {
      expect(reasonOf(webpLossy(64, 64, { declaredDelta: 40 }))).toBe('malformed')
      expect(reasonOf(webpLossy(64, 64).subarray(0, 24))).toBe('malformed')
    })
  })

  describe('animation et plusieurs images', () => {
    it('refuse un PNG animé (acTL, fcTL, fdAT)', () => {
      const animation = pngChunk('acTL', Buffer.from([0, 0, 0, 2, 0, 0, 0, 0]))

      expect(reasonOf(png(64, 64, { extra: [animation] }))).toBe('animated')
      expect(reasonOf(png(64, 64, { extra: [pngChunk('fdAT', Buffer.alloc(8))] }))).toBe('animated')
    })

    it('refuse un WebP animé, par son drapeau, ses segments ANIM et ANMF, ou ses deux images', () => {
      expect(reasonOf(webpExtended(64, 64, 0x02))).toBe('animated')
      expect(reasonOf(webpExtended(64, 64, 0x00, [webpChunk('ANIM', Buffer.alloc(6))]))).toBe(
        'animated',
      )
      expect(reasonOf(webpExtended(64, 64, 0x00, [webpChunk('ANMF', Buffer.alloc(16))]))).toBe(
        'animated',
      )
      expect(reasonOf(webpExtended(64, 64, 0x00, [], 2))).toBe('animated')
    })
  })

  describe('métadonnées', () => {
    it("retire EXIF, texte, date et profil trop gros d'un PNG, et garde le reste tel quel", () => {
      const clean = png(64, 64)
      for (const type of ['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME', 'cICP', 'sBIT']) {
        const cleaned = cleanedOf(png(64, 64, { extra: [pngChunk(type, Buffer.alloc(8))] }))
        expect(cleaned.equals(clean), type).toBe(true)
      }
      const bigProfile = png(64, 64, { extra: [pngChunk('iCCP', Buffer.alloc(20_000))] })
      expect(cleanedOf(bigProfile).equals(clean)).toBe(true)
    })

    it('garde les segments de rendu et un profil court dans un PNG', () => {
      const kept = png(64, 64, {
        extra: [pngChunk('sRGB', Buffer.from([0])), pngChunk('iCCP', Buffer.alloc(400))],
      })
      expect(cleanedOf(kept).equals(kept)).toBe(true)
    })

    it('refuse un segment critique inconnu dans un PNG', () => {
      expect(reasonOf(png(64, 64, { extra: [pngChunk('ABCD', Buffer.alloc(8))] }))).toBe(
        'malformed',
      )
    })

    it("retire EXIF, XMP, commentaire, MPF et profil trop gros d'un JPEG", () => {
      const clean = jpeg(64, 64)
      const exif = [0xe1, Buffer.from('Exif\0\0abcd', 'latin1')] as [number, Buffer]
      const comment = [0xfe, Buffer.from('un commentaire')] as [number, Buffer]
      const mpf = [0xe2, Buffer.from('MPF\0abcd', 'latin1')] as [number, Buffer]
      const bigIcc = [
        0xe2,
        Buffer.concat([Buffer.from('ICC_PROFILE\0', 'latin1'), Buffer.alloc(20_000)]),
      ] as [number, Buffer]

      for (const extra of [exif, comment, mpf, bigIcc]) {
        expect(cleanedOf(jpeg(64, 64, { extra: [extra] })).equals(clean)).toBe(true)
      }
      expect(cleanedOf(jpeg(64, 64, { extra: [exif, comment, mpf, bigIcc] })).equals(clean)).toBe(
        true,
      )
    })

    it('garde un profil court dans un JPEG, à sa place', () => {
      const icc = [
        0xe2,
        Buffer.concat([Buffer.from('ICC_PROFILE\0', 'latin1'), Buffer.alloc(400)]),
      ] as [number, Buffer]
      const kept = jpeg(64, 64, { extra: [icc] })
      expect(cleanedOf(kept).equals(kept)).toBe(true)
    })

    it("retire EXIF et XMP d'un WebP et remet les drapeaux d'accord avec ce qui reste", () => {
      const plain = webpExtended(64, 64, 0x00)
      expect(cleanedOf(webpExtended(64, 64, 0x08)).equals(plain)).toBe(true)
      expect(cleanedOf(webpExtended(64, 64, 0x04)).equals(plain)).toBe(true)
      for (const type of ['EXIF', 'XMP ', 'ABCD']) {
        const dirty = webpExtended(64, 64, 0x0c, [webpChunk(type, Buffer.alloc(9))])
        const cleaned = cleanedOf(dirty)
        expect(cleaned.equals(plain), type).toBe(true)
        expect(cleaned.readUInt32LE(4), type).toBe(cleaned.length - 8)
      }
      // Un drapeau de profil sans profil gardé est effacé.
      expect(cleanedOf(webpExtended(64, 64, 0x20)).equals(plain)).toBe(true)
    })

    it('un fichier nettoyé repasse le contrôle sans changer', () => {
      const dirty = [
        png(64, 64, { extra: [pngChunk('tEXt', Buffer.alloc(8))], trailing: Buffer.from('PK') }),
        jpeg(64, 64, { extra: [[0xe1, Buffer.from('Exif\0\0abcd', 'latin1')]] }),
        webpExtended(64, 64, 0x08, [webpChunk('EXIF', Buffer.alloc(8))]),
      ]
      for (const bytes of dirty) {
        const once = cleanedOf(bytes)
        expect(cleanedOf(once).equals(once)).toBe(true)
      }
    })
  })

  describe('fichiers à double lecture', () => {
    const archive = Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), Buffer.alloc(40)])

    it("coupe les octets après la fin de l'image, dans les trois formats", () => {
      expect(cleanedOf(png(64, 64, { trailing: archive })).equals(png(64, 64))).toBe(true)
      expect(cleanedOf(jpeg(64, 64, { trailing: archive })).equals(jpeg(64, 64))).toBe(true)
      expect(cleanedOf(Buffer.concat([webpLossy(64, 64), archive])).equals(webpLossy(64, 64))).toBe(
        true,
      )
    })

    it("ne garde rien d'un script glissé après IEND", () => {
      const cleaned = cleanedOf(png(64, 64, { trailing: Buffer.from('<script>alert(1)</script>') }))
      expect(cleaned.includes('script')).toBe(false)
    })
  })
})
