import { DOCUMENT_MAX_SIZE, parseDocument, toPlainText } from '@jalon/editor'
import type { Document } from '@jalon/editor'
import { describe, expect, it } from 'vitest'

import { adfToDocument, TRUNCATION_NOTE } from '../../../src/import/jira/adf/adf-to-document.js'
import type { AdfContext } from '../../../src/import/jira/adf/adf-to-document.js'

const BOB = '0194a2c0-0000-7000-8000-000000000001'
const SITE = 'https://your-site.atlassian.net'

const context: AdfContext = {
  mapUser: (accountId) => (accountId === 'acc-bob' ? { userId: BOB } : null),
  projectKeys: new Set(['ORC']),
  siteOrigin: SITE,
}

const text = (value: string, marks?: object[]): object => ({
  type: 'text',
  text: value,
  ...(marks === undefined ? {} : { marks }),
})
const para = (...content: object[]): object => ({ type: 'paragraph', content })
const doc = (...content: object[]): object => ({ type: 'doc', version: 1, content })

const convert = (
  ...content: object[]
): { document: Document; unsupported: Record<string, number>; truncated: boolean } => {
  const result = adfToDocument(doc(...content), context)
  expect(result.document).not.toBeNull()
  expect(parseDocument(result.document).ok).toBe(true)

  return { ...result, document: result.document as Document }
}

const plain = (...content: object[]): string => toPlainText(convert(...content).document)

describe('adfToDocument : cas limites', () => {
  it('garde null, vide et sans contenu lisible à null', () => {
    for (const input of [
      null,
      undefined,
      '',
      doc(),
      doc(para()),
      { type: 'doc' },
      'x',
      42,
      [],
      doc({ type: 'paragraph', content: [text('')] }),
    ]) {
      const result = adfToDocument(input, context)
      if (input === 'x') {
        expect(result.document).not.toBeNull()
      } else {
        expect(result.document).toBeNull()
      }
    }
  })

  it('traite un texte brut (champ multiligne) comme un paragraphe par ligne', () => {
    const result = adfToDocument('un\ndeux', context)

    expect(result.document?.content).toHaveLength(2)
    expect(toPlainText(result.document as Document)).toBe('un\ndeux')
  })
})

describe('adfToDocument : blocs', () => {
  it('convertit le paragraphe et le saut de ligne', () => {
    const { document } = convert(para(text('avant'), { type: 'hardBreak' }, text('apres')))

    expect(document.content[0]).toEqual({
      type: 'paragraph',
      content: [
        { type: 'text', text: 'avant' },
        { type: 'hardBreak' },
        { type: 'text', text: 'apres' },
      ],
    })
  })

  it('borne les titres à trois niveaux', () => {
    const levels = [1, 2, 3, 4, 5, 6].map((level) => ({
      type: 'heading',
      attrs: { level },
      content: [text(`h${level}`)],
    }))
    const { document } = convert(...levels)

    expect(
      document.content.map((block) => (block.type === 'heading' ? block.attrs.level : null)),
    ).toEqual([1, 2, 3, 3, 3, 3])
  })

  it('convertit les listes à puces, numérotées et de tâches', () => {
    const { document } = convert(
      { type: 'bulletList', content: [{ type: 'listItem', content: [para(text('a'))] }] },
      {
        type: 'orderedList',
        attrs: { order: 4 },
        content: [{ type: 'listItem', content: [para(text('b'))] }],
      },
      { type: 'orderedList', content: [{ type: 'listItem', content: [para(text('c'))] }] },
      {
        type: 'taskList',
        content: [
          { type: 'taskItem', attrs: { state: 'DONE' }, content: [text('fait')] },
          { type: 'taskItem', attrs: { state: 'TODO' }, content: [text('reste')] },
        ],
      },
    )

    expect(document.content.map((block) => block.type)).toEqual([
      'bulletList',
      'orderedList',
      'orderedList',
      'taskList',
    ])
    expect(document.content[1]).toMatchObject({ attrs: { start: 4 } })
    expect(document.content[2]).not.toHaveProperty('attrs')
    const tasks = document.content[3]
    expect(tasks?.type === 'taskList' && tasks.content.map((item) => item.attrs?.checked)).toEqual([
      true,
      false,
    ])
  })

  it('met un paragraphe vide devant un item de liste qui ne commence pas par un paragraphe', () => {
    const { document } = convert({
      type: 'bulletList',
      content: [{ type: 'listItem', content: [{ type: 'codeBlock', content: [text('x')] }] }],
    })
    const list = document.content[0]

    expect(
      list?.type === 'bulletList' && list.content[0]?.content.map((block) => block.type),
    ).toEqual(['paragraph', 'codeBlock'])
  })

  it('garde une liste imbriquée et une liste de tâches dans une liste de tâches', () => {
    const { document } = convert(
      {
        type: 'bulletList',
        content: [
          {
            type: 'listItem',
            content: [
              para(text('haut')),
              { type: 'bulletList', content: [{ type: 'listItem', content: [para(text('bas'))] }] },
            ],
          },
        ],
      },
      {
        type: 'taskList',
        content: [
          { type: 'taskItem', content: [text('t')] },
          { type: 'taskList', content: [{ type: 'taskItem', content: [text('sous-t')] }] },
        ],
      },
    )

    expect(toPlainText(document)).toContain('bas')
    expect(toPlainText(document)).toContain('sous-t')
  })

  it('convertit la citation, le bloc de code et le filet', () => {
    const { document } = convert(
      { type: 'blockquote', content: [para(text('cite'))] },
      { type: 'codeBlock', attrs: { language: 'ts' }, content: [text('let a')] },
      { type: 'codeBlock', attrs: { language: 'pas valide!' } },
      { type: 'rule' },
    )

    expect(document.content).toEqual([
      {
        type: 'blockquote',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'cite' }] }],
      },
      { type: 'codeBlock', attrs: { language: 'ts' }, content: [{ type: 'text', text: 'let a' }] },
      { type: 'codeBlock' },
      { type: 'horizontalRule' },
    ])
  })

  it('convertit un panneau et un dépliant en citation, le titre du dépliant en tête', () => {
    const { document, unsupported } = convert(
      { type: 'panel', attrs: { panelType: 'warning' }, content: [para(text('attention'))] },
      { type: 'expand', attrs: { title: 'Plus' }, content: [para(text('detail'))] },
      { type: 'panel', content: [] },
    )

    expect(document.content.map((block) => block.type)).toEqual(['blockquote', 'blockquote'])
    expect(toPlainText(document)).toBe('attention\nPlus\ndetail')
    expect(unsupported).toEqual({})
  })

  it('écrit chaque ligne de tableau en un paragraphe de cellules séparées par " | "', () => {
    const cell = (type: string, value: string): object => ({ type, content: [para(text(value))] })

    expect(
      plain({
        type: 'table',
        content: [
          {
            type: 'tableRow',
            content: [cell('tableHeader', 'Nom'), cell('tableHeader', 'Valeur')],
          },
          {
            type: 'tableRow',
            content: [
              cell('tableCell', 'un'),
              { type: 'tableCell', content: [para(text('deux')), para(text('trois'))] },
            ],
          },
          { type: 'tableRow', content: [cell('tableCell', ''), cell('tableCell', '')] },
        ],
      }),
    ).toBe('Nom | Valeur\nun | deux trois')
  })

  it('nomme le fichier des médias dans une ligne', () => {
    const text = plain(
      { type: 'mediaSingle', content: [{ type: 'media', attrs: { __fileName: 'schema.png' } }] },
      {
        type: 'mediaGroup',
        content: [
          { type: 'media', attrs: { alt: 'photo' } },
          { type: 'media', attrs: {} },
        ],
      },
    )

    expect(text).toBe(
      '[Fichier joint : schema.png]\n[Fichier joint : photo]\n[Fichier joint : sans nom]',
    )
  })
})

describe('adfToDocument : texte et marques', () => {
  it('garde gras, italique, barré, code et lien', () => {
    const { document } = convert(
      para(
        text('a', [{ type: 'strong' }]),
        text('b', [{ type: 'em' }]),
        text('c', [{ type: 'strike' }]),
        text('d', [{ type: 'code' }]),
        text('e', [{ type: 'link', attrs: { href: 'https://example.com/x' } }]),
      ),
    )

    expect(document.content[0]).toMatchObject({
      content: [
        { text: 'a', marks: [{ type: 'bold' }] },
        { text: 'b', marks: [{ type: 'italic' }] },
        { text: 'c', marks: [{ type: 'strike' }] },
        { text: 'd', marks: [{ type: 'code' }] },
        { text: 'e', marks: [{ type: 'link', attrs: { href: 'https://example.com/x' } }] },
      ],
    })
  })

  it('abandonne soulignement, couleur, indice et autres marques en gardant le texte', () => {
    const { document } = convert(
      para(
        text('x', [
          { type: 'underline' },
          { type: 'textColor', attrs: { color: '#f00' } },
          { type: 'subsup', attrs: { type: 'sub' } },
          { type: 'backgroundColor' },
          { type: 'strong' },
        ]),
      ),
    )

    expect(document.content[0]).toEqual({
      type: 'paragraph',
      content: [{ type: 'text', text: 'x', marks: [{ type: 'bold' }] }],
    })
  })

  it('abandonne un lien dangereux et garde le texte', () => {
    const { document } = convert(
      para(text('clic', [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }])),
    )

    expect(document.content[0]).toEqual({
      type: 'paragraph',
      content: [{ type: 'text', text: 'clic' }],
    })
  })

  it('ne garde pas deux fois la même marque', () => {
    const { document } = convert(para(text('x', [{ type: 'strong' }, { type: 'strong' }])))

    expect(document.content[0]).toMatchObject({ content: [{ marks: [{ type: 'bold' }] }] })
  })
})

describe('adfToDocument : nœuds en ligne', () => {
  it("transforme une mention d'un compte relié en mention, sinon en texte", () => {
    const { document } = convert(
      para({ type: 'mention', attrs: { id: 'acc-bob', text: '@Bob Stone' } }, text(' et '), {
        type: 'mention',
        attrs: { id: 'acc-zed', text: '@Zed Inconnu' },
      }),
    )

    expect(document.content[0]).toEqual({
      type: 'paragraph',
      content: [
        { type: 'mention', attrs: { userId: BOB, label: 'Bob Stone' } },
        { type: 'text', text: ' et ' },
        { type: 'text', text: '@Zed Inconnu' },
      ],
    })
  })

  it("écrit l'émoji (son texte, sinon son nom court), la date, et le statut en texte", () => {
    expect(
      plain(
        para(
          { type: 'emoji', attrs: { shortName: ':smile:', text: 'S' } },
          text(' '),
          { type: 'emoji', attrs: { shortName: ':wave:' } },
          text(' '),
          { type: 'date', attrs: { timestamp: '1700000000000' } },
          text(' '),
          { type: 'date', attrs: { timestamp: 'pas-un-nombre' } },
          text(' '),
          { type: 'status', attrs: { text: 'A VALIDER' } },
        ),
      ),
    ).toBe('S :wave: 2023-11-14 pas-un-nombre A VALIDER')
  })

  it("transforme une carte vers un ticket d'un projet importé en référence, sinon en lien", () => {
    const { document } = convert(
      para(
        { type: 'inlineCard', attrs: { url: `${SITE}/browse/ORC-2` } },
        text(' '),
        { type: 'inlineCard', attrs: { url: `${SITE}/browse/OTH-2` } },
        text(' '),
        { type: 'inlineCard', attrs: { url: 'https://example.com/y' } },
      ),
      { type: 'blockCard', attrs: { url: `${SITE}/browse/ORC-9` } },
    )

    expect(document.content[0]).toMatchObject({
      content: [
        { type: 'issueRef', attrs: { key: 'ORC-2' } },
        { type: 'text' },
        { type: 'text', text: `${SITE}/browse/OTH-2`, marks: [{ type: 'link' }] },
        { type: 'text' },
        { type: 'text', text: 'https://example.com/y', marks: [{ type: 'link' }] },
      ],
    })
    expect(document.content[1]).toEqual({
      type: 'paragraph',
      content: [{ type: 'issueRef', attrs: { key: 'ORC-9' } }],
    })
  })

  it("lit l'adresse d'une carte dans ses données quand elle n'a pas d'attribut url", () => {
    const { document } = convert(
      para({ type: 'inlineCard', attrs: { data: { url: `${SITE}/browse/ORC-4` } } }),
    )

    expect(document.content[0]).toEqual({
      type: 'paragraph',
      content: [{ type: 'issueRef', attrs: { key: 'ORC-4' } }],
    })
  })

  it("lit l'adresse d'une carte dans ses données quand elle n'a pas d'attribut url", () => {
    const { document } = convert(
      para({ type: 'inlineCard', attrs: { data: { url: `${SITE}/browse/ORC-4` } } }),
    )

    expect(document.content[0]).toEqual({
      type: 'paragraph',
      content: [{ type: 'issueRef', attrs: { key: 'ORC-4' } }],
    })
  })

  it("ne prend pas pour un ticket une adresse d'un autre site", () => {
    const { document } = convert(
      para({ type: 'inlineCard', attrs: { url: 'https://autre.example.com/browse/ORC-2' } }),
    )

    expect(document.content[0]).toMatchObject({ content: [{ type: 'text' }] })
  })

  it('nomme le fichier d un média en ligne', () => {
    expect(plain(para({ type: 'mediaInline', attrs: { __fileName: 'a.txt' } }))).toBe(
      '[Fichier joint : a.txt]',
    )
  })
})

describe('adfToDocument : nœuds sans équivalent', () => {
  it('garde le texte de tout autre nœud et le compte', () => {
    const result = convert(
      {
        type: 'layoutSection',
        content: [
          { type: 'layoutColumn', content: [para(text('colonne un'))] },
          { type: 'layoutColumn', content: [para(text('colonne deux'))] },
        ],
      },
      { type: 'decisionList', content: [{ type: 'decisionItem', content: [text('on garde')] }] },
      { type: 'extension', attrs: { text: 'macro' } },
      para(text('avant '), { type: 'placeholder', attrs: { text: 'ici' } }),
    )

    expect(toPlainText(result.document)).toContain('colonne un')
    expect(toPlainText(result.document)).toContain('colonne deux')
    expect(toPlainText(result.document)).toContain('on garde')
    expect(toPlainText(result.document)).toContain('avant ici')
    expect(toPlainText(result.document)).toContain('macro')
    expect(result.unsupported).toEqual({
      layoutSection: 1,
      layoutColumn: 2,
      decisionList: 1,
      decisionItem: 1,
      extension: 1,
      placeholder: 1,
    })
  })

  it('traite un nœud sans type comme un nœud inconnu', () => {
    const result = convert({ content: [para(text('sans type'))] })

    expect(toPlainText(result.document)).toBe('sans type')
    expect(result.unsupported).toEqual({ unknown: 1 })
  })
})

describe('adfToDocument : bornes du document', () => {
  it('passe toujours parseDocument, même sur une imbrication trop profonde', () => {
    let node: object = para(text('au fond'))
    for (let level = 0; level < 20; level += 1) {
      node = { type: 'blockquote', content: [node] }
    }
    const result = adfToDocument(doc(node), context)

    expect(parseDocument(result.document).ok).toBe(true)
    expect(result.truncated).toBe(true)
    expect(toPlainText(result.document as Document)).toContain('au fond')
  })

  it('coupe à une frontière de bloc avec une note quand le contenu est trop gros', () => {
    const blocks = Array.from({ length: 60 }, (_, index) =>
      para(text(`${index} ${'x'.repeat(1_500)}`)),
    )
    const result = adfToDocument(doc(...blocks), context)
    const document = result.document as Document

    expect(result.truncated).toBe(true)
    expect(parseDocument(document).ok).toBe(true)
    expect(JSON.stringify(document).length).toBeLessThanOrEqual(DOCUMENT_MAX_SIZE)
    expect(toPlainText(document).endsWith(TRUNCATION_NOTE)).toBe(true)
    expect(document.content.length).toBeGreaterThan(5)
    expect(document.content.length).toBeLessThan(61)
    expect(toPlainText(document)).toContain('0 xxx')
  })

  it('garde le début quand un seul bloc dépasse la taille permise', () => {
    const result = adfToDocument(
      doc({ type: 'codeBlock', content: [text('y'.repeat(DOCUMENT_MAX_SIZE * 2))] }),
      context,
    )

    expect(parseDocument(result.document).ok).toBe(true)
    expect(result.truncated).toBe(true)
    expect(toPlainText(result.document as Document)).toContain('yyyy')
  })

  it('coupe un document de trop de nœuds', () => {
    const blocks = Array.from({ length: 6_000 }, () => ({ type: 'rule' }))
    const result = adfToDocument(doc(...blocks), context)

    expect(parseDocument(result.document).ok).toBe(true)
    expect(result.truncated).toBe(true)
  })
})
