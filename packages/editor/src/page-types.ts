/*
 * Forme d'un document de page : celle d'un ticket, avec en plus les tableaux, les images, les encadrés et les
 * références de page. Un document de ticket est aussi un document de page, pas l'inverse.
 */

// -- Imports internes --
import type { CALLOUT_KINDS } from './names.js'
import type {
  CodeBlockNode,
  HardBreakNode,
  HorizontalRuleNode,
  IssueRefNode,
  MentionNode,
  TextNode,
} from './types.js'

/** Référence à une page par son identifiant ; le titre est lu à l'affichage. */
export type PageRefNode = { type: 'pageRef'; attrs: { pageId: string } }

export type PageInlineNode = TextNode | HardBreakNode | MentionNode | IssueRefNode | PageRefNode

export type PageParagraphNode = { type: 'paragraph'; content?: PageInlineNode[] }

export type PageHeadingNode = {
  type: 'heading'
  attrs: { level: 1 | 2 | 3 }
  content?: PageInlineNode[]
}

export type PageListItemNode = {
  type: 'listItem'
  content: [PageParagraphNode, ...PageBlockNode[]]
}

export type PageTaskItemNode = {
  type: 'taskItem'
  attrs?: { checked?: boolean }
  content: [PageParagraphNode, ...PageBlockNode[]]
}

export type PageBulletListNode = { type: 'bulletList'; content: PageListItemNode[] }

export type PageOrderedListNode = {
  type: 'orderedList'
  attrs?: { start?: number; type?: '1' | 'a' | 'A' | 'i' | 'I' | null }
  content: PageListItemNode[]
}

export type PageTaskListNode = { type: 'taskList'; content: PageTaskItemNode[] }

export type PageBlockquoteNode = { type: 'blockquote'; content: PageBlockNode[] }

export type CalloutKind = (typeof CALLOUT_KINDS)[number]

export type CalloutNode = {
  type: 'callout'
  attrs?: { kind?: CalloutKind }
  content: PageBlockNode[]
}

/** Image d'une pièce jointe de la page, désignée par son identifiant : jamais une adresse. */
export type ImageNode = {
  type: 'image'
  attrs: { attachmentId: string; alt?: string | null; width?: number | null }
}

export type TableCellNode = {
  type: 'tableCell' | 'tableHeader'
  attrs?: { colspan?: number; rowspan?: number; colwidth?: number[] | null }
  content: PageBlockNode[]
}

export type TableRowNode = { type: 'tableRow'; content: TableCellNode[] }

export type TableNode = { type: 'table'; content: TableRowNode[] }

export type PageBlockNode =
  | PageParagraphNode
  | PageHeadingNode
  | PageBulletListNode
  | PageOrderedListNode
  | PageTaskListNode
  | PageBlockquoteNode
  | CodeBlockNode
  | HorizontalRuleNode
  | CalloutNode
  | ImageNode
  | TableNode

export type PageDocument = { type: 'doc'; content: PageBlockNode[] }

/** Tout nœud qui peut figurer dans un document de page. */
export type PageAnyNode =
  | PageDocument
  | PageBlockNode
  | PageListItemNode
  | PageTaskItemNode
  | TableRowNode
  | TableCellNode
  | PageInlineNode
