// -- Imports bibliothèques --
import { lazy, Suspense, type ComponentType, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import classes from '@/components/ui/organisms/editor/Editor.module.css'
import pageClasses from '@/components/ui/organisms/editor/page/PageEditor.module.css'
import type { PageEditorProps } from '@/components/ui/organisms/types/pageEditor.types'

// Tiptap, ProseMirror, Yjs et le fournisseur de co-édition forment des fichiers à part, chargés à la première page.
const PageEditor = lazy(
  (): Promise<{ default: ComponentType<PageEditorProps> }> =>
    import('@/components/ui/organisms/editor/page/PageEditor'),
)

/** Éditeur de page : charge son code à la première page ouverte et affiche un cadre vide en attendant. */
export const LazyPageEditor = (props: PageEditorProps): ReactElement => {
  const { t } = useTranslation()

  return (
    <Suspense
      fallback={
        <Box
          className={classes['root']}
          role="status"
          aria-label={t('ui.loading')}
        >
          <Box className={pageClasses['content']} />
        </Box>
      }
    >
      <PageEditor {...props} />
    </Suspense>
  )
}
