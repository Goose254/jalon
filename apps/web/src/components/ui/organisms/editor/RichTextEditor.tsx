// -- Imports bibliothèques --
import { lazy, Suspense, type ComponentType, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import classes from '@/components/ui/organisms/editor/Editor.module.css'
import type { RichTextEditorProps } from '@/components/ui/organisms/types/editor.types'

// Tiptap et ProseMirror forment un fichier à part, chargé quand une description ou un commentaire s'édite.
const TiptapEditor = lazy(
  (): Promise<{ default: ComponentType<RichTextEditorProps> }> =>
    import('@/components/ui/organisms/editor/TiptapEditor'),
)

/** Éditeur de texte riche : charge son code à la première édition et affiche un cadre vide en attendant. */
export const RichTextEditor = (props: RichTextEditorProps): ReactElement => {
  const { t } = useTranslation()

  return (
    <Suspense
      fallback={
        <Box
          className={classes['root']}
          role="status"
          aria-label={t('ui.loading')}
        >
          <Box className={classes['content']} />
        </Box>
      }
    >
      <TiptapEditor {...props} />
    </Suspense>
  )
}
