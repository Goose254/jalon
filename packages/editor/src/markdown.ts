/*
 * Conversion d'un document de page en Markdown : titres, listes, tâches, code, citations, tableaux, encadrés (une
 * citation étiquetée), liens, images (un lien vers la pièce jointe) et références (du texte). La conversion est pure ;
 * les titres de pages et les adresses de pièces jointes viennent de l'appelant.
 */

// -- Imports internes --
import type {
  CalloutNode,
  PageAnyNode,
  PageBlockNode,
  PageDocument,
  PageInlineNode,
  TableNode,
} from './page-types.js'
import type { Mark } from './types.js'

export type MarkdownOptions = {
  /** Adresse d'une pièce jointe par son identifiant. */
  attachmentHref: (attachmentId: string) => string
  /** Titre d'une page citée, ou `null` quand l'appelant ne le donne pas. */
  pageTitle?: (pageId: string) => string | null
}

const CALLOUT_LABELS: Record<string, string> = {
  info: 'Info',
  note: 'Note',
  success: 'Succès',
  warning: 'Attention',
  danger: 'Danger',
}

/** Échappe les caractères qui changeraient le sens du texte en Markdown ; `|` aussi, pour les cellules de tableau. */
const escapeText = (text: string): string => text.replace(/[\\`*_[\]<>|~]/g, (char) => `\\${char}`)

/** Échappe un début de ligne qui deviendrait un titre, une citation, une liste ou une règle. */
const escapeLineStart = (line: string): string => line.replace(/^(\s*)([#>+-]|\d+[.)])/, '$1\\$2')

const withMarks = (text: string, marks: readonly Mark[] | undefined): string => {
  let result = text
  for (const mark of marks ?? []) {
    switch (mark.type) {
      case 'bold':
        result = `**${result}**`
        break
      case 'italic':
        result = `*${result}*`
        break
      case 'strike':
        result = `~~${result}~~`
        break
      case 'code':
        result = `\`${result}\``
        break
      case 'link':
        result = `[${result}](${mark.attrs.href.replace(/\(/g, '%28').replace(/\)/g, '%29')})`
        break
    }
  }

  return result
}

const inline = (node: PageInlineNode, options: MarkdownOptions): string => {
  switch (node.type) {
    case 'text': {
      const code = node.marks?.some((mark) => mark.type === 'code') === true

      return withMarks(code ? node.text : escapeText(node.text), node.marks)
    }
    case 'hardBreak':
      return '  \n'
    case 'mention':
      return `@${escapeText(node.attrs.label)}`
    case 'issueRef':
      return node.attrs.key
    case 'pageRef': {
      const title = options.pageTitle?.(node.attrs.pageId) ?? null

      return title === null ? '[page]' : `[${escapeText(title)}]`
    }
  }
}

const inlines = (nodes: readonly PageInlineNode[] | undefined, options: MarkdownOptions): string =>
  (nodes ?? []).map((node) => inline(node, options)).join('')

/** Préfixe chaque ligne (les lignes vides comprises) : citations et contenus d'items. */
const prefixed = (text: string, first: string, rest: string): string =>
  text
    .split('\n')
    .map((line, index) => `${index === 0 ? first : rest}${line}`.trimEnd())
    .join('\n')

const blocks = (nodes: readonly PageBlockNode[], options: MarkdownOptions): string =>
  nodes
    .map((node) => block(node, options))
    .filter((text) => text !== '')
    .join('\n\n')

const listItem = (
  content: readonly PageBlockNode[],
  marker: string,
  options: MarkdownOptions,
): string => prefixed(blocks(content, options), marker, ' '.repeat(marker.length))

const cellText = (node: PageAnyNode, options: MarkdownOptions): string =>
  'content' in node && node.content !== undefined
    ? blocks(node.content as PageBlockNode[], options).replace(/\n+/g, '<br>')
    : ''

const table = (node: TableNode, options: MarkdownOptions): string => {
  const rows = node.content.map((row) => row.content.map((cell) => cellText(cell, options)))
  const width = Math.max(...rows.map((row) => row.length))
  const pad = (row: string[]): string =>
    `| ${[...row, ...Array<string>(width - row.length).fill('')].join(' | ')} |`
  const [head = [], ...body] = rows

  return [pad(head), pad(Array<string>(width).fill('---')), ...body.map(pad)].join('\n')
}

const callout = (node: CalloutNode, options: MarkdownOptions): string => {
  const label = CALLOUT_LABELS[node.attrs?.kind ?? 'info'] ?? 'Info'

  return prefixed(`**${label}**\n\n${blocks(node.content, options)}`, '> ', '> ')
}

const block = (node: PageBlockNode, options: MarkdownOptions): string => {
  switch (node.type) {
    case 'paragraph':
      return escapeLineStart(inlines(node.content, options))
    case 'heading':
      return `${'#'.repeat(node.attrs.level)} ${inlines(node.content, options)}`
    case 'bulletList':
      return node.content.map((item) => listItem(item.content, '- ', options)).join('\n')
    case 'orderedList': {
      const start = node.attrs?.start ?? 1

      return node.content
        .map((item, index) => listItem(item.content, `${start + index}. `, options))
        .join('\n')
    }
    case 'taskList':
      return node.content
        .map((item) =>
          listItem(item.content, item.attrs?.checked === true ? '- [x] ' : '- [ ] ', options),
        )
        .join('\n')
    case 'blockquote':
      return prefixed(blocks(node.content, options), '> ', '> ')
    case 'codeBlock': {
      const code = (node.content ?? []).map((part) => part.text).join('')
      const fence = '`'.repeat(Math.max(3, longestRun(code) + 1))

      return `${fence}${node.attrs?.language ?? ''}\n${code}\n${fence}`
    }
    case 'horizontalRule':
      return '---'
    case 'callout':
      return callout(node, options)
    case 'image':
      return `![${escapeText(node.attrs.alt ?? '')}](${options.attachmentHref(node.attrs.attachmentId)})`
    case 'table':
      return table(node, options)
  }
}

/** Plus longue suite de apostrophes inverses du texte : la clôture d'un bloc de code doit être plus longue. */
const longestRun = (text: string): number =>
  Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length))

/** Le document en Markdown, terminé par un saut de ligne. */
export const toMarkdown = (document: PageDocument, options: MarkdownOptions): string =>
  `${blocks(document.content, options)}\n`
