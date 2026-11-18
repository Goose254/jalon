import { describe, expect, it } from 'vitest'

import { ATTACHMENT_ID, fullDocument, PAGE_ID, pageDocument } from './fixtures.js'
import { parsePageDocument, toMarkdown } from '../src/index.js'
import type { MarkdownOptions, PageDocument } from '../src/index.js'

const options: MarkdownOptions = {
  attachmentHref: (id) => `attachments/${id}`,
  pageTitle: (id) => (id === PAGE_ID ? 'Accueil' : null),
}

const ok = (input: unknown): PageDocument => {
  const parsed = parsePageDocument(input)
  if (!parsed.ok) {
    throw new Error(parsed.reason)
  }

  return parsed.document
}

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

describe('toMarkdown', () => {
  it('rend les titres, les marques et les liens', () => {
    const markdown = toMarkdown(
      doc(
        { type: 'heading', attrs: { level: 2 }, content: [text('Titre')] },
        para(
          text('gras', [{ type: 'bold' }]),
          text(' '),
          text('fin', [{ type: 'italic' }, { type: 'strike' }]),
          text(' '),
          text('x = 1', [{ type: 'code' }]),
          text(' '),
          text('site', [{ type: 'link', attrs: { href: 'https://example.com/a_(b)' } }]),
        ),
      ),
      options,
    )

    expect(markdown).toBe(
      '## Titre\n\n**gras** ~~*fin*~~ `x = 1` [site](https://example.com/a_%28b%29)\n',
    )
  })

  it('échappe le texte qui serait pris pour du Markdown', () => {
    const markdown = toMarkdown(
      doc(para(text('a*b_c [d] <e>')), para(text('# pas un titre')), para(text('- pas une liste'))),
      options,
    )

    expect(markdown).toBe('a\\*b\\_c \\[d\\] \\<e\\>\n\n\\# pas un titre\n\n\\- pas une liste\n')
  })

  it('rend les listes, les tâches imbriquées et les citations', () => {
    const markdown = toMarkdown(
      doc(
        { type: 'bulletList', content: [item('a'), item('b')] },
        { type: 'orderedList', attrs: { start: 3 }, content: [item('c'), item('d')] },
        {
          type: 'taskList',
          content: [
            { type: 'taskItem', attrs: { checked: true }, content: [para(text('fait'))] },
            { type: 'taskItem', content: [para(text('à faire'))] },
          ],
        },
        { type: 'blockquote', content: [para(text('cité')), para(text('deux'))] },
      ),
      options,
    )

    expect(markdown).toBe(
      '- a\n- b\n\n3. c\n4. d\n\n- [x] fait\n- [ ] à faire\n\n> cité\n>\n> deux\n',
    )
  })

  it('rend un bloc de code avec une clôture plus longue que ses suites de apostrophes', () => {
    const markdown = toMarkdown(
      doc({
        type: 'codeBlock',
        attrs: { language: 'ts' },
        content: [text('const a = ```x```')],
      }),
      options,
    )

    expect(markdown).toBe('````ts\nconst a = ```x```\n````\n')
  })

  it('rend un encadré en citation étiquetée, une image en lien et les références en texte', () => {
    const markdown = toMarkdown(ok(pageDocument()), options)

    expect(markdown).toContain('| Nom | Rôle |\n| --- | --- |\n| Alice | Lead |')
    expect(markdown).toContain(`![schéma](attachments/${ATTACHMENT_ID})`)
    expect(markdown).toContain('> **Attention**\n>\n> Attention')
    expect(markdown).toContain('voir [Accueil]')
  })

  it("n'identifie pas une page dont l'appelant ne donne pas le titre", () => {
    const markdown = toMarkdown(
      doc(para({ type: 'pageRef', attrs: { pageId: ATTACHMENT_ID } })),
      options,
    )

    expect(markdown).toBe('[page]\n')
  })

  it('rend les mentions et les références de ticket en texte', () => {
    const markdown = toMarkdown(ok(fullDocument()), options)

    expect(markdown).toContain('@Alice voir PROJ-12')
  })

  it('complète une ligne de tableau plus courte', () => {
    const cell = (value: string): unknown => ({ type: 'tableCell', content: [para(text(value))] })
    const markdown = toMarkdown(
      doc({
        type: 'table',
        content: [
          { type: 'tableRow', content: [cell('a'), cell('b')] },
          { type: 'tableRow', content: [cell('c')] },
        ],
      }),
      options,
    )

    expect(markdown).toBe('| a | b |\n| --- | --- |\n| c |  |\n')
  })
})
