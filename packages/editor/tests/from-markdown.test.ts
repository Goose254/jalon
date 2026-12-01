import { describe, expect, it } from 'vitest'

import { pageDocument } from './fixtures.js'
import {
  candidateIssueKeys,
  markdownToDocument,
  markdownToPageDocument,
} from '../src/from-markdown.js'
import { parsePageDocument, toMarkdown } from '../src/index.js'
import type { PageDocument } from '../src/index.js'

const page = (markdown: string, keys: string[] = []): PageDocument => {
  const result = markdownToPageDocument(markdown, { issueKeys: new Set(keys) })
  if (!result.ok) {
    throw new Error(result.reason)
  }

  return result.document
}

const ticket = (markdown: string, keys: string[] = []): unknown => {
  const result = markdownToDocument(markdown, { issueKeys: new Set(keys) })
  if (!result.ok) {
    throw new Error(result.reason)
  }

  return result.document
}

const exportOptions = { attachmentHref: (id: string) => `attachments/${id}` }

describe('markdownToPageDocument', () => {
  it('convertit les titres, les marques, les liens et les sauts de ligne', () => {
    const document = page(
      '## Titre\n\nUn **gras**, un *italique*, ~~barré~~, `code` et [un lien](https://example.com/a).\\\nSuite',
    )

    expect(document.content[0]).toEqual({
      type: 'heading',
      attrs: { level: 2 },
      content: [{ type: 'text', text: 'Titre' }],
    })
    const content = (document.content[1] as { content: unknown[] }).content
    expect(content).toContainEqual({ type: 'text', text: 'gras', marks: [{ type: 'bold' }] })
    expect(content).toContainEqual({ type: 'text', text: 'code', marks: [{ type: 'code' }] })
    expect(content).toContainEqual({ type: 'hardBreak' })
    expect(content).toContainEqual({
      type: 'text',
      text: 'un lien',
      marks: [
        {
          type: 'link',
          attrs: {
            href: 'https://example.com/a',
            target: '_blank',
            rel: 'noopener noreferrer nofollow',
          },
        },
      ],
    })
  })

  it('ramène les titres de niveau 4 à 6 au niveau 3', () => {
    expect(page('###### Profond').content[0]).toMatchObject({ attrs: { level: 3 } })
  })

  it('convertit les listes, les tâches imbriquées et le début d une liste ordonnée', () => {
    const document = page('- a\n  - b\n\n3. trois\n4. quatre\n\n- [x] fait\n- [ ] à faire')

    expect(document.content.map((node) => node.type)).toEqual([
      'bulletList',
      'orderedList',
      'taskList',
    ])
    expect(document.content[1]).toMatchObject({ attrs: { start: 3 } })
    expect(document.content[2]).toMatchObject({
      content: [{ attrs: { checked: true } }, { attrs: { checked: false } }],
    })
  })

  it('garde la case d une tâche isolée dans une liste ordinaire', () => {
    const document = page('- [x] fait\n- autre')

    expect(document.content[0]?.type).toBe('bulletList')
    expect(JSON.stringify(document)).toContain('[x] ')
  })

  it('convertit le code, la langue incluse, et les règles horizontales', () => {
    const document = page('```ts title="x"\nconst a = 1\n```\n\n---')

    expect(document.content).toEqual([
      {
        type: 'codeBlock',
        attrs: { language: 'ts' },
        content: [{ type: 'text', text: 'const a = 1' }],
      },
      { type: 'horizontalRule' },
    ])
  })

  it('convertit un tableau, l en-tête d abord', () => {
    const document = page('| a | b |\n| --- | --- |\n| **1** | 2 |')

    expect(document.content[0]).toMatchObject({
      type: 'table',
      content: [
        { content: [{ type: 'tableHeader' }, { type: 'tableHeader' }] },
        { content: [{ type: 'tableCell' }, { type: 'tableCell' }] },
      ],
    })
  })

  it('convertit les alertes GitHub et les étiquettes de l export en encadrés', () => {
    const alert = page('> [!WARNING]\n> Attention au démarrage')
    const labelled = page('> **Succès**\n>\n> Tout va bien')

    expect(alert.content[0]).toMatchObject({ type: 'callout', attrs: { kind: 'warning' } })
    expect(labelled.content[0]).toMatchObject({ type: 'callout', attrs: { kind: 'success' } })
    expect(page('> simple citation').content[0]?.type).toBe('blockquote')
  })

  it('ne rend que les références de tickets que l appelant lit', () => {
    const document = page('Voir ABC-12, DEF-3 et `ABC-12` ou [ABC-12](https://example.com).', [
      'ABC-12',
    ])
    const kinds = (document.content[0] as { content: { type: string }[] }).content.map(
      (node) => node.type,
    )

    expect(kinds.filter((type) => type === 'issueRef')).toHaveLength(1)
    expect(JSON.stringify(document)).toContain('DEF-3')
  })

  it('garde le HTML, les liens dangereux et les images comme du texte brut', () => {
    const document = page(
      '<script>alert(1)</script>\n\n[x](javascript:alert(1)) <b>gras</b> ![logo](https://example.com/a.png)',
    )
    const json = JSON.stringify(document)

    expect(json).toContain('<script>alert(1)</script>')
    expect(json).not.toContain('javascript:')
    expect(json).toContain('<b>')
    expect(JSON.stringify(document.content)).not.toContain('"type":"image"')
    expect(parsePageDocument(document).ok).toBe(true)
  })

  it('décode les entités courantes et respecte les échappements', () => {
    const document = page('a &amp; b \\*pas gras\\*')

    expect(JSON.stringify(document)).toContain('a & b *pas gras*')
  })

  it('refuse un texte trop long et une imbrication sans fond avec les motifs des validateurs', () => {
    expect(markdownToPageDocument('a'.repeat(400_001))).toEqual({ ok: false, reason: 'too_large' })
    const deep = markdownToPageDocument(`${'> '.repeat(500)}x`)

    expect(deep.ok).toBe(false)
  })
})

describe('markdownToDocument (ticket)', () => {
  it('garde un tableau comme bloc de code', () => {
    const document = ticket('| a | b |\n| --- | --- |\n| 1 | 2 |') as {
      content: { type: string }[]
    }

    expect(document.content.map((node) => node.type)).toEqual(['codeBlock'])
  })

  it('ne fait pas d encadré', () => {
    const document = ticket('> [!NOTE]\n> x') as { content: { type: string }[] }

    expect(document.content[0]?.type).toBe('blockquote')
  })
})

describe('candidateIssueKeys', () => {
  it('liste les clés une fois chacune, bornées', () => {
    expect(candidateIssueKeys('ABC-1 et ABC-1, xABC-2, DEF-22.')).toEqual(['ABC-1', 'DEF-22'])
    expect(candidateIssueKeys('A-1 AB-0 ab-3')).toEqual([])
  })
})

describe('aller-retour avec l export', () => {
  const roundTrip = (document: PageDocument): PageDocument =>
    page(toMarkdown(document, exportOptions))

  const doc = (...content: unknown[]): PageDocument => {
    const parsed = parsePageDocument({ type: 'doc', content })
    if (!parsed.ok) {
      throw new Error(parsed.reason)
    }

    return parsed.document
  }
  const text = (value: string, marks?: unknown[]): unknown => ({
    type: 'text',
    text: value,
    ...(marks === undefined ? {} : { marks }),
  })
  const para = (...inline: unknown[]): unknown => ({ type: 'paragraph', content: inline })
  const item = (value: string): unknown => ({ type: 'listItem', content: [para(text(value))] })

  it('retrouve titres, marques, liens et caractères échappés', () => {
    const document = doc(
      { type: 'heading', attrs: { level: 1 }, content: [text('Titre')] },
      para(
        text('gras', [{ type: 'bold' }]),
        text(' puis '),
        text('italique', [{ type: 'italic' }]),
        text(' et '),
        text('code', [{ type: 'code' }]),
        text(' avec * _ < > | ~ [ ] et \\ '),
        text('lien', [{ type: 'link', attrs: { href: 'https://example.com/x' } }]),
      ),
    )

    expect(roundTrip(document)).toEqual(document)
  })

  it('retrouve listes, tâches, citations et code', () => {
    const document = doc(
      { type: 'bulletList', content: [item('a'), item('b')] },
      { type: 'orderedList', attrs: { start: 2 }, content: [item('c'), item('d')] },
      {
        type: 'taskList',
        content: [
          { type: 'taskItem', attrs: { checked: true }, content: [para(text('fait'))] },
          { type: 'taskItem', attrs: { checked: false }, content: [para(text('reste'))] },
        ],
      },
      { type: 'blockquote', content: [para(text('citation'))] },
      {
        type: 'codeBlock',
        attrs: { language: 'sh' },
        content: [{ type: 'text', text: 'echo ```\nls' }],
      },
      { type: 'horizontalRule' },
    )

    expect(roundTrip(document)).toEqual(document)
  })

  it('retrouve tableaux et encadrés', () => {
    const cell = (type: string, value: string): unknown => ({ type, content: [para(text(value))] })
    const document = doc(
      {
        type: 'table',
        content: [
          { type: 'tableRow', content: [cell('tableHeader', 'a'), cell('tableHeader', 'b')] },
          { type: 'tableRow', content: [cell('tableCell', '1'), cell('tableCell', '2')] },
        ],
      },
      { type: 'callout', attrs: { kind: 'warning' }, content: [para(text('Prudence'))] },
    )

    expect(roundTrip(document)).toEqual(document)
  })

  it('retrouve les références de tickets quand la clé est lisible', () => {
    const document = doc(para(text('voir '), { type: 'issueRef', attrs: { key: 'ABC-12' } }))
    const back = page(toMarkdown(document, exportOptions), ['ABC-12'])

    expect(back).toEqual(document)
  })

  it('le document de page de la suite d essais sort en Markdown puis revient valide', () => {
    const exported = toMarkdown(pageDocument() as PageDocument, exportOptions)
    const back = markdownToPageDocument(exported)

    expect(back.ok).toBe(true)
  })
})
