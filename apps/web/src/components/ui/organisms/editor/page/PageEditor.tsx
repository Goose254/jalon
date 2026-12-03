// -- Imports bibliothèques --
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type ReactElement,
} from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, type NavigateFunction } from 'react-router'
import { PAGE_FIELD } from '@jalon/editor/extensions'
import { collabColorOf } from '@jalon/shared'
import { Box } from '@mantine/core'
import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import type { AnyExtension, Editor } from '@tiptap/core'
import Collaboration from '@tiptap/extension-collaboration'
import CollaborationCaret from '@tiptap/extension-collaboration-caret'
import { EditorContent, useEditor } from '@tiptap/react'
import { yUndoPluginKey } from '@tiptap/y-tiptap'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import editorClasses from '@/components/ui/organisms/editor/Editor.module.css'
import { EditorToolbar } from '@/components/ui/organisms/editor/EditorToolbar'
import proseClasses from '@/components/ui/organisms/editor/Prose.module.css'
import { SuggestionList } from '@/components/ui/organisms/editor/SuggestionList'
import { ImageBar } from '@/components/ui/organisms/editor/page/ImageBar'
import pageClasses from '@/components/ui/organisms/editor/page/PageEditor.module.css'
import pageProse from '@/components/ui/organisms/editor/page/PageProse.module.css'
import { PageToolbarExtras } from '@/components/ui/organisms/editor/page/PageToolbarExtras'
import { createPageEditorExtensions } from '@/components/ui/organisms/editor/page/createPageEditorExtensions'
import { imageUploadErrorKey } from '@/components/ui/organisms/editor/page/imageUpload.utils'
import { RASTER_IMAGE_TYPES } from '@/components/ui/organisms/editor/page/pageToolbar.constants'
import { resolvePageRef } from '@/components/ui/organisms/editor/page/resolvePageRef'
import { useImageUpload } from '@/components/ui/organisms/editor/page/useImageUpload'
import { useSuggestionMenu } from '@/components/ui/organisms/editor/useSuggestionMenu'
import type { EditorMember, IssueSuggestion } from '@/components/ui/organisms/types/editor.types'
import type {
  ImageUploadState,
  PageEditorProps,
  PageRefOption,
  ResolvedPageRef,
} from '@/components/ui/organisms/types/pageEditor.types'
import { useKeyboardFocus } from '@/hooks/useKeyboardFocus'
import { spacePagePath } from '@/router/constants'

const imagesOf = (files: FileList | null | undefined): File[] =>
  Array.from(files ?? []).filter((file: File): boolean => RASTER_IMAGE_TYPES.includes(file.type))

/**
 * Éditeur collaboratif d'une page : Tiptap sur le document Yjs de la connexion, curseurs distants à la couleur
 * que le serveur impose, annulation de la collaboration seule. Les outils ne s'affichent qu'à qui peut écrire ; la
 * saisie elle-même suit `editable` (connexion établie, droit d'écriture).
 */
const PageEditor = ({
  pageId,
  session,
  identity,
  editable,
  canEdit,
  members,
  searchIssues,
  pages,
  restoreCount,
  label,
}: PageEditorProps): ReactElement | null => {
  const { t } = useTranslation('spaces')
  const navigate: NavigateFunction = useNavigate()
  const client: QueryClient = useQueryClient()
  const menu = useSuggestionMenu()
  const picker = useRef<HTMLInputElement>(null)
  const [frame, setFrame] = useState<HTMLDivElement | null>(null)
  const keyboardFocus: boolean = useKeyboardFocus(frame)
  // Les extensions ne se recréent pas : elles lisent les valeurs courantes par cette référence.
  const latest = useRef({ members, searchIssues, pages, editable })
  useEffect((): void => {
    latest.current = { members, searchIssues, pages, editable }
  })
  const uploader = useRef<ImageUploadState['upload'] | null>(null)

  const extensions: AnyExtension[] = useMemo(
    (): AnyExtension[] => [
      ...createPageEditorExtensions(
        // Les extensions lisent les valeurs courantes à l'usage, jamais au rendu.
        // eslint-disable-next-line react-hooks/refs
        {
          pageId,
          placeholder: t('editor.placeholder'),
          getMembers: (): readonly EditorMember[] => latest.current.members,
          searchIssues: async (query: string): Promise<IssueSuggestion[]> =>
            (await latest.current.searchIssues?.(query)) ?? [],
          getPages: (): readonly PageRefOption[] => latest.current.pages,
          resolvePage: (id: string): Promise<ResolvedPageRef | null> => resolvePageRef(client, id),
          openPage: (page: ResolvedPageRef): void =>
            void navigate(spacePagePath(page.spaceKey, page.id)),
        },
        menu.bridge,
      ),
      Collaboration.configure({ document: session.ydoc, field: PAGE_FIELD }),
      CollaborationCaret.configure({
        provider: session.provider,
        user: { name: identity.name, color: collabColorOf(identity.userId) },
      }),
    ],
    // La connexion fixe le document ; le reste se lit par les références.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [session],
  )

  const editor = useEditor(
    {
      extensions,
      editable,
      editorProps: {
        attributes: { role: 'textbox', 'aria-multiline': 'true', 'aria-label': label },
        handlePaste: (
          _view: unknown,
          event: ClipboardEvent | globalThis.ClipboardEvent,
        ): boolean => {
          const files: File[] = imagesOf(event.clipboardData?.files)
          if (files.length === 0 || !latest.current.editable) {
            return false
          }
          event.preventDefault()
          void uploader.current?.(files)

          return true
        },
        handleDrop: (_view: unknown, event: DragEvent): boolean => {
          const files: File[] = imagesOf(event.dataTransfer?.files)
          if (files.length === 0 || !latest.current.editable) {
            return false
          }
          event.preventDefault()
          void uploader.current?.(files)

          return true
        },
      },
    },
    [session],
  )

  const images: ImageUploadState = useImageUpload(pageId, (): Editor | null => editor)
  useEffect((): void => {
    uploader.current = images.upload
  })

  useEffect((): void => {
    editor?.setEditable(editable)
  }, [editor, editable])

  // Une restauration remplace le contenu : les entrées d'annulation d'avant ne mènent plus nulle part.
  useEffect((): void => {
    if (editor !== null && restoreCount > 0) {
      yUndoPluginKey.getState(editor.state)?.undoManager.clear()
    }
  }, [editor, restoreCount])

  if (editor === null) {
    return null
  }

  return (
    <Box className={pageClasses['fill']}>
      <Box
        ref={setFrame}
        className={`${editorClasses['root']} ${pageClasses['frame']}`}
        data-readonly={editable ? undefined : ''}
        data-keyboard-focus={keyboardFocus ? '' : undefined}
      >
        {canEdit && (
          <>
            <EditorToolbar
              editor={editor}
              extra={
                <PageToolbarExtras
                  editor={editor}
                  onPickImage={(): void => picker.current?.click()}
                />
              }
            />
            <ImageBar editor={editor} />
          </>
        )}
        <EditorContent
          editor={editor}
          className={`${pageClasses['content']} ${proseClasses['prose']} ${pageProse['page']} ${editable ? '' : pageClasses['readonly']}`}
        />
        {menu.state !== null && (
          <SuggestionList
            menu={menu.state}
            onHover={menu.select}
          />
        )}
        <input
          ref={picker}
          type="file"
          accept={RASTER_IMAGE_TYPES.join(',')}
          multiple
          hidden
          aria-label={t('editor.image.insert')}
          onChange={(event: ChangeEvent<HTMLInputElement>): void => {
            void images.upload(Array.from(event.currentTarget.files ?? []))
            event.currentTarget.value = ''
          }}
        />
      </Box>
      {images.failure !== null && (
        <InlineAlert tone="danger">
          {t(`editor.image.errors.${imageUploadErrorKey(images.failure)}`)}{' '}
          <DefaultButton
            size="sm"
            onClick={images.dismiss}
          >
            {t('editor.image.dismiss')}
          </DefaultButton>
        </InlineAlert>
      )}
    </Box>
  )
}

export default PageEditor
