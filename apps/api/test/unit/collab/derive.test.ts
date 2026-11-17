import { emptyDocument } from '@jalon/editor'
import { describe, expect, it } from 'vitest'
import * as Y from 'yjs'

import { deriveDocument, writeDocument } from '../../../src/collab/collab-derive.js'

const stateOf = (build: (doc: Y.Doc) => void): Uint8Array => {
  const doc = new Y.Doc()
  build(doc)

  return Y.encodeStateAsUpdate(doc)
}

describe('deriveDocument', () => {
  it('un fragment jamais écrit donne le document vide, que le validateur accepte', () => {
    expect(deriveDocument(Y.encodeStateAsUpdate(new Y.Doc()))).toEqual({
      ok: true,
      document: emptyDocument(),
      text: '',
    })
  })

  it('rend le document et son texte pour un état valide, avec les nœuds de page', () => {
    const state = stateOf((doc) =>
      writeDocument(doc, {
        type: 'doc',
        content: [
          {
            type: 'callout',
            attrs: { kind: 'note' },
            content: [{ type: 'paragraph', content: [{ type: 'text', text: 'bonjour' }] }],
          },
        ],
      }),
    )

    const derived = deriveDocument(state)

    expect(derived.ok && derived.text).toBe('bonjour')
  })

  it("refuse un état dont le JSON ne valide pas, sans toucher au document d'origine", () => {
    const doc = new Y.Doc()
    const heading = new Y.XmlElement('heading')
    heading.setAttribute('level', 9 as unknown as string)
    doc.getXmlFragment('default').insert(0, [heading])
    const before = Y.encodeStateAsUpdate(doc)

    const derived = deriveDocument(before)

    expect(derived).toEqual({ ok: false, reason: 'invalid' })
    expect(Y.encodeStateAsUpdate(doc)).toEqual(before)
  })

  it('écarte un nœud inconnu parmi des nœuds valides et refuse un état illisible', () => {
    const state = stateOf((doc) => {
      const fragment = doc.getXmlFragment('default')
      fragment.insert(0, [new Y.XmlElement('paragraph'), new Y.XmlElement('script')])
    })

    expect(deriveDocument(state).ok).toBe(true)
    expect(deriveDocument(new Uint8Array([1, 2, 3]))).toEqual({ ok: false, reason: 'derive' })
  })
})
