const OCTET_STREAM = 'application/octet-stream'

const startsWith = (head: Buffer, bytes: readonly number[], offset = 0): boolean =>
  bytes.every((byte, index) => head[offset + index] === byte)

const ascii = (text: string): number[] => [...text].map((char) => char.charCodeAt(0))

/**
 * Type d'un fichier reconnu d'après ses premiers octets ; le type déclaré par le client n'est jamais lu. Un fichier
 * qui n'a pas une signature connue est un flux d'octets quelconque.
 */
export const sniffType = (head: Buffer): string => {
  if (startsWith(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return 'image/png'
  }
  if (startsWith(head, [0xff, 0xd8, 0xff])) {
    return 'image/jpeg'
  }
  if (startsWith(head, ascii('GIF87a')) || startsWith(head, ascii('GIF89a'))) {
    return 'image/gif'
  }
  if (startsWith(head, ascii('RIFF')) && startsWith(head, ascii('WEBP'), 8)) {
    return 'image/webp'
  }
  if (startsWith(head, ascii('%PDF-'))) {
    return 'application/pdf'
  }
  if (startsWith(head, [0x50, 0x4b, 0x03, 0x04])) {
    return 'application/zip'
  }
  if (startsWith(head, [0x1f, 0x8b])) {
    return 'application/gzip'
  }

  return OCTET_STREAM
}
