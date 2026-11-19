// -- Imports bibliothèques --
import { lazy, Suspense, type ReactElement } from 'react'

// -- Imports internes --
import { AppShell } from '@/components/ui/organisms/layouts/AppShell'
import { loadSpacesNamespace } from '@/i18n'
import { useDocumentsRoute } from '@/router/documentsRoute'

// L'arbre des pages (glisser-déposer, clavier) est un fichier à part, chargé à la première ouverture des documents.
const LazyDocumentsSidebar = lazy(
  async (): Promise<{
    default: typeof import('@/pages/spaces/sidebar/DocumentsSidebar').DocumentsSidebar
  }> => {
    const [module] = await Promise.all([
      import('@/pages/spaces/sidebar/DocumentsSidebar'),
      loadSpacesNamespace(),
    ])

    return { default: module.DocumentsSidebar }
  },
)

/**
 * La coque de l'application : dans les documents, la navigation porte l'arbre des pages de l'espace, chargé à la
 * demande ; ailleurs elle reste celle de l'application.
 */
export const DocumentsShell = (): ReactElement => {
  const route = useDocumentsRoute()

  return (
    <AppShell
      sidebarSection={
        route === null ? undefined : (
          <Suspense fallback={null}>
            <LazyDocumentsSidebar route={route} />
          </Suspense>
        )
      }
    />
  )
}
