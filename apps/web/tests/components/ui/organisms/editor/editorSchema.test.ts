import { parseDocument } from '@jalon/editor'
import { Editor } from '@tiptap/core'
import { afterEach, describe, expect, it } from 'vitest'

import { createExtensions } from '@/components/ui/organisms/editor/extensions/createExtensions'
import type { SuggestionBridge } from '@/components/ui/organisms/types/editor.types'

const bridge: SuggestionBridge = {
  open: () => undefined,
  update: () => undefined,
  close: () => undefined,
  keyDown: () => false,
}

let editor: Editor | null = null

const make = (content: unknown): Editor => {
  editor = new Editor({
    extensions: createExtensions({
      placeholder: '',
      getMembers: () => [],
      searchIssues: () => Promise.resolve([]),
      bridge,
      onSubmit: () => undefined,
    }),
    content: content as string,
  })

  return editor
}

afterEach(() => {
  editor?.destroy()
  editor = null
})

describe("les extensions de l'éditeur produisent le format du schéma partagé", () => {
  it("accepte tout ce que la barre d'outils sait produire", () => {
    const made = make({
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Titre' }] },
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'a',
              marks: [{ type: 'bold' }, { type: 'italic' }, { type: 'strike' }],
            },
            { type: 'text', text: 'b', marks: [{ type: 'code' }] },
            {
              type: 'text',
              text: 'lien',
              marks: [{ type: 'link', attrs: { href: 'https://example.com' } }],
            },
            {
              type: 'mention',
              attrs: { userId: '20000000-0000-4000-8000-000000000002', label: 'Sam' },
            },
            { type: 'issueRef', attrs: { key: 'ALP-3' } },
            { type: 'pageRef', attrs: { pageId: '30000000-0000-4000-8000-000000000003' } },
            { type: 'hardBreak' },
          ],
        },
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'x' }] }],
            },
          ],
        },
        {
          type: 'orderedList',
          attrs: { start: 1 },
          content: [
            {
              type: 'listItem',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'y' }] }],
            },
          ],
        },
        {
          type: 'taskList',
          content: [
            {
              type: 'taskItem',
              attrs: { checked: false },
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'z' }] }],
            },
          ],
        },
        {
          type: 'blockquote',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'q' }] }],
        },
        { type: 'codeBlock', content: [{ type: 'text', text: 'let a' }] },
        { type: 'horizontalRule' },
      ],
    })

    const result = parseDocument(made.getJSON())
    expect(result.ok).toBe(true)
  })

  it("ne garde ni l'attribut title d'un lien ni un titre au-delà du niveau 3 ni un lien dangereux", () => {
    const made = make(
      '<h5>Titre</h5><p><a href="https://example.com" title="info">ok</a> <a href="javascript:alert(1)">piège</a> <u>souligné</u></p>',
    )

    const json = JSON.stringify(made.getJSON())
    expect(json).not.toContain('javascript:')
    expect(json).not.toContain('"title"')
    expect(json).not.toContain('underline')
    expect(json).not.toContain('"level":5')
    expect(parseDocument(made.getJSON()).ok).toBe(true)
  })

  it('transforme le HTML collé en nœuds du schéma seulement', () => {
    const made = make('<table><tr><td>cellule</td></tr></table><img src="x"><p>reste</p>')

    expect(parseDocument(made.getJSON()).ok).toBe(true)
  })

  it('rend toujours le même rel et le même target, quoi que porte le document', () => {
    const made = make({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'lien',
              marks: [
                {
                  type: 'link',
                  attrs: { href: 'https://example.com/a', target: '_self', rel: 'opener' },
                },
              ],
            },
          ],
        },
      ],
    })

    const html = made.getHTML()
    expect(html).toContain('rel="noopener noreferrer nofollow"')
    expect(html).toContain('target="_blank"')
    expect(html).not.toContain('opener"')
  })
})
