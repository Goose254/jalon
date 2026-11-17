import { describe, expect, it } from 'vitest'

import { sniffType } from '../../../src/attachments/sniff.js'

const bytes = (...values: number[]): Buffer => Buffer.from(values)
const text = (value: string): Buffer => Buffer.from(value, 'latin1')

describe('reconnaissance du type par les premiers octets', () => {
  it.each([
    ['image/png', bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0)],
    ['image/jpeg', bytes(0xff, 0xd8, 0xff, 0xe0)],
    ['image/gif', text('GIF89a....')],
    ['image/gif', text('GIF87a....')],
    ['image/webp', Buffer.concat([text('RIFF'), bytes(1, 2, 3, 4), text('WEBPVP8 ')])],
    ['application/pdf', text('%PDF-1.7')],
    ['application/zip', bytes(0x50, 0x4b, 0x03, 0x04, 0)],
    ['application/gzip', bytes(0x1f, 0x8b, 8)],
  ])('reconnaît %s', (expected, head) => {
    expect(sniffType(head)).toBe(expected)
  })

  it.each([
    ['du SVG', text('<svg xmlns="http://www.w3.org/2000/svg"></svg>')],
    ['du HTML', text('<!doctype html><script>alert(1)</script>')],
    ['du texte', text('bonjour')],
    [
      'un RIFF qui n est pas du WebP',
      Buffer.concat([text('RIFF'), bytes(1, 2, 3, 4), text('WAVEfmt ')]),
    ],
    ['un PNG tronqué', bytes(0x89, 0x50, 0x4e)],
    ['un fichier vide', Buffer.alloc(0)],
  ])('laisse %s en flux d octets', (_name, head) => {
    expect(sniffType(head)).toBe('application/octet-stream')
  })
})
