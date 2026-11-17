import { describe, expect, it } from 'vitest'

import { fullDocument, textDocument, USER_ID } from './fixtures.js'
import {
  emptyDocument,
  isEmptyDocument,
  mentionedUserIds,
  parseDocument,
  referencedIssueKeys,
  toPlainText,
} from '../src/index.js'
import type { Document } from '../src/index.js'

const OTHER_ID = '0199a000-0000-7000-8000-000000000002'

describe('toPlainText', () => {
  it('rend un bloc par ligne, les mentions en @libellé et les références en clé', () => {
    expect(toPlainText(fullDocument())).toBe(
      [
        'Titre',
        'gras barré code',
        'lien @Alice voir PROJ-12',
        'a',
        'fait',
        'cité',
        'const a = 1',
      ].join('\n'),
    )
  })

  it('rend un saut de ligne dur en retour à la ligne, et ignore les blocs vides', () => {
    const document: Document = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'a' },
            { type: 'hardBreak' },
            { type: 'text', text: 'b' },
          ],
        },
        { type: 'paragraph' },
        { type: 'horizontalRule' },
        { type: 'paragraph', content: [{ type: 'text', text: 'c' }] },
      ],
    }

    expect(toPlainText(document)).toBe('a\nb\nc')
  })

  it('rend une chaîne vide pour un document vide', () => {
    expect(toPlainText(emptyDocument())).toBe('')
  })

  it('rend le texte des listes imbriquées', () => {
    const document: Document = {
      type: 'doc',
      content: [
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [
                { type: 'paragraph', content: [{ type: 'text', text: 'un' }] },
                {
                  type: 'orderedList',
                  content: [
                    {
                      type: 'listItem',
                      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'deux' }] }],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    }

    expect(toPlainText(document)).toBe('un\ndeux')
  })
})

describe('mentionedUserIds et referencedIssueKeys', () => {
  const document = (): Document => {
    const result = parseDocument({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'mention', attrs: { userId: USER_ID, label: 'A' } },
            { type: 'issueRef', attrs: { key: 'AB-1' } },
            { type: 'mention', attrs: { userId: OTHER_ID, label: 'B' } },
            { type: 'mention', attrs: { userId: USER_ID, label: 'A' } },
          ],
        },
        {
          type: 'blockquote',
          content: [
            {
              type: 'paragraph',
              content: [
                { type: 'issueRef', attrs: { key: 'CD-22' } },
                { type: 'issueRef', attrs: { key: 'AB-1' } },
              ],
            },
          ],
        },
      ],
    })
    if (!result.ok) {
      throw new Error(result.reason)
    }

    return result.document
  }

  it("liste les comptes mentionnés une fois chacun, dans l'ordre de lecture", () => {
    expect(mentionedUserIds(document())).toEqual([USER_ID, OTHER_ID])
  })

  it('liste les clés citées une fois chacune, y compris dans un bloc imbriqué', () => {
    expect(referencedIssueKeys(document())).toEqual(['AB-1', 'CD-22'])
  })

  it('ne rend rien pour un document sans mention ni référence', () => {
    expect(mentionedUserIds(textDocument('a'))).toEqual([])
    expect(referencedIssueKeys(textDocument('a'))).toEqual([])
  })
})

describe('emptyDocument et isEmptyDocument', () => {
  it('emptyDocument rend un document valide, neuf à chaque appel', () => {
    expect(parseDocument(emptyDocument()).ok).toBe(true)
    expect(emptyDocument()).not.toBe(emptyDocument())
  })

  it('un document sans texte, un texte de blancs ou des paragraphes vides sont vides', () => {
    expect(isEmptyDocument(emptyDocument())).toBe(true)
    expect(isEmptyDocument({ type: 'doc', content: [] })).toBe(true)
    expect(isEmptyDocument(textDocument('  \n '))).toBe(true)
  })

  it('un texte, une mention, une référence ou un filet font un document non vide', () => {
    expect(isEmptyDocument(textDocument('a'))).toBe(false)
    expect(isEmptyDocument({ type: 'doc', content: [{ type: 'horizontalRule' }] })).toBe(false)
    expect(
      isEmptyDocument({
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'mention', attrs: { userId: USER_ID, label: 'A' } }],
          },
        ],
      }),
    ).toBe(false)
    expect(
      isEmptyDocument({
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'issueRef', attrs: { key: 'AB-1' } }] }],
      }),
    ).toBe(false)
  })
})
