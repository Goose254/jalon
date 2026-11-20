import { describe, expect, it } from 'vitest'

import { ATTACHMENT_ID, fullDocument, PAGE_ID, pageDocument } from './fixtures.js'
import {
  emptyDocument,
  isEmptyDocument,
  PAGE_DOCUMENT_MAX_NODES,
  pageDocumentSchema,
  parseDocument,
  parsePageDocument,
  TABLE_MAX_COLUMNS,
  TABLE_MAX_ROWS,
  toPlainText,
} from '../src/index.js'

const reasonOf = (parse: typeof parsePageDocument, input: unknown): string | null => {
  const result = parse(input)

  return result.ok ? null : result.reason
}

const pageReason = (input: unknown): string | null => reasonOf(parsePageDocument, input)

const withBlock = (block: unknown): unknown => ({ type: 'doc', content: [block] })

const image = (attrs: unknown): unknown => ({ type: 'image', attrs })

const cell = (): unknown => ({ type: 'tableCell', content: [{ type: 'paragraph' }] })

const tableBlock = (rows: number, columns: number): unknown => ({
  type: 'table',
  content: Array.from({ length: rows }, () => ({
    type: 'tableRow',
    content: Array.from({ length: columns }, cell),
  })),
})

const table = (rows: number, columns: number): unknown => withBlock(tableBlock(rows, columns))

describe('parsePageDocument : documents valides', () => {
  it('accepte le document de page complet et le rend identique', () => {
    expect(parsePageDocument(pageDocument())).toEqual({ ok: true, document: pageDocument() })
  })

  it('accepte un document de ticket, que la page admet aussi', () => {
    expect(parsePageDocument(fullDocument()).ok).toBe(true)
  })

  it('accepte un tableau dans un tableau, une liste dans un encadré, une image dans une cellule', () => {
    const inner = {
      type: 'tableCell',
      content: [image({ attachmentId: ATTACHMENT_ID }), tableBlock(1, 1)],
    }
    const nested = withBlock({
      type: 'callout',
      content: [{ type: 'table', content: [{ type: 'tableRow', content: [inner] }] }],
    })

    expect(parsePageDocument(nested).ok).toBe(true)
  })

  it("accepte la forme d'un corps de requête par le schéma Zod", () => {
    expect(pageDocumentSchema.safeParse(pageDocument()).success).toBe(true)
    expect(pageDocumentSchema.safeParse(withBlock({ type: 'script' })).success).toBe(false)
  })
})

describe('parseDocument : un ticket refuse les tableaux, les images et les encadrés', () => {
  it.each([
    ['table', table(1, 1)],
    ['image', withBlock(image({ attachmentId: ATTACHMENT_ID }))],
    ['callout', withBlock({ type: 'callout', content: [{ type: 'paragraph' }] })],
  ])('refuse %s', (_name, input) => {
    expect(reasonOf(parseDocument, input)).toBe('unknown_node')
  })

  it('accepte une référence de page, et refuse un identifiant invalide', () => {
    const ref = (pageId: string): unknown =>
      withBlock({ type: 'paragraph', content: [{ type: 'pageRef', attrs: { pageId } }] })

    expect(reasonOf(parseDocument, ref(PAGE_ID))).toBe(null)
    expect(reasonOf(parseDocument, ref('x'))).toBe('invalid')
  })
})

describe('parsePageDocument : refus', () => {
  it('refuse un type de nœud ou de marque inconnu, un attribut inconnu', () => {
    expect(pageReason(withBlock({ type: 'script' }))).toBe('unknown_node')
    expect(
      pageReason(
        withBlock({
          type: 'paragraph',
          content: [{ type: 'text', text: 'x', marks: [{ type: 'underline' }] }],
        }),
      ),
    ).toBe('unknown_mark')
    expect(pageReason(withBlock({ type: 'table', attrs: { border: 1 }, content: [] }))).toBe(
      'unknown_attribute',
    )
    expect(pageReason(withBlock(image({ attachmentId: ATTACHMENT_ID, src: 'x' })))).toBe(
      'unknown_attribute',
    )
  })

  it("refuse une image qui porte une adresse ou dont l'identifiant n'est pas valide", () => {
    expect(pageReason(withBlock(image({ src: 'https://example.com/a.png' })))).toBe(
      'unknown_attribute',
    )
    expect(pageReason(withBlock(image({ attachmentId: 'https://example.com/a.png' })))).toBe(
      'invalid',
    )
    expect(pageReason(withBlock(image({ attachmentId: null })))).toBe('invalid')
  })

  it("borne le texte alternatif et la largeur d'une image", () => {
    const tooWide = image({ attachmentId: ATTACHMENT_ID, width: 100_000 })
    const tooLong = image({ attachmentId: ATTACHMENT_ID, alt: 'a'.repeat(501) })

    expect(pageReason(withBlock(tooWide))).toBe('invalid')
    expect(pageReason(withBlock(tooLong))).toBe('invalid')
    expect(
      pageReason(withBlock(image({ attachmentId: ATTACHMENT_ID, alt: null, width: null }))),
    ).toBe(null)
  })

  it("refuse un genre d'encadré inconnu et une référence de page sans identifiant valide", () => {
    expect(
      pageReason(
        withBlock({ type: 'callout', attrs: { kind: 'fatal' }, content: [{ type: 'paragraph' }] }),
      ),
    ).toBe('invalid')
    expect(
      pageReason(
        withBlock({ type: 'paragraph', content: [{ type: 'pageRef', attrs: { pageId: 'x' } }] }),
      ),
    ).toBe('invalid')
  })

  it('borne le nombre de lignes et de colonnes', () => {
    expect(pageReason(table(TABLE_MAX_ROWS, 1))).toBe(null)
    expect(pageReason(table(TABLE_MAX_ROWS + 1, 1))).toBe('invalid')
    expect(pageReason(table(1, TABLE_MAX_COLUMNS))).toBe(null)
    expect(pageReason(table(1, TABLE_MAX_COLUMNS + 1))).toBe('invalid')
    expect(pageReason(withBlock({ type: 'table', content: [] }))).toBe('invalid')
  })

  it('refuse une cellule vide de contenu et une étendue hors bornes', () => {
    const emptyCell = withBlock({
      type: 'table',
      content: [{ type: 'tableRow', content: [{ type: 'tableCell', content: [] }] }],
    })
    const span = withBlock({
      type: 'table',
      content: [
        {
          type: 'tableRow',
          content: [{ type: 'tableCell', attrs: { colspan: 0 }, content: [{ type: 'paragraph' }] }],
        },
      ],
    })

    expect(pageReason(emptyCell)).toBe('invalid')
    expect(pageReason(span)).toBe('invalid')
  })

  it("refuse un document trop profond ou trop gros, avec des bornes plus larges qu'un ticket", () => {
    let deep: unknown = { type: 'paragraph' }
    for (let level = 0; level < 9; level += 1) {
      deep = { type: 'callout', content: [deep] }
    }

    expect(reasonOf(parseDocument, withBlock(deep))).toBe('unknown_node')
    expect(pageReason(withBlock(deep))).toBe(null)
    let tooDeep: unknown = { type: 'paragraph' }
    for (let level = 0; level < 25; level += 1) {
      tooDeep = { type: 'callout', content: [tooDeep] }
    }
    expect(pageReason(withBlock(tooDeep))).toBe('too_deep')
    const many = {
      type: 'doc',
      content: Array.from({ length: PAGE_DOCUMENT_MAX_NODES }, () => ({ type: 'paragraph' })),
    }
    expect(pageReason(many)).toBe('too_many_nodes')
  })
})

describe('extraction du texte et document vide', () => {
  it('rend les cellules par ligne, le texte alternatif des images et le contenu des encadrés', () => {
    const result = parsePageDocument(pageDocument())

    expect(result.ok && toPlainText(result.document)).toBe(
      ['Nom\tRôle', 'Alice\tLead', 'schéma', 'Attention', 'voir'].join('\n'),
    )
  })

  it('un document ne porte une image, une référence ou un tableau que par son contenu', () => {
    const imageOnly = parsePageDocument(withBlock(image({ attachmentId: ATTACHMENT_ID })))

    expect(imageOnly.ok && isEmptyDocument(imageOnly.document)).toBe(false)
    expect(isEmptyDocument(emptyDocument())).toBe(true)
  })
})
