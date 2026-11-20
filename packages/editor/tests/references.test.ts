import { describe, expect, it } from 'vitest'

import { ATTACHMENT_ID, PAGE_ID, pageDocument } from './fixtures.js'
import {
  parsePageDocument,
  referencedAttachmentIds,
  referencedPageIds,
  withImageIds,
  withoutImages,
} from '../src/index.js'
import type { PageDocument } from '../src/index.js'

const page = (): PageDocument => {
  const parsed = parsePageDocument(pageDocument())
  if (!parsed.ok) {
    throw new Error(parsed.reason)
  }

  return parsed.document
}

describe('références extraites', () => {
  it('liste les pages citées et les pièces jointes affichées, sans doublon', () => {
    const document = page()

    expect(referencedPageIds(document)).toEqual([PAGE_ID])
    expect(referencedAttachmentIds(document)).toEqual([ATTACHMENT_ID])
    expect(
      referencedAttachmentIds({ type: 'doc', content: [...document.content, ...document.content] }),
    ).toEqual([ATTACHMENT_ID])
  })
})

describe('withoutImages', () => {
  it('garde les images permises et retire les autres', () => {
    expect(withoutImages(page(), new Set([ATTACHMENT_ID]))).toEqual(page())
    const stripped = withoutImages(page(), new Set())

    expect(referencedAttachmentIds(stripped)).toEqual([])
    expect(stripped.content.map((node) => node.type)).toEqual(['table', 'callout', 'paragraph'])
  })

  it("laisse un paragraphe vide dans un conteneur qui n'a que l'image, et le document reste valide", () => {
    const document: unknown = {
      type: 'doc',
      content: [
        {
          type: 'callout',
          content: [{ type: 'image', attrs: { attachmentId: ATTACHMENT_ID } }],
        },
        {
          type: 'table',
          content: [
            {
              type: 'tableRow',
              content: [
                {
                  type: 'tableCell',
                  content: [{ type: 'image', attrs: { attachmentId: ATTACHMENT_ID } }],
                },
              ],
            },
          ],
        },
      ],
    }
    const parsed = parsePageDocument(document)
    if (!parsed.ok) {
      throw new Error(parsed.reason)
    }
    const stripped = withoutImages(parsed.document, new Set())

    expect(parsePageDocument(stripped).ok).toBe(true)
    expect(referencedAttachmentIds(stripped)).toEqual([])
  })
})

describe('withImageIds', () => {
  const COPY_ID = '40000000-0000-4000-8000-0000000000c9'

  it("renvoie les images vers les pièces jointes copiées et retire celles qui n'ont pas de copie", () => {
    const moved = withImageIds(page(), new Map([[ATTACHMENT_ID, COPY_ID]]))
    const dropped = withImageIds(page(), new Map())

    expect(referencedAttachmentIds(moved)).toEqual([COPY_ID])
    expect(referencedAttachmentIds(dropped)).toEqual([])
    expect(parsePageDocument(moved).ok).toBe(true)
  })
})
