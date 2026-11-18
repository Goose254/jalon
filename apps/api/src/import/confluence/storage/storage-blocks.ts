/*
 * Les blocs du format de stockage : paragraphes, titres, listes, listes de tâches, citations, code préformaté,
 * tableaux et macros. Le texte et les éléments en ligne d'un conteneur s'assemblent en paragraphes ; un bloc (image,
 * code, encadré...) clôt le paragraphe en cours. Un élément inconnu garde son contenu ; un élément `ac:` ou `ri:`
 * inconnu est compté.
 */

// -- Imports bibliothèques --
import type {
  Mark,
  PageBlockNode,
  PageListItemNode,
  PageParagraphNode,
  PageTaskItemNode,
} from '@jalon/editor'

// -- Imports internes --
import { inlineElement } from './storage-inline.js'
import { macro } from './storage-macros.js'
import { table } from './storage-table.js'
import { childNamed, childrenNamed, textOf } from './storage-tree.js'
import type { XElement, XNode } from './storage-tree.js'
import { collapse, count, textNode, tidy } from './storage-types.js'
import type { BaseContext, ConvertContext, Sink } from './storage-types.js'

/** Éléments dont seul le contenu compte : mise en page, sections, conteneurs de macros. */
const TRANSPARENT = new Set([
  'div',
  'section',
  'article',
  'body',
  'html',
  'thead',
  'tbody',
  'tfoot',
  'ac:layout',
  'ac:layout-section',
  'ac:layout-cell',
  'ac:rich-text-body',
  'ac:task-body',
  'ac:parameter',
])

const HEADING = /^h([1-6])$/

const emptyParagraph: PageParagraphNode = { type: 'paragraph' }

/** Les blocs d'un item de liste : il commence toujours par un paragraphe. */
const itemBlocks = (
  nodes: XNode[],
  ctx: ConvertContext,
): [PageParagraphNode, ...PageBlockNode[]] => {
  const blocks = ctx.blocks(nodes)
  const [first, ...rest] = blocks

  return first?.type === 'paragraph' ? [first, ...rest] : [emptyParagraph, ...blocks]
}

const listItems = (list: XElement, ctx: ConvertContext): PageListItemNode[] => {
  const items = childrenNamed(list, 'li').map((item): PageListItemNode => ({
    type: 'listItem',
    content: itemBlocks(item.children, ctx),
  }))

  return items
}

const taskItems = (list: XElement, ctx: ConvertContext): PageTaskItemNode[] =>
  childrenNamed(list, 'ac:task').map((task): PageTaskItemNode => {
    const status = childNamed(task, 'ac:task-status')
    const body = childNamed(task, 'ac:task-body')

    return {
      type: 'taskItem',
      attrs: { checked: status !== null && textOf(status).trim() === 'complete' },
      content: itemBlocks(body?.children ?? [], ctx),
    }
  })

/** Une liste ; `null` quand elle n'a aucun item. */
const list = (el: XElement, ctx: ConvertContext): PageBlockNode | null => {
  if (el.name === 'ac:task-list') {
    const content = taskItems(el, ctx)

    return content.length === 0 ? null : { type: 'taskList', content }
  }
  const content = listItems(el, ctx)
  if (content.length === 0) {
    return null
  }
  const start = Number(el.attrs['start'])

  return el.name === 'ol'
    ? {
        type: 'orderedList',
        ...(Number.isInteger(start) && start > 1 && start <= 999_999 ? { attrs: { start } } : {}),
        content,
      }
    : { type: 'bulletList', content }
}

/** Un titre : le premier paragraphe de son contenu en devient le texte, le reste (une image) le suit. */
const heading = (level: number, el: XElement, ctx: ConvertContext, sink: Sink): void => {
  const [first, ...rest] = ctx.blocks(el.children)
  if (first?.type === 'paragraph' && first.content !== undefined) {
    sink.block({
      type: 'heading',
      attrs: { level: Math.min(level, 3) as 1 | 2 | 3 },
      content: first.content,
    })
  } else if (first !== undefined) {
    sink.block(first)
  }
  rest.forEach(sink.block)
}

/** Convertit un nœud dans `sink`, avec les marques en cours. */
const convert = (node: XNode, ctx: ConvertContext, sink: Sink, marks: readonly Mark[]): void => {
  if (node.kind === 'text') {
    textNode(collapse(node.text), marks).forEach(sink.inline)

    return
  }
  const walk = (children: XNode[], inner: readonly Mark[]): void =>
    children.forEach((child) => convert(child, ctx, sink, inner))
  if (inlineElement(node, ctx, sink, marks, walk)) {
    return
  }
  const level = HEADING.exec(node.name)?.[1]
  if (level !== undefined) {
    heading(Number(level), node, ctx, sink)
  } else if (node.name === 'p') {
    ctx.blocks(node.children).forEach(sink.block)
  } else if (node.name === 'ul' || node.name === 'ol' || node.name === 'ac:task-list') {
    const block = list(node, ctx)
    if (block !== null) {
      sink.block(block)
    }
  } else if (node.name === 'blockquote') {
    const content = ctx.blocks(node.children)
    sink.block({ type: 'blockquote', content: content.length > 0 ? content : [emptyParagraph] })
  } else if (node.name === 'pre') {
    const text = textOf(node).replace(/^\n+|\n+$/g, '')
    sink.block({
      type: 'codeBlock',
      ...(text === '' ? {} : { content: [{ type: 'text' as const, text }] }),
    })
  } else if (node.name === 'hr') {
    sink.block({ type: 'horizontalRule' })
  } else if (node.name === 'table') {
    table(node, ctx).forEach(sink.block)
  } else if (node.name === 'ac:structured-macro') {
    macro(node, ctx, sink)
  } else if (TRANSPARENT.has(node.name)) {
    ctx.blocks(node.children).forEach(sink.block)
  } else {
    if (node.name.startsWith('ac:') || node.name.startsWith('ri:')) {
      count(ctx.tally, node.name)
    }
    walk(node.children, marks)
  }
}

/** Les blocs d'une liste de nœuds : le texte et les éléments en ligne s'assemblent en paragraphes. */
const blocksOf = (nodes: XNode[], ctx: ConvertContext): PageBlockNode[] => {
  const out: PageBlockNode[] = []
  let run: Parameters<Sink['inline']>[0][] = []
  const flush = (): void => {
    const content = tidy(run)
    run = []
    if (content.length > 0) {
      out.push({ type: 'paragraph', content: content as NonNullable<PageParagraphNode['content']> })
    }
  }
  const sink: Sink = {
    inline: (inline) => run.push(inline),
    block: (block) => {
      flush()
      out.push(block)
    },
  }
  nodes.forEach((node) => convert(node, ctx, sink, []))
  flush()

  return out
}

/** Le contexte complet de conversion à partir des données de l'import. */
export const withBlocks = (base: BaseContext): ConvertContext => {
  const ctx: ConvertContext = { ...base, blocks: (nodes) => blocksOf(nodes, ctx) }

  return ctx
}
