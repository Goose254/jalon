// -- Imports bibliothèques --
import type { Editor } from '@tiptap/core'

/** Tracés des icônes de la barre d'outils, sur une grille de 24 px. */
export const TOOL_PATHS: Record<string, string> = {
  bold: 'M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7.5a3.5 3.5 0 0 1 0 7H7z',
  italic: 'M10 5h8M6 19h8M14.5 5l-5 14',
  strike:
    'M5 12h14M16.5 8c-.4-1.6-2-3-4.5-3-2.6 0-4.3 1.3-4.3 3.2 0 1.3.8 2.2 2.5 2.8M7.5 16c.5 1.7 2.1 3 4.7 3 2.6 0 4.3-1.3 4.3-3.2',
  code: 'M8 8l-4 4 4 4M16 8l4 4-4 4',
  bulletList: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  orderedList: 'M10 6h10M10 12h10M10 18h10M4 5l1.5-1v5M4 13h3l-3 3.5h3M4 18.5h3v3H4',
  taskList: 'M3.5 4.5h5v5h-5zM5 7l1 1 1.5-2M11 7h9M3.5 14.5h5v5h-5zM11 17h9',
  blockquote: 'M5 8h5v5H5zM5 13c0 2.5-.8 4-2 5M14 8h5v5h-5zM14 13c0 2.5-.8 4-2 5',
  codeBlock: 'M4 5h16v14H4zM9.5 10l-2 2 2 2M14.5 10l2 2-2 2',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  horizontalRule: 'M4 12h16M8 7h8M8 17h8',
}

/** Action de la barre d'outils : son état enfoncé et sa commande, tous deux sur l'éditeur. */
export type ToolAction = {
  id: string
  /** Clé du libellé dans les textes de l'éditeur */
  labelKey:
    | 'bold'
    | 'italic'
    | 'strike'
    | 'code'
    | 'heading1'
    | 'heading2'
    | 'heading3'
    | 'bulletList'
    | 'orderedList'
    | 'taskList'
    | 'blockquote'
    | 'codeBlock'
    | 'link'
    | 'horizontalRule'
  /** Tracé de l'icône, ou texte court quand il n'y en a pas */
  path?: string
  text?: string
  isActive: (editor: Editor) => boolean
  run: (editor: Editor) => void
}

const heading = (level: 1 | 2 | 3): Pick<ToolAction, 'isActive' | 'run'> => ({
  isActive: (editor: Editor): boolean => editor.isActive('heading', { level }),
  run: (editor: Editor): void => void editor.chain().focus().toggleHeading({ level }).run(),
})

/** Groupes d'actions, séparés par un filet dans la barre. Le lien est géré à part (il demande une adresse). */
export const TOOL_GROUPS: readonly (readonly ToolAction[])[] = [
  [
    {
      id: 'bold',
      labelKey: 'bold',
      path: TOOL_PATHS['bold'],
      isActive: (editor: Editor): boolean => editor.isActive('bold'),
      run: (editor: Editor): void => void editor.chain().focus().toggleBold().run(),
    },
    {
      id: 'italic',
      labelKey: 'italic',
      path: TOOL_PATHS['italic'],
      isActive: (editor: Editor): boolean => editor.isActive('italic'),
      run: (editor: Editor): void => void editor.chain().focus().toggleItalic().run(),
    },
    {
      id: 'strike',
      labelKey: 'strike',
      path: TOOL_PATHS['strike'],
      isActive: (editor: Editor): boolean => editor.isActive('strike'),
      run: (editor: Editor): void => void editor.chain().focus().toggleStrike().run(),
    },
    {
      id: 'code',
      labelKey: 'code',
      path: TOOL_PATHS['code'],
      isActive: (editor: Editor): boolean => editor.isActive('code'),
      run: (editor: Editor): void => void editor.chain().focus().toggleCode().run(),
    },
  ],
  [
    { id: 'h1', labelKey: 'heading1', text: 'H1', ...heading(1) },
    { id: 'h2', labelKey: 'heading2', text: 'H2', ...heading(2) },
    { id: 'h3', labelKey: 'heading3', text: 'H3', ...heading(3) },
  ],
  [
    {
      id: 'bulletList',
      labelKey: 'bulletList',
      path: TOOL_PATHS['bulletList'],
      isActive: (editor: Editor): boolean => editor.isActive('bulletList'),
      run: (editor: Editor): void => void editor.chain().focus().toggleBulletList().run(),
    },
    {
      id: 'orderedList',
      labelKey: 'orderedList',
      path: TOOL_PATHS['orderedList'],
      isActive: (editor: Editor): boolean => editor.isActive('orderedList'),
      run: (editor: Editor): void => void editor.chain().focus().toggleOrderedList().run(),
    },
    {
      id: 'taskList',
      labelKey: 'taskList',
      path: TOOL_PATHS['taskList'],
      isActive: (editor: Editor): boolean => editor.isActive('taskList'),
      run: (editor: Editor): void => void editor.chain().focus().toggleTaskList().run(),
    },
  ],
  [
    {
      id: 'blockquote',
      labelKey: 'blockquote',
      path: TOOL_PATHS['blockquote'],
      isActive: (editor: Editor): boolean => editor.isActive('blockquote'),
      run: (editor: Editor): void => void editor.chain().focus().toggleBlockquote().run(),
    },
    {
      id: 'codeBlock',
      labelKey: 'codeBlock',
      path: TOOL_PATHS['codeBlock'],
      isActive: (editor: Editor): boolean => editor.isActive('codeBlock'),
      run: (editor: Editor): void => void editor.chain().focus().toggleCodeBlock().run(),
    },
    {
      id: 'horizontalRule',
      labelKey: 'horizontalRule',
      path: TOOL_PATHS['horizontalRule'],
      isActive: (): boolean => false,
      run: (editor: Editor): void => void editor.chain().focus().setHorizontalRule().run(),
    },
  ],
]
