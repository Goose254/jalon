import type { Document } from '../src/index.js'

export const USER_ID = '0199a000-0000-7000-8000-000000000001'

/** Un document qui emploie chaque type de nœud et de marque, dans la forme que produit Tiptap. */
export const fullDocument = (): Document => ({
  type: 'doc',
  content: [
    {
      type: 'heading',
      attrs: { level: 2 },
      content: [{ type: 'text', text: 'Titre' }],
    },
    {
      type: 'paragraph',
      content: [
        { type: 'text', text: 'gras', marks: [{ type: 'bold' }, { type: 'italic' }] },
        { type: 'text', text: ' barré', marks: [{ type: 'strike' }] },
        { type: 'text', text: ' code', marks: [{ type: 'code' }] },
        { type: 'hardBreak' },
        {
          type: 'text',
          text: 'lien',
          marks: [
            {
              type: 'link',
              attrs: {
                href: 'https://example.com/a',
                target: '_blank',
                rel: 'noopener noreferrer nofollow',
                class: null,
              },
            },
          ],
        },
        { type: 'text', text: ' ' },
        { type: 'mention', attrs: { userId: USER_ID, label: 'Alice' } },
        { type: 'text', text: ' voir ' },
        { type: 'issueRef', attrs: { key: 'PROJ-12' } },
      ],
    },
    {
      type: 'bulletList',
      content: [
        {
          type: 'listItem',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'a' }] }],
        },
      ],
    },
    {
      type: 'orderedList',
      attrs: { start: 1 },
      content: [{ type: 'listItem', content: [{ type: 'paragraph' }] }],
    },
    {
      type: 'taskList',
      content: [
        {
          type: 'taskItem',
          attrs: { checked: true },
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'fait' }] }],
        },
      ],
    },
    {
      type: 'blockquote',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'cité' }] }],
    },
    {
      type: 'codeBlock',
      attrs: { language: 'ts' },
      content: [{ type: 'text', text: 'const a = 1' }],
    },
    { type: 'horizontalRule' },
  ],
})

/** Document d'un paragraphe de texte. */
export const textDocument = (text: string): Document => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
})

/** Une liste à puces imbriquée sur `levels` niveaux de listes. */
export const nestedLists = (levels: number): unknown => {
  let inner: unknown = { type: 'paragraph' }
  for (let level = 0; level < levels; level += 1) {
    inner = {
      type: 'bulletList',
      content: [
        { type: 'listItem', content: [{ type: 'paragraph' }, ...(level === 0 ? [] : [inner])] },
      ],
    }
  }

  return { type: 'doc', content: [inner] }
}
