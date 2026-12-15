import { describe, expect, it } from 'vitest'

import { fullDocument, nestedLists, textDocument, USER_ID } from './fixtures.js'
import {
  DOCUMENT_MAX_NODES,
  LINK_REL,
  LINK_TARGET,
  documentSchema,
  parseDocument,
} from '../src/index.js'

const reason = (input: unknown): string | null => {
  const result = parseDocument(input)

  return result.ok ? null : result.reason
}

const withInline = (inline: unknown): unknown => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [inline] }],
})

const withLink = (href: unknown): unknown =>
  withInline({ type: 'text', text: 'x', marks: [{ type: 'link', attrs: { href } }] })

describe('parseDocument : documents valides', () => {
  it('accepte le document complet et le rend identique', () => {
    const result = parseDocument(fullDocument())

    expect(result).toEqual({ ok: true, document: fullDocument() })
  })

  it("accepte le document vide d'un éditeur neuf et un contenu vide", () => {
    expect(parseDocument({ type: 'doc', content: [{ type: 'paragraph' }] }).ok).toBe(true)
    expect(parseDocument({ type: 'doc', content: [] }).ok).toBe(true)
  })

  it("rend une copie : le résultat ne partage rien avec l'entrée", () => {
    const input = textDocument('a')
    const result = parseDocument(input)

    expect(result.ok && result.document).not.toBe(input)
  })

  it('accepte un lien mailto et un lien http', () => {
    expect(parseDocument(withLink('mailto:alice@example.com')).ok).toBe(true)
    expect(parseDocument(withLink('http://example.com/x?y=1#z')).ok).toBe(true)
  })

  it('accepte les attributs que Tiptap 3 ajoute à une liste ordonnée', () => {
    const list = {
      type: 'orderedList',
      attrs: { start: 3, type: null },
      content: [{ type: 'listItem', content: [{ type: 'paragraph' }] }],
    }

    expect(parseDocument({ type: 'doc', content: [list] }).ok).toBe(true)
  })
})

describe('parseDocument : refus de structure', () => {
  it.each([null, undefined, 'texte', 42, [], {}, { type: 'paragraph' }, { type: 'doc' }])(
    "refuse une entrée qui n'est pas un document (%j)",
    (input) => {
      expect(reason(input)).toBe('not_a_document')
    },
  )

  it('refuse un type de nœud inconnu', () => {
    expect(reason({ type: 'doc', content: [{ type: 'script' }] })).toBe('unknown_node')
    expect(reason({ type: 'doc', content: [{ type: 'doc', content: [] }] })).toBe('unknown_node')
    expect(reason({ type: 'doc', content: [{ content: [] }] })).toBe('unknown_node')
    expect(reason(withInline({ type: 'image', attrs: { src: 'x' } }))).toBe('unknown_node')
  })

  it('refuse un type de marque inconnu', () => {
    const mark = { type: 'text', text: 'x', marks: [{ type: 'underline' }] }

    expect(reason(withInline(mark))).toBe('unknown_mark')
    expect(reason(withInline({ type: 'text', text: 'x', marks: [null] }))).toBe('unknown_mark')
  })

  it('refuse un attribut inconnu, sur un nœud, une marque ou des attributs', () => {
    expect(
      reason({ type: 'doc', content: [{ type: 'paragraph', attrs: { align: 'left' } }] }),
    ).toBe('unknown_attribute')
    expect(reason({ type: 'doc', content: [], extra: 1 })).toBe('unknown_attribute')
    expect(reason(withInline({ type: 'text', text: 'x', style: 'color:red' }))).toBe(
      'unknown_attribute',
    )
    expect(
      reason(withInline({ type: 'text', text: 'x', marks: [{ type: 'bold', attrs: {} }] })),
    ).toBe('unknown_attribute')
    expect(
      reason(withInline({ type: 'mention', attrs: { userId: USER_ID, label: 'A', id: 'x' } })),
    ).toBe('unknown_attribute')
  })

  it('refuse un contenu qui viole la structure', () => {
    const heading = (level: number) => ({
      type: 'doc',
      content: [{ type: 'heading', attrs: { level }, content: [] }],
    })

    expect(reason(heading(4))).toBe('invalid')
    expect(reason(heading(0))).toBe('invalid')
    expect(reason({ type: 'doc', content: [{ type: 'bulletList', content: [] }] })).toBe('invalid')
    expect(
      reason({
        type: 'doc',
        content: [
          {
            type: 'bulletList',
            content: [{ type: 'listItem', content: [{ type: 'bulletList', content: [] }] }],
          },
        ],
      }),
    ).toBe('invalid')
    expect(reason(withInline({ type: 'text', text: '' }))).toBe('invalid')
    expect(
      reason(withInline({ type: 'mention', attrs: { userId: 'pas-un-uuid', label: 'A' } })),
    ).toBe('invalid')
    expect(reason(withInline({ type: 'issueRef', attrs: { key: 'proj-1' } }))).toBe('invalid')
    expect(reason({ type: 'doc', content: [{ type: 'paragraph', content: 'texte' }] })).toBe(
      'invalid',
    )
  })

  it('refuse deux marques du même type sur un texte', () => {
    const marks = [{ type: 'bold' }, { type: 'bold' }]

    expect(reason(withInline({ type: 'text', text: 'x', marks }))).toBe('invalid')
  })

  it('refuse du texte hors paragraphe, et un bloc de code avec des marques', () => {
    expect(reason({ type: 'doc', content: [{ type: 'text', text: 'x' }] })).toBe('invalid')
    expect(
      reason({
        type: 'doc',
        content: [
          { type: 'codeBlock', content: [{ type: 'text', text: 'x', marks: [{ type: 'bold' }] }] },
        ],
      }),
    ).toBe('unknown_attribute')
  })
})

describe('parseDocument : entrées hostiles', () => {
  it.each([
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    ' javascript:alert(1)',
    'java\nscript:alert(1)',
    'java\tscript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'file:///etc/passwd',
    'ftp://example.com/x',
    '//example.com/x',
    '/chemin/relatif',
    'example.com',
    'https://example.com/a b',
    '',
  ])('refuse le lien %j', (href) => {
    expect(reason(withLink(href))).toBe('bad_link')
  })

  it.each([
    { target: '_self', rel: 'opener' },
    { target: '_blank', rel: 'noopener' },
    { target: null, rel: null },
    { class: null },
    {},
  ])("ne garde jamais le target ni le rel que l'auteur fournit (%j)", (extra) => {
    const result = parseDocument(
      withInline({
        type: 'text',
        text: 'x',
        marks: [{ type: 'link', attrs: { href: 'https://example.com', ...extra } }],
      }),
    )

    expect(result).toMatchObject({ ok: true })
    expect(JSON.stringify(result)).toContain(
      JSON.stringify({ href: 'https://example.com', target: LINK_TARGET, rel: LINK_REL }),
    )
    expect(JSON.stringify(result)).not.toContain('opener"')
  })

  it("refuse un lien sans adresse ou dont l'adresse n'est pas du texte", () => {
    expect(reason(withInline({ type: 'text', text: 'x', marks: [{ type: 'link' }] }))).toBe(
      'bad_link',
    )
    expect(reason(withLink(42))).toBe('bad_link')
    expect(reason(withLink({ toString: 'javascript:1' }))).toBe('bad_link')
  })

  it('refuse une adresse de lien trop longue', () => {
    expect(reason(withLink(`https://example.com/${'a'.repeat(2_000)}`))).toBe('bad_link')
  })

  it('refuse les clés de pollution de prototype sans rien polluer', () => {
    const inputs = [
      '{"type":"doc","content":[],"__proto__":{"polluted":true}}',
      '{"type":"doc","content":[{"type":"paragraph","__proto__":{"polluted":true}}]}',
      '{"type":"doc","content":[{"type":"paragraph","constructor":{"prototype":{"polluted":true}}}]}',
      '{"type":"doc","content":[{"type":"heading","attrs":{"level":1,"__proto__":{"polluted":true}}}]}',
      '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"x","marks":[{"type":"bold","__proto__":{"polluted":true}}]}]}]}',
      '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"x","prototype":{}}]}]}',
    ]

    for (const raw of inputs) {
      expect(parseDocument(JSON.parse(raw)).ok, raw).toBe(false)
    }
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined()
  })

  it("refuse un objet qui n'est pas un objet simple", () => {
    class Fake {
      type = 'doc'
      content: unknown[] = []
    }

    expect(reason(new Fake())).toBe('not_a_document')
    expect(reason(new Map([['type', 'doc']]))).toBe('not_a_document')
    expect(reason({ type: 'doc', content: [new Date()] })).toBe('invalid')
  })

  it('accepte 12 niveaux et refuse le 13e, sans épuiser la pile sur une imbrication énorme', () => {
    const levels = (count: number): unknown => {
      let node: unknown = { type: 'paragraph' }
      for (let level = 1; level < count; level += 1) {
        node = { type: 'blockquote', content: [node] }
      }

      return { type: 'doc', content: [node] }
    }

    expect(parseDocument(levels(12)).ok).toBe(true)
    expect(reason(levels(13))).toBe('too_deep')
    expect(reason(levels(100_000))).toBe('too_deep')
    expect(reason(nestedLists(7))).toBe('too_deep')
  })

  it('refuse plus de 5 000 nœuds, sans parcourir au-delà', () => {
    const paragraphs = (count: number): unknown => ({
      type: 'doc',
      content: Array.from({ length: count }, () => ({ type: 'paragraph' })),
    })

    expect(reason(paragraphs(DOCUMENT_MAX_NODES))).toBe('too_many_nodes')
    expect(reason(paragraphs(1_000_000))).toBe('too_many_nodes')
  })

  it('refuse un document de plus de 60 000 caractères sérialisés', () => {
    expect(parseDocument(textDocument('a'.repeat(59_000))).ok).toBe(true)
    expect(reason(textDocument('a'.repeat(60_000)))).toBe('too_large')
  })

  it("refuse une entrée qui ne se sérialise pas (cycle) sans lever d'exception", () => {
    const loop: Record<string, unknown> = { type: 'paragraph' }
    loop['self'] = loop

    expect(reason({ type: 'doc', content: [loop] })).toBe('invalid')
    const cyclic: Record<string, unknown> = { type: 'doc', content: [] }
    cyclic['content'] = [cyclic]
    expect(reason(cyclic)).toBe('unknown_node')
  })

  it('ne lève jamais, quelle que soit la forme reçue', () => {
    const shapes: unknown[] = [
      { type: 'doc', content: [[]] },
      { type: 'doc', content: [null] },
      { type: 'doc', content: [{ type: 7 }] },
      { type: 'doc', content: [{ type: 'paragraph', marks: 'x' }] },
      { type: 'doc', content: [{ type: 'paragraph', content: { length: 1e9 } }] },
      { type: 'doc', content: [{ type: 'paragraph', content: [1n] }] },
    ]

    for (const shape of shapes) {
      expect(() => parseDocument(shape)).not.toThrow()
      expect(parseDocument(shape).ok).toBe(false)
    }
  })
})

describe('documentSchema', () => {
  it('accepte un document valide et rend sa copie', () => {
    const parsed = documentSchema.safeParse(fullDocument())

    expect(parsed.success && parsed.data).toEqual(fullDocument())
  })

  it('refuse avec le motif du refus', () => {
    const parsed = documentSchema.safeParse({ type: 'doc', content: [{ type: 'script' }] })

    expect(parsed.success).toBe(false)
    expect(!parsed.success && parsed.error.issues[0]?.message).toBe('unknown_node')
  })
})

describe('caractère nul dans un document', () => {
  it("refuse un texte qui porte un caractère nul, que PostgreSQL n'enregistre pas", () => {
    const document = {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'avant\u0000après' }] }],
    }

    expect(documentSchema.safeParse(document).success).toBe(false)
    expect(parseDocument(document).ok).toBe(false)
  })
})
