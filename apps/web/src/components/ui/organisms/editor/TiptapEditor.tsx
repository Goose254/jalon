// -- Imports bibliothèques --
import { useEffect, useMemo, useRef, type ReactElement } from 'react'
import { emptyDocument } from '@jalon/editor'
import { Box } from '@mantine/core'
import type { AnyExtension, Editor } from '@tiptap/core'
import { EditorContent, useEditor } from '@tiptap/react'

// -- Imports internes --
import editorClasses from '@/components/ui/organisms/editor/Editor.module.css'
import { EditorToolbar } from '@/components/ui/organisms/editor/EditorToolbar'
import proseClasses from '@/components/ui/organisms/editor/Prose.module.css'
import { SuggestionList } from '@/components/ui/organisms/editor/SuggestionList'
import { snapshotOf } from '@/components/ui/organisms/editor/editor.utils'
import { createExtensions } from '@/components/ui/organisms/editor/extensions/createExtensions'
import { useSuggestionMenu } from '@/components/ui/organisms/editor/useSuggestionMenu'
import type {
  EditorMember,
  IssueSuggestion,
  RichTextEditorProps,
} from '@/components/ui/organisms/types/editor.types'
import type {
  PageRefOption,
  ResolvedPageRef,
} from '@/components/ui/organisms/types/pageEditor.types'

/**
 * Éditeur Tiptap réglé sur le schéma partagé. Le contenu de départ est lu une fois ; chaque modification
 * repasse par le validateur du serveur avant d'être transmise.
 */
const TiptapEditor = ({
  value,
  onChange,
  members,
  searchIssues,
  pageRef,
  label,
  placeholder = '',
  autoFocus = false,
  onSubmit,
  invalid = false,
}: RichTextEditorProps): ReactElement | null => {
  const menu = useSuggestionMenu()
  // Les extensions ne se recréent pas : elles lisent les valeurs courantes par ces références.
  const latest = useRef({ members, searchIssues, pageRef, onSubmit, onChange })
  useEffect((): void => {
    latest.current = { members, searchIssues, pageRef, onSubmit, onChange }
  })

  const extensions: AnyExtension[] = useMemo(
    (): AnyExtension[] =>
      // Les extensions lisent les valeurs courantes à l'usage, jamais au rendu.
      // eslint-disable-next-line react-hooks/refs
      createExtensions({
        placeholder,
        getMembers: (): readonly EditorMember[] => latest.current.members,
        searchIssues: async (query: string): Promise<IssueSuggestion[]> =>
          (await latest.current.searchIssues?.(query)) ?? [],
        pageRef: {
          searchPages: async (query: string): Promise<PageRefOption[]> =>
            (await latest.current.pageRef?.searchPages?.(query)) ?? [],
          resolvePage: (id: string): Promise<ResolvedPageRef | null> =>
            latest.current.pageRef?.resolvePage(id) ?? Promise.resolve(null),
          openPage: (page: ResolvedPageRef): void => latest.current.pageRef?.openPage(page),
        },
        bridge: menu.bridge,
        onSubmit: (): void => latest.current.onSubmit?.(),
      }),
    // Le texte d'invite et le pont de suggestions sont fixés au montage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  const editor = useEditor({
    extensions,
    content: value ?? emptyDocument(),
    autofocus: autoFocus ? 'end' : false,
    editorProps: {
      attributes: {
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': label,
      },
    },
    onUpdate: ({ editor: updated }: { editor: Editor }): void =>
      latest.current.onChange(snapshotOf(updated.getJSON())),
  })

  if (editor === null) {
    return null
  }

  return (
    <Box
      className={editorClasses['root']}
      data-invalid={invalid ? '' : undefined}
    >
      <EditorToolbar editor={editor} />
      <EditorContent
        editor={editor}
        className={`${editorClasses['content']} ${proseClasses['prose']}`}
      />
      {menu.state !== null && (
        <SuggestionList
          menu={menu.state}
          onHover={menu.select}
        />
      )}
    </Box>
  )
}

export default TiptapEditor
