import { describe, expect, it } from 'vitest'

import { pageDocument } from './fixtures.js'
import { createPageExtensions, pageSchema } from '../src/extensions/index.js'
import { parsePageDocument } from '../src/index.js'

describe('extensions de page', () => {
  it('le schéma ProseMirror admet tous les nœuds du validateur et rend le JSON que celui-ci accepte', () => {
    const node = pageSchema().nodeFromJSON(pageDocument())
    node.check()
    const result = parsePageDocument(node.toJSON())

    expect(result).toEqual({ ok: true, document: node.toJSON() })
  })

  it('le schéma complète les valeurs par défaut sans sortir de ce que le validateur accepte', () => {
    const node = pageSchema().nodeFromJSON({
      type: 'doc',
      content: [
        { type: 'callout', content: [{ type: 'paragraph' }] },
        { type: 'image', attrs: { attachmentId: '0199a000-0000-7000-8000-0000000000a1' } },
      ],
    })

    expect(parsePageDocument(node.toJSON()).ok).toBe(true)
  })

  it("la liste d'extensions ne comprend ni soulignement ni historique", () => {
    const names = createPageExtensions().map((extension) => extension.name)

    expect(names).not.toContain('underline')
    expect(names).not.toContain('undoRedo')
    expect(names).toEqual(
      expect.arrayContaining(['table', 'image', 'callout', 'pageRef', 'mention']),
    )
  })
})
