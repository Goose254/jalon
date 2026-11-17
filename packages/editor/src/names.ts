/** Types de nœuds admis sous la racine. */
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

/** Types de marques admis sur un texte. */
export const MARK_TYPES: ReadonlySet<string> = new Set(['bold', 'italic', 'strike', 'code', 'link'])
