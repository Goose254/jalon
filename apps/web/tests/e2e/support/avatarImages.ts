import { deflateSync, crc32 } from 'node:zlib'

const chunk = (type: string, data: Buffer): Buffer => {
  const head: Buffer = Buffer.alloc(4)
  head.writeUInt32BE(data.length)
  const body: Buffer = Buffer.concat([Buffer.from(type, 'latin1'), data])
  const tail: Buffer = Buffer.alloc(4)
  tail.writeUInt32BE(crc32(body))

  return Buffer.concat([head, body, tail])
}

/** PNG de `width` sur `height` pixels, un dégradé de la couleur donnée : une image fabriquée, jamais une vraie photo. */
export const gradientPng = (
  width: number,
  height: number,
  rgb: [number, number, number],
): Buffer => {
  const header: Buffer = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 2
  const raw: Buffer = Buffer.alloc((1 + width * 3) * height)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const at: number = y * (1 + width * 3) + 1 + x * 3
      const shade: number = 0.35 + 0.65 * ((x + y) / (width + height))
      raw[at] = Math.round(rgb[0] * shade)
      raw[at + 1] = Math.round(rgb[1] * shade)
      raw[at + 2] = Math.round(rgb[2] * shade)
    }
  }

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

/** Largeur et hauteur écrites dans l'en-tête d'un PNG. */
export const pngSize = (png: Buffer): { width: number; height: number } => ({
  width: png.readUInt32BE(16),
  height: png.readUInt32BE(20),
})
