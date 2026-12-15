// -- Imports bibliothèques --
import { useEffect, useMemo, type ReactElement } from 'react'
import { useNavigate, type NavigateFunction } from 'react-router'
import { Box } from '@mantine/core'
import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import type { AnyExtension, JSONContent } from '@tiptap/core'
import { EditorContent, useEditor } from '@tiptap/react'

// -- Imports internes --
import proseClasses from '@/components/ui/organisms/editor/Prose.module.css'
import pageClasses from '@/components/ui/organisms/editor/page/PageEditor.module.css'
import pageProse from '@/components/ui/organisms/editor/page/PageProse.module.css'
import { createPageEditorExtensions } from '@/components/ui/organisms/editor/page/createPageEditorExtensions'
import { resolvePageRef } from '@/components/ui/organisms/editor/page/resolvePageRef'
import type {
  EditorMember,
  IssueSuggestion,
  SuggestionBridge,
} from '@/components/ui/organisms/types/editor.types'
import type {
  PageContentViewProps,
  PageRefOption,
  ResolvedPageRef,
} from '@/components/ui/organisms/types/pageEditor.types'
import { spacePagePath } from '@/router/constants'

/** Liste de suggestions sans effet : un aperçu ne propose rien. */
const NO_BRIDGE: SuggestionBridge = {
  open: (): void => undefined,
  update: (): void => undefined,
  close: (): void => undefined,
  keyDown: (): boolean => false,
}

/**
 * Contenu d'une page affiché sans saisie, avec le rendu de l'éditeur : l'aperçu d'une version. Un éditeur
 * Tiptap non modifiable, sans connexion, qui lit un document déjà validé par le serveur. Il sert aussi l'espace invité,
 * qui passe sa propre route d'image.
 */
const PageContentView = ({
  pageId,
  content,
  label,
  imageUrl,
}: PageContentViewProps): ReactElement => {
  const navigate: NavigateFunction = useNavigate()
  const client: QueryClient = useQueryClient()
  const extensions: AnyExtension[] = useMemo(
    (): AnyExtension[] =>
      createPageEditorExtensions(
        {
          pageId,
          placeholder: '',
          getMembers: (): readonly EditorMember[] => [],
          searchIssues: (): Promise<IssueSuggestion[]> => Promise.resolve([]),
          getPages: (): readonly PageRefOption[] => [],
          resolvePage: (id: string): Promise<ResolvedPageRef | null> =>
            imageUrl === undefined ? resolvePageRef(client, id) : Promise.resolve(null),
          openPage: (page: ResolvedPageRef): void =>
            void navigate(spacePagePath(page.spaceKey, page.id)),
          imageUrl,
        },
        NO_BRIDGE,
      ),
    // Un aperçu garde ses extensions : le contenu seul change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pageId],
  )

  const editor = useEditor({
    extensions,
    editable: false,
    content: content as JSONContent,
    editorProps: { attributes: { role: 'document', 'aria-label': label } },
  })

  useEffect((): void => {
    if (editor !== null && !editor.isDestroyed) {
      editor.commands.setContent(content as JSONContent)
    }
  }, [editor, content])

  return (
    <Box>
      <EditorContent
        editor={editor}
        className={`${pageClasses['content']} ${proseClasses['prose']} ${pageProse['page']} ${pageClasses['readonly']}`}
      />
    </Box>
  )
}

export default PageContentView
