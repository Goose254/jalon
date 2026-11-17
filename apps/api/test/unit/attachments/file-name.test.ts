import { describe, expect, it } from 'vitest'

import { downloadHeaders } from '../../../src/attachments/download.js'
import { contentDisposition, displayFileName } from '../../../src/attachments/file-name.js'

describe('nom d affichage', () => {
  it.each([
    ['../../etc/passwd', 'passwd'],
    ['C:\\Users\\a\\rapport.pdf', 'rapport.pdf'],
    ['dossier/sous/fichier.txt', 'fichier.txt'],
    ['  espaces.png  ', 'espaces.png'],
    ['a\r\nb\u0000c.txt', 'abc.txt'],
    ['gauche\u202edroite.txt', 'gauchedroite.txt'],
    ['résumé 2026.pdf', 'résumé 2026.pdf'],
  ])('nettoie %j en %j', (declared, expected) => {
    expect(displayFileName(declared)).toBe(expected)
  })

  it.each(['', '.', '..', '   ', '../..', 'dossier/'])(
    '%j devient un nom par défaut',
    (declared) => {
      expect(displayFileName(declared)).toBe('fichier')
    },
  )

  it('tronque un nom trop long à 200 caractères', () => {
    expect([...displayFileName(`${'a'.repeat(500)}.txt`)]).toHaveLength(200)
  })
})

describe('en-tête Content-Disposition', () => {
  it('garde un repli ASCII sans guillemet ni antislash et le nom exact encodé', () => {
    expect(contentDisposition('attachment', 'é "q" \\ 100%.txt')).toBe(
      `attachment; filename="_ _q_ _ 100_.txt"; filename*=UTF-8''%C3%A9%20%22q%22%20%5C%20100%25.txt`,
    )
  })

  it('encode les caractères réservés de la RFC 5987 que encodeURIComponent laisse passer', () => {
    expect(contentDisposition('inline', "a'(b)*.png")).toContain(
      "filename*=UTF-8''a%27%28b%29%2A.png",
    )
  })

  it('ne laisse aucun saut de ligne dans la valeur', () => {
    expect(contentDisposition('attachment', displayFileName('a\r\nSet-Cookie: x=1'))).not.toMatch(
      /[\r\n]/,
    )
  })
})

describe('en-têtes de téléchargement', () => {
  it.each(['image/png', 'image/jpeg', 'image/gif', 'image/webp'])(
    '%s est servi en ligne avec son type',
    (type) => {
      const { type: served, disposition } = downloadHeaders(type, 'a.img')

      expect(served).toBe(type)
      expect(disposition).toMatch(/^inline; /)
    },
  )

  it.each([
    'application/octet-stream',
    'application/pdf',
    'image/svg+xml',
    'text/html',
    'application/zip',
    'image/png; charset=x',
  ])('%s part en téléchargement opaque', (type) => {
    const { type: served, disposition } = downloadHeaders(type, 'a.bin')

    expect(served).toBe('application/octet-stream')
    expect(disposition).toMatch(/^attachment; /)
  })

  it('pose toujours les trois en-têtes de protection', () => {
    expect(downloadHeaders('image/png', 'a.png').headers).toEqual({
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': 'sandbox',
      'Cache-Control': 'private, no-store',
    })
  })
})
