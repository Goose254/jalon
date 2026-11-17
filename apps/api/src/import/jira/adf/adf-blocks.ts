// -- Imports bibliothèques --
import type {
  BlockNode,
  ListItemNode,
  OrderedListNode,
  ParagraphNode,
  TaskItemNode,
} from '@jalon/editor'

// -- Imports internes --
import { cardInline, inlineContent, inlineOf, mediaLine } from './adf-inline.js'
import { INLINE_TYPES, lineOf, textOf } from './adf-text.js'
import { asNode, attrsOf, childrenOf, count, typeOf } from './adf-types.js'
import type { AdfContext, AdfNode, Tally } from './adf-types.js'

const LANGUAGE = /^[A-Za-z0-9#+_.-]{1,30}$/

const paragraphOf = (text: string): ParagraphNode =>
  text === '' ? { type: 'paragraph' } : { type: 'paragraph', content: [{ type: 'text', text }] }

const withContent = <T extends { type: string }>(node: T, content: unknown[]): T =>
  content.length === 0 ? node : { ...node, content }

/** Un item de liste commence toujours par un paragraphe : un paragraphe vide est ajouté devant un autre bloc. */
const itemContent = (blocks: BlockNode[]): [ParagraphNode, ...BlockNode[]] => {
  const [first, ...rest] = blocks

  return first?.type === 'paragraph' ? [first, ...rest] : [{ type: 'paragraph' }, ...blocks]
}

const listItem = (node: AdfNode, context: AdfContext, tally: Tally): ListItemNode => ({
  type: 'listItem',
  content: itemContent(blocksOf(childrenOf(node), context, tally)),
})

const taskItems = (node: AdfNode, context: AdfContext, tally: Tally): TaskItemNode[] => {
  const items: TaskItemNode[] = []
  for (const value of childrenOf(node)) {
    const child = asNode(value)
    const type = child === null ? '' : typeOf(child)
    if (child !== null && type === 'taskItem') {
      items.push({
        type: 'taskItem',
        attrs: { checked: attrsOf(child)['state'] === 'DONE' },
        content: [
          withContent({ type: 'paragraph' }, inlineOf(child, context, tally)) as ParagraphNode,
        ],
      })
    } else if (child !== null && type === 'taskList' && items.length > 0) {
      // Une liste de tâches dans une liste de tâches : elle devient le contenu du dernier item.
      items[items.length - 1]?.content.push(...blocksOf([child], context, tally))
    }
  }

  return items
}

/** Une ligne par ligne de tableau : les cellules, séparées par " | ". */
const tableRows = (node: AdfNode): BlockNode[] =>
  childrenOf(node).flatMap((value) => {
    const row = asNode(value)
    const cells = row === null ? [] : childrenOf(row).map((cell) => lineOf(asNode(cell) ?? {}))
    const text = cells.join(' | ')

    return cells.every((cell) => cell === '') ? [] : [paragraphOf(text)]
  })

/** Les lignes « fichier joint » des médias d'un nœud média, d'un groupe ou d'un média seul. */
const mediaLines = (node: AdfNode): BlockNode[] => {
  if (typeOf(node) === 'media') {
    return [paragraphOf(mediaLine(node))]
  }

  return childrenOf(node).flatMap((value) => {
    const child = asNode(value)

    return child !== null && typeOf(child) === 'media' ? [paragraphOf(mediaLine(child))] : []
  })
}

const quote = (blocks: BlockNode[]): BlockNode[] =>
  blocks.length === 0 ? [] : [{ type: 'blockquote', content: blocks }]

/** Un nœud ADF sans équivalent : ses enfants sont convertis (en blocs, ou en un paragraphe s'ils sont en ligne), sinon son texte devient un paragraphe. */
const fallback = (node: AdfNode, context: AdfContext, tally: Tally): BlockNode[] => {
  count(tally, typeOf(node))
  const children = childrenOf(node)
  const allInline = children.every((child) => INLINE_TYPES.has(typeOf(asNode(child) ?? {})))
  if (children.length > 0 && !allInline) {
    return blocksOf(children, context, tally)
  }
  if (children.length > 0) {
    return [
      withContent({ type: 'paragraph' }, inlineContent(children, context, tally)) as ParagraphNode,
    ]
  }
  const text = textOf(node).trim()

  return text === '' ? [] : [paragraphOf(text)]
}

/** Un nœud ADF de niveau bloc vers zéro, un ou plusieurs blocs de Jalon. */
export const blockOf = (node: AdfNode, context: AdfContext, tally: Tally): BlockNode[] => {
  const attrs = attrsOf(node)
  switch (typeOf(node)) {
    case 'paragraph':
      return [withContent({ type: 'paragraph' }, inlineOf(node, context, tally)) as ParagraphNode]
    case 'heading': {
      const level = Math.min(3, Math.max(1, Number(attrs['level']) || 1)) as 1 | 2 | 3

      return [
        {
          ...withContent({ type: 'heading' }, inlineOf(node, context, tally)),
          attrs: { level },
        } as BlockNode,
      ]
    }
    case 'bulletList': {
      const content = childrenOf(node).flatMap((child) => {
        const item = asNode(child)

        return item === null ? [] : [listItem(item, context, tally)]
      })

      return content.length === 0 ? [] : [{ type: 'bulletList', content }]
    }
    case 'orderedList': {
      const content = childrenOf(node).flatMap((child) => {
        const item = asNode(child)

        return item === null ? [] : [listItem(item, context, tally)]
      })
      const order = Number(attrs['order'])
      const start =
        Number.isInteger(order) && order > 1 && order <= 999_999 ? { attrs: { start: order } } : {}

      return content.length === 0
        ? []
        : [{ type: 'orderedList', ...start, content } as OrderedListNode]
    }
    case 'taskList': {
      const content = taskItems(node, context, tally)

      return content.length === 0 ? [] : [{ type: 'taskList', content }]
    }
    case 'blockquote':
    case 'panel':
      return quote(blocksOf(childrenOf(node), context, tally))
    case 'expand':
    case 'nestedExpand': {
      const title = typeof attrs['title'] === 'string' ? attrs['title'].trim() : ''

      return quote([
        ...(title === '' ? [] : [paragraphOf(title)]),
        ...blocksOf(childrenOf(node), context, tally),
      ])
    }
    case 'codeBlock': {
      const text = textOf(node)
      const language =
        typeof attrs['language'] === 'string' && LANGUAGE.test(attrs['language'])
          ? attrs['language']
          : null

      return [
        {
          type: 'codeBlock',
          ...(language === null ? {} : { attrs: { language } }),
          ...(text === '' ? {} : { content: [{ type: 'text', text }] }),
        },
      ]
    }
    case 'rule':
      return [{ type: 'horizontalRule' }]
    case 'table':
      return tableRows(node)
    case 'mediaSingle':
    case 'mediaGroup':
    case 'media':
      return mediaLines(node)
    case 'blockCard':
    case 'embedCard':
      return [withContent({ type: 'paragraph' }, cardInline(node, context)) as ParagraphNode]
    default:
      return fallback(node, context, tally)
  }
}

export const blocksOf = (raw: unknown[], context: AdfContext, tally: Tally): BlockNode[] =>
  raw.flatMap((value) => {
    const node = asNode(value)

    return node === null ? [] : blockOf(node, context, tally)
  })
