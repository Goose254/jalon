/** Types de nœuds admis sous la racine d'un ticket. */
export const NODE_TYPES: ReadonlySet<string> = new Set([
  'paragraph',
  'heading',
  'bulletList',
  'orderedList',
  'listItem',
  'taskList',
  'taskItem',
  'blockquote',
  'codeBlock',
  'horizontalRule',
  'text',
  'hardBreak',
  'mention',
  'issueRef',
])

/** Types de nœuds propres aux pages : un ticket les refuse. */
export const PAGE_ONLY_NODE_TYPES: readonly string[] = [
  'table',
  'tableRow',
  'tableHeader',
  'tableCell',
  'image',
  'callout',
  'pageRef',
]

/** Types de nœuds admis sous la racine d'une page. */
export const PAGE_NODE_TYPES: ReadonlySet<string> = new Set([
  ...NODE_TYPES,
  ...PAGE_ONLY_NODE_TYPES,
])

/** Types de marques admis sur un texte. */
export const MARK_TYPES: ReadonlySet<string> = new Set(['bold', 'italic', 'strike', 'code', 'link'])

/** Genres d'un encadré. */
export const CALLOUT_KINDS = ['info', 'note', 'success', 'warning', 'danger'] as const
