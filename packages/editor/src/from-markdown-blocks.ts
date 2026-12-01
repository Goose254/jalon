/*
 * Les blocs d'un document Markdown : titres, listes, tâches, citations, encadrés, code et tableaux. Un bloc que le
 * document ne porte pas (un tableau dans un ticket, du HTML) est gardé comme texte brut.
 */

// -- Imports bibliothèques --
import { Lexer } from 'marked'
import type { Token, Tokens } from 'marked'

// -- Imports internes --
import { inlineNodes } from './from-markdown-inline.js'
import type { InlineContext } from './from-markdown-inline.js'
import { TABLE_MAX_COLUMNS, TABLE_MAX_ROWS } from './limits.js'
import type { CalloutKind, PageBlockNode, PageInlineNode, PageParagraphNode } from './page-types.js'

export type BlockContext = {
  /** Vrai pour une page : tableaux et encadrés sont admis. */
  page: boolean
  inline: InlineContext
}

const LANGUAGE = /^[A-Za-z0-9#+_.-]{1,30}$/

/** Les étiquettes que l'export écrit en gras en tête d'un encadré. */
const EXPORTED_LABELS: Record<string, CalloutKind> = {
  Info: 'info',
  Note: 'note',
  Succès: 'success',
  Attention: 'warning',
  Danger: 'danger',
}

/** Les alertes `> [!NOTE]` de GitHub. */
const ALERTS: Record<string, CalloutKind> = {
  NOTE: 'note',
  TIP: 'success',
  IMPORTANT: 'info',
  WARNING: 'warning',
  CAUTION: 'danger',
}

const ALERT_START = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*\n?/

const paragraph = (content: PageInlineNode[]): PageParagraphNode =>
  content.length > 0 ? { type: 'paragraph', content } : { type: 'paragraph' }

/** Du texte brut sur une ou plusieurs lignes : les lignes se séparent par des sauts. */
const rawParagraph = (text: string): PageParagraphNode =>
  paragraph(
    text
      .trim()
      .split('\n')
      .flatMap((line, index): PageInlineNode[] => [
        ...(index > 0 ? [{ type: 'hardBreak' } as const] : []),
        ...(line === '' ? [] : [{ type: 'text', text: line } as const]),
      ]),
  )

const codeBlock = (text: string, language: string | null): PageBlockNode => ({
  type: 'codeBlock',
  ...(language !== null && LANGUAGE.test(language) ? { attrs: { language } } : {}),
  ...(text === '' ? {} : { content: [{ type: 'text' as const, text }] }),
})

const nonEmpty = (nodes: PageBlockNode[]): PageBlockNode[] =>
  nodes.length > 0 ? nodes : [{ type: 'paragraph' }]

/** Le contenu d'un item : un paragraphe d'abord, comme le document l'exige. */
const itemContent = (
  tokens: readonly Token[],
  context: BlockContext,
  prefix: string,
): [PageParagraphNode, ...PageBlockNode[]] => {
  const [first, ...rest] = blocks(tokens, context)
  const head = first?.type === 'paragraph' ? first : undefined
  const lead: PageParagraphNode = head ?? { type: 'paragraph' }
  const following = head === undefined && first !== undefined ? [first, ...rest] : rest

  return [
    prefix === '' ? lead : paragraph([{ type: 'text', text: prefix }, ...(lead.content ?? [])]),
    ...following,
  ]
}

const list = (token: Tokens.List, context: BlockContext): PageBlockNode => {
  const tasks = token.items.length > 0 && token.items.every((item) => item.task)
  const body = (item: Tokens.ListItem): readonly Token[] =>
    item.tokens.filter((child) => child.type !== 'checkbox')

  if (tasks) {
    return {
      type: 'taskList',
      content: token.items.map((item) => ({
        type: 'taskItem',
        attrs: { checked: item.checked === true },
        content: itemContent(body(item), context, ''),
      })),
    }
  }
  const items = token.items.map((item) => ({
    type: 'listItem' as const,
    // Une tâche isolée dans une liste ordinaire garde sa case en texte.
    content: itemContent(
      body(item),
      context,
      item.task ? (item.checked === true ? '[x] ' : '[ ] ') : '',
    ),
  }))
  if (token.ordered) {
    const start = typeof token.start === 'number' ? token.start : 1

    return {
      type: 'orderedList',
      ...(start > 1 && start <= 999_999 ? { attrs: { start } } : {}),
      content: items,
    }
  }

  return { type: 'bulletList', content: items }
}

const table = (token: Tokens.Table, context: BlockContext): PageBlockNode => {
  if (
    !context.page ||
    token.rows.length + 1 > TABLE_MAX_ROWS ||
    token.header.length > TABLE_MAX_COLUMNS
  ) {
    return codeBlock(token.raw.trimEnd(), null)
  }
  const width = token.header.length
  const row = (cells: readonly Tokens.TableCell[], type: 'tableHeader' | 'tableCell') => ({
    type: 'tableRow' as const,
    content: Array.from({ length: width }, (_unused, index) => ({
      type,
      content: [paragraph(inlineNodes(cells[index]?.tokens, context.inline))],
    })),
  })

  return {
    type: 'table',
    content: [
      row(token.header, 'tableHeader'),
      ...token.rows.map((cells) => row(cells, 'tableCell')),
    ],
  }
}

/** L'encadré qu'une citation désigne (alerte GitHub ou étiquette de l'export), ou `null` pour une citation ordinaire. */
const callout = (token: Tokens.Blockquote, context: BlockContext): PageBlockNode | null => {
  const [first, ...rest] = token.tokens
  if (!context.page || first?.type !== 'paragraph') {
    return null
  }
  const head = first as Tokens.Paragraph
  const alert = ALERT_START.exec(head.text)
  if (alert !== null) {
    const remainder = Lexer.lexInline(head.text.slice(alert[0].length))

    return {
      type: 'callout',
      attrs: { kind: ALERTS[alert[1] ?? ''] ?? 'note' },
      content: nonEmpty([
        ...(remainder.length > 0 ? [paragraph(inlineNodes(remainder, context.inline))] : []),
        ...blocks(rest, context),
      ]),
    }
  }
  const [label] = head.tokens
  if (head.tokens.length === 1 && label?.type === 'strong') {
    const kind = EXPORTED_LABELS[(label as Tokens.Strong).text]
    if (kind !== undefined) {
      return { type: 'callout', attrs: { kind }, content: nonEmpty(blocks(rest, context)) }
    }
  }

  return null
}

const block = (token: Token, context: BlockContext): PageBlockNode[] => {
  switch (token.type) {
    case 'heading': {
      const heading = token as Tokens.Heading

      return [
        {
          type: 'heading',
          attrs: { level: Math.min(heading.depth, 3) as 1 | 2 | 3 },
          ...inlineContent(heading.tokens, context),
        },
      ]
    }
    case 'paragraph':
    case 'text': {
      const text = token as Tokens.Paragraph

      return [paragraph(inlineNodes(text.tokens ?? [token], context.inline))]
    }
    case 'blockquote': {
      const quote = token as Tokens.Blockquote

      return [
        callout(quote, context) ?? {
          type: 'blockquote',
          content: nonEmpty(blocks(quote.tokens, context)),
        },
      ]
    }
    case 'list':
      return [list(token as Tokens.List, context)]
    case 'code': {
      const code = token as Tokens.Code

      return [codeBlock(code.text, code.lang?.split(/\s+/)[0] ?? null)]
    }
    case 'hr':
      return [{ type: 'horizontalRule' }]
    case 'table':
      return [table(token as Tokens.Table, context)]
    case 'html':
      return [rawParagraph((token as Tokens.HTML).text)]
    default:
      return []
  }
}

const inlineContent = (
  tokens: readonly Token[],
  context: BlockContext,
): { content?: PageInlineNode[] } => {
  const content = inlineNodes(tokens, context.inline)

  return content.length > 0 ? { content } : {}
}

/** Les blocs que décrivent les jetons de premier niveau de marked. */
export const blocks = (tokens: readonly Token[], context: BlockContext): PageBlockNode[] =>
  tokens.flatMap((token) => block(token, context))
