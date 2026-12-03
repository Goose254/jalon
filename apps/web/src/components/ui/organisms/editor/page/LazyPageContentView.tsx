// -- Imports bibliothèques --
import { lazy, Suspense, type ComponentType, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import type { PageContentViewProps } from '@/components/ui/organisms/types/pageEditor.types'

const PageContentView = lazy(
  (): Promise<{ default: ComponentType<PageContentViewProps> }> =>
    import('@/components/ui/organisms/editor/page/PageContentView'),
)

/** Aperçu en lecture seule d'un contenu de page : charge le code de l'éditeur à la première ouverture. */
export const LazyPageContentView = (props: PageContentViewProps): ReactElement => {
  const { t } = useTranslation()

  return (
    <Suspense
      fallback={
        <LoadingState
          variant="section"
          label={t('ui.loading')}
        />
      }
    >
      <PageContentView {...props} />
    </Suspense>
  )
}
