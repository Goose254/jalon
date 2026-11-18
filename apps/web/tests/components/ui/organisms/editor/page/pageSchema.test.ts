import { createPageExtensions, pageSchema } from '@jalon/editor/extensions'
import { getSchema, type AnyExtension } from '@tiptap/core'
import { describe, expect, it } from 'vitest'

import { usersOfAwareness } from '@/components/ui/organisms/editor/page/collab/collab.connection'
import { createPageEditorExtensions } from '@/components/ui/organisms/editor/page/createPageEditorExtensions'
import type { SuggestionBridge } from '@/components/ui/organisms/types/editor.types'

const BRIDGE: SuggestionBridge = {
  open: (): void => undefined,
  update: (): void => undefined,
  close: (): void => undefined,
  keyDown: (): boolean => false,
}

const extensions = (): AnyExtension[] =>
  createPageEditorExtensions(
    {
      pageId: 'p1',
      placeholder: '',
      getMembers: () => [],
      searchIssues: () => Promise.resolve([]),
      getPages: () => [],
      resolvePage: () => Promise.resolve(null),
      openPage: (): void => undefined,
    },
    BRIDGE,
  )

describe("schéma de l'éditeur de page", () => {
  it('garde exactement les nœuds, contenus et attributs du schéma partagé', () => {
    const shared = pageSchema()
    const editor = getSchema(extensions())

    expect(Object.keys(editor.nodes).sort()).toEqual(Object.keys(shared.nodes).sort())
    for (const [name, type] of Object.entries(shared.nodes)) {
      const mine = editor.nodes[name]!
      expect(mine.spec.content, name).toBe(type.spec.content)
      expect(mine.spec.group, name).toBe(type.spec.group)
      expect(Object.keys(mine.spec.attrs ?? {}).sort(), name).toEqual(
        Object.keys(type.spec.attrs ?? {}).sort(),
      )
      for (const [attr, definition] of Object.entries(type.spec.attrs ?? {})) {
        expect(mine.spec.attrs?.[attr]?.default, `${name}.${attr}`).toEqual(definition.default)
      }
    }
    expect(Object.keys(editor.marks).sort()).toEqual(Object.keys(shared.marks).sort())
  })

  it('pose le rôle de tableau que les commandes de ProseMirror lisent', () => {
    const { nodes } = getSchema(extensions())

    expect(nodes['table']!.spec['tableRole']).toBe('table')
    expect(nodes['tableRow']!.spec['tableRole']).toBe('row')
    expect(nodes['tableCell']!.spec['tableRole']).toBe('cell')
    expect(nodes['tableHeader']!.spec['tableRole']).toBe('header_cell')
  })

  it("part de la liste partagée, sans l'historique de ProseMirror", () => {
    const names = extensions().map((extension: AnyExtension): string => extension.name)

    expect(names).not.toContain('undoRedo')
    for (const shared of createPageExtensions()) {
      expect(names).toContain(shared.name)
    }
  })
})

describe('usersOfAwareness', () => {
  it('liste les autres participants, une fois par compte, avec le nom et la couleur du serveur', () => {
    const states = new Map<number, Record<string, unknown>>([
      [1, { user: { userId: 'me', name: 'Moi', color: '#112233' } }],
      [2, { user: { userId: 'u2', name: 'Sam', color: '#aa3344' } }],
      [3, { user: { userId: 'u2', name: 'Sam', color: '#aa3344' } }],
      [4, { user: { userId: 'u3', name: 'Léa' } }],
      [5, {}],
    ])

    expect(usersOfAwareness(states, 1)).toEqual([{ userId: 'u2', name: 'Sam', color: '#aa3344' }])
  })
})
