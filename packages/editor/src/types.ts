/*
 * Forme d'un document riche. Les noms de nœuds et de marques sont ceux que produit la famille d'éditeurs Tiptap
 * (`bulletList`, `taskItem`, `hardBreak`...) : le JSON d'un éditeur se stocke tel quel, sans conversion.
 */

export type SimpleMark = { type: 'bold' | 'italic' | 'strike' | 'code' }

export type LinkMark = {
  type: 'link'
  attrs: { href: string; target?: '_blank' | '_self' | null; rel?: string | null; class?: null }
}

export type Mark = SimpleMark | LinkMark

export type TextNode = { type: 'text'; text: string; marks?: Mark[] }

export type HardBreakNode = { type: 'hardBreak' }

/** Mention d'un compte : l'identifiant décide, le libellé n'est que l'affichage au moment de la saisie. */
export type MentionNode = { type: 'mention'; attrs: { userId: string; label: string } }

/** Référence à un ticket par sa clé (`PROJ-123`). */
export type IssueRefNode = { type: 'issueRef'; attrs: { key: string } }

/** Référence à une page par son identifiant ; le titre est lu à l'affichage. */
export type PageRefNode = { type: 'pageRef'; attrs: { pageId: string } }

export type InlineNode = TextNode | HardBreakNode | MentionNode | IssueRefNode | PageRefNode

export type ParagraphNode = { type: 'paragraph'; content?: InlineNode[] }

export type HeadingNode = { type: 'heading'; attrs: { level: 1 | 2 | 3 }; content?: InlineNode[] }

export type CodeBlockNode = {
  type: 'codeBlock'
  attrs?: { language?: string | null }
  content?: { type: 'text'; text: string }[]
}

export type HorizontalRuleNode = { type: 'horizontalRule' }

/** Un item de liste commence par un paragraphe, puis porte des blocs (dont d'autres listes). */
export type ListItemNode = { type: 'listItem'; content: [ParagraphNode, ...BlockNode[]] }

export type TaskItemNode = {
  type: 'taskItem'
  attrs?: { checked?: boolean }
  content: [ParagraphNode, ...BlockNode[]]
}

export type BulletListNode = { type: 'bulletList'; content: ListItemNode[] }

export type OrderedListNode = {
  type: 'orderedList'
  attrs?: { start?: number; type?: '1' | 'a' | 'A' | 'i' | 'I' | null }
  content: ListItemNode[]
}

export type TaskListNode = { type: 'taskList'; content: TaskItemNode[] }

export type BlockquoteNode = { type: 'blockquote'; content: BlockNode[] }

export type BlockNode =
  | ParagraphNode
  | HeadingNode
  | BulletListNode
  | OrderedListNode
  | TaskListNode
  | BlockquoteNode
  | CodeBlockNode
  | HorizontalRuleNode

export type Document = { type: 'doc'; content: BlockNode[] }

/** Tout nœud qui peut figurer dans un document. */
export type AnyNode = Document | BlockNode | ListItemNode | TaskItemNode | InlineNode
