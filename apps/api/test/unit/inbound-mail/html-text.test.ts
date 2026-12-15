import { describe, expect, it } from 'vitest'

import { htmlToText } from '../../../src/inbound-mail/html-text.js'

describe('texte d’un courriel HTML', () => {
  it('ne garde ni script, ni style, ni titre, ni image', () => {
    const text = htmlToText(
      '<html><head><title>Titre</title><style>p{}</style><script>alert("x")</script></head><body><p>Bonjour</p><img src="https://tracker.example.org/p.gif" alt="pixel"><script>document.write(1)</script></body></html>',
      1000,
    )

    expect(text).toBe('Bonjour')
  })

  it('décode les entités et coupe les blocs en lignes', () => {
    expect(
      htmlToText(
        '<p>A &amp; B&nbsp;!</p><div>C &lt;d&gt;</div><ul><li>un</li><li>deux</li></ul>',
        1000,
      ),
    ).toBe('A & B !\nC <d>\n- un\n- deux')
  })

  it('préfixe les citations', () => {
    expect(htmlToText('<p>Oui.</p><blockquote><p>Question ?</p></blockquote>', 1000)).toBe(
      'Oui.\n> Question ?',
    )
  })

  it('reste borné sur une imbrication démesurée et un texte trop long', () => {
    const deep = `${'<div>'.repeat(100_000)}fond${'</div>'.repeat(100_000)}`

    expect(htmlToText(deep, 1000)).toBe('fond')
    expect(htmlToText(`<p>${'x'.repeat(5000)}</p>`, 100)).toHaveLength(100)
  })

  it('ne suit aucun lien ni aucune ressource : un lien ne laisse que son texte', () => {
    expect(htmlToText('<a href="https://example.org/x">le lien</a>', 1000)).toBe('le lien')
  })
})
