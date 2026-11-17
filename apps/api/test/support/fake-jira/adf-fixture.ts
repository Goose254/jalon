/** Une description ADF qui porte chaque genre de nœud que l'import sait traiter, et quelques-uns qu'il ne sait pas. */

const text = (value: string, marks?: object[]): object => ({
  type: 'text',
  text: value,
  ...(marks === undefined ? {} : { marks }),
})
const para = (...content: object[]): object => ({ type: 'paragraph', content })

export const everyNodeDescription = (site: string): object => ({
  type: 'doc',
  version: 1,
  content: [
    { type: 'heading', attrs: { level: 1 }, content: [text('Titre un')] },
    { type: 'heading', attrs: { level: 5 }, content: [text('Titre cinq')] },
    para(
      text('gras', [{ type: 'strong' }]),
      text(' italique', [{ type: 'em' }]),
      text(' barre', [{ type: 'strike' }]),
      text(' code', [{ type: 'code' }]),
      text(' lien', [{ type: 'link', attrs: { href: 'https://example.com/page' } }]),
      text(' souligne', [{ type: 'underline' }]),
      text(' couleur', [{ type: 'textColor', attrs: { color: '#ff0000' } }]),
      text(' indice', [{ type: 'subsup', attrs: { type: 'sub' } }]),
      text(' dangereux', [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }]),
    ),
    para(
      { type: 'mention', attrs: { id: 'acc-bob', text: '@Bob Stone' } },
      text(' '),
      { type: 'mention', attrs: { id: 'acc-carol', text: '@Carol Unmapped' } },
      text(' '),
      { type: 'emoji', attrs: { shortName: ':smile:', text: 'smile-face' } },
      text(' '),
      { type: 'date', attrs: { timestamp: '1700000000000' } },
      text(' '),
      { type: 'status', attrs: { text: 'IN REVIEW', color: 'blue' } },
      { type: 'hardBreak' },
      { type: 'inlineCard', attrs: { url: `${site}/browse/ORC-2` } },
      text(' '),
      { type: 'inlineCard', attrs: { url: 'https://example.com/elsewhere' } },
      text(' '),
      { type: 'placeholder', attrs: { text: 'zone libre' } },
    ),
    {
      type: 'bulletList',
      content: [
        { type: 'listItem', content: [para(text('puce un'))] },
        { type: 'listItem', content: [para(text('puce deux'))] },
      ],
    },
    {
      type: 'orderedList',
      attrs: { order: 3 },
      content: [{ type: 'listItem', content: [para(text('etape trois'))] }],
    },
    {
      type: 'taskList',
      attrs: { localId: 'a' },
      content: [
        { type: 'taskItem', attrs: { localId: 'b', state: 'TODO' }, content: [text('a faire')] },
        { type: 'taskItem', attrs: { localId: 'c', state: 'DONE' }, content: [text('fait')] },
      ],
    },
    { type: 'blockquote', content: [para(text('citation'))] },
    { type: 'codeBlock', attrs: { language: 'js' }, content: [text('const x = 1')] },
    { type: 'rule' },
    { type: 'panel', attrs: { panelType: 'info' }, content: [para(text('dans un panneau'))] },
    { type: 'expand', attrs: { title: 'Details' }, content: [para(text('dans un depliant'))] },
    {
      type: 'table',
      content: [
        {
          type: 'tableRow',
          content: [
            { type: 'tableHeader', content: [para(text('Nom'))] },
            { type: 'tableHeader', content: [para(text('Valeur'))] },
          ],
        },
        {
          type: 'tableRow',
          content: [
            { type: 'tableCell', content: [para(text('un'))] },
            { type: 'tableCell', content: [para(text('deux'))] },
          ],
        },
      ],
    },
    {
      type: 'mediaSingle',
      content: [{ type: 'media', attrs: { id: 'm1', type: 'file', __fileName: 'schema.png' } }],
    },
    {
      type: 'mediaGroup',
      content: [{ type: 'media', attrs: { id: 'm2', type: 'file', __fileName: 'notes.pdf' } }],
    },
    { type: 'blockCard', attrs: { url: 'https://example.com/card' } },
    {
      type: 'layoutSection',
      content: [
        { type: 'layoutColumn', attrs: { width: 50 }, content: [para(text('dans une colonne'))] },
      ],
    },
    {
      type: 'decisionList',
      attrs: { localId: 'd' },
      content: [
        {
          type: 'decisionItem',
          attrs: { localId: 'e', state: 'DECIDED' },
          content: [text('decision prise')],
        },
      ],
    },
  ],
})

/** Un document ADF d'un paragraphe. */
export const simpleDoc = (value: string): object => ({
  type: 'doc',
  version: 1,
  content: [para(text(value))],
})

export const mentionDoc = (accountId: string, label: string, tail: string): object => ({
  type: 'doc',
  version: 1,
  content: [
    para({ type: 'mention', attrs: { id: accountId, text: `@${label}` } }, text(` ${tail}`)),
  ],
})
