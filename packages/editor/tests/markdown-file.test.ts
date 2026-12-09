import { describe, expect, it } from 'vitest'

import { markdownToPageDocument } from '../src/from-markdown.js'
import { isPlainText, parsePageDocument, splitMarkdownFile, toMarkdown } from '../src/index.js'
import type { PageDocument } from '../src/index.js'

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
const cell = (type: string, value: string): unknown => ({ type, content: [para(text(value))] })

/** Le fichier tel que l'export d'une page l'écrit : le titre en niveau 1, puis le contenu. */
const exported = (title: string, document: PageDocument): string =>
  `# ${title}\n\n${toMarkdown(document, { attachmentHref: (id) => `/api/attachments/${id}` })}`

const imported = (file: string): { title: string | null; document: PageDocument } => {
  const { title, body } = splitMarkdownFile(file)
  const result = markdownToPageDocument(body)
  if (!result.ok) {
    throw new Error(result.reason)
  }

  return { title, document: result.document }
}

describe('splitMarkdownFile', () => {
  it('prend le titre de niveau 1 en tête et le retire du corps', () => {
    expect(splitMarkdownFile('\n# Guide  de   départ #\n\nTexte\n')).toEqual({
      title: 'Guide de départ',
      body: 'Texte',
    })
  })

  it('laisse le corps intact sans titre de niveau 1 en tête', () => {
    expect(splitMarkdownFile('Intro\n\n# Plus loin')).toEqual({
      title: null,
      body: 'Intro\n\n# Plus loin',
    })
    expect(splitMarkdownFile('## Sous-titre\n\nTexte').title).toBeNull()
    expect(splitMarkdownFile('#Collé').title).toBeNull()
  })

  it("écarte l'en-tête YAML ; sa clé title l'emporte sur le titre de niveau 1", () => {
    const file =
      '---\nauthor: Alice\ntitle: "Notes : réunion"\ntags: [a, b]\n---\n# Autre titre\n\nCorps'

    expect(splitMarkdownFile(file)).toEqual({
      title: 'Notes : réunion',
      body: '# Autre titre\n\nCorps',
    })
  })

  it("retire le titre de niveau 1 qui répète celui de l'en-tête, et lit un en-tête sans titre", () => {
    expect(splitMarkdownFile("---\ntitle: 'Plan'\n...\n# Plan\n\nA")).toEqual({
      title: 'Plan',
      body: 'A',
    })
    expect(splitMarkdownFile('---\ndate: 2026-01-01\n---\n# Titre\nA')).toEqual({
      title: 'Titre',
      body: 'A',
    })
  })

  it('garde un filet sans fermeture comme du texte, et accepte BOM et fins de ligne Windows', () => {
    expect(splitMarkdownFile('---\nNon fermé').body).toBe('---\nNon fermé')
    expect(splitMarkdownFile('\uFEFF# Titre\r\n\r\nLigne\r\n')).toEqual({
      title: 'Titre',
      body: 'Ligne',
    })
  })

  it('garde l indentation de la première ligne du corps', () => {
    expect(splitMarkdownFile('# T\n\n    code').body).toBe('    code')
  })
})

describe('isPlainText', () => {
  it('refuse les caractères de contrôle, pas les tabulations ni les fins de ligne', () => {
    expect(isPlainText('a\tb\r\nc é')).toBe(true)
    expect(isPlainText('a\u0000b')).toBe(false)
    expect(isPlainText('\u007f')).toBe(false)
  })
})

describe('aller-retour export puis import d un fichier', () => {
  it('retrouve le titre et chaque construction que porte l éditeur', () => {
    const document = doc(
      { type: 'heading', attrs: { level: 1 }, content: [text('Partie')] },
      { type: 'heading', attrs: { level: 2 }, content: [text('Étapes')] },
      para(
        text('gras', [{ type: 'bold' }]),
        text(', '),
        text('italique', [{ type: 'italic' }]),
        text(', '),
        text('barré', [{ type: 'strike' }]),
        text(', '),
        text('code', [{ type: 'code' }]),
        text(' et '),
        text('lien', [{ type: 'link', attrs: { href: 'https://example.com/a' } }]),
      ),
      { type: 'bulletList', content: [item('a'), item('b')] },
      { type: 'orderedList', attrs: { start: 3 }, content: [item('c'), item('d')] },
      {
        type: 'taskList',
        content: [
          { type: 'taskItem', attrs: { checked: true }, content: [para(text('fait'))] },
          { type: 'taskItem', attrs: { checked: false }, content: [para(text('reste'))] },
        ],
      },
      {
        type: 'table',
        content: [
          { type: 'tableRow', content: [cell('tableHeader', 'Nom'), cell('tableHeader', 'Rôle')] },
          { type: 'tableRow', content: [cell('tableCell', 'Alice'), cell('tableCell', 'Lead')] },
        ],
      },
      { type: 'codeBlock', attrs: { language: 'ts' }, content: [text('const a = 1')] },
      { type: 'blockquote', content: [para(text('citation'))] },
      { type: 'callout', attrs: { kind: 'warning' }, content: [para(text('prudence'))] },
      { type: 'horizontalRule' },
    )

    const back = imported(exported('Guide complet', document))

    expect(back.title).toBe('Guide complet')
    expect(back.document).toEqual(document)
  })

  it('ne garde que du texte pour les images, mentions et références de pages', () => {
    const document = doc(
      para(
        {
          type: 'mention',
          attrs: { userId: '0199a000-0000-7000-8000-000000000001', label: 'Alice' },
        },
        text(' '),
        { type: 'pageRef', attrs: { pageId: '0199a000-0000-7000-8000-0000000000b1' } },
      ),
      {
        type: 'image',
        attrs: { attachmentId: '0199a000-0000-7000-8000-0000000000a1', alt: 'schéma' },
      },
    )

    const back = imported(exported('Page', document)).document

    expect(back.content.map((node) => node.type)).toEqual(['paragraph', 'paragraph'])
    expect(JSON.stringify(back)).not.toContain('"mention"')
    expect(JSON.stringify(back)).not.toContain('"pageRef"')
    expect(JSON.stringify(back)).not.toContain('"image"')
    expect(JSON.stringify(back)).toContain('@Alice')
    expect(JSON.stringify(back)).toContain('schéma')
  })
})
