// -- Imports bibliothèques --
import { lazy, Suspense, type ComponentType, type ReactElement } from 'react'

// -- Imports internes --
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'

// L'écran de consentement d'un assistant ne s'ouvre que depuis un assistant : un fichier à part.
const ConsentPage = lazy((): Promise<{ default: ComponentType }> =>
  import('@/pages/assistants/ConsentPage').then(
    (module: { ConsentPage: ComponentType }): { default: ComponentType } => ({
      default: module.ConsentPage,
    }),
  ),
)

/** Écran de consentement d'un assistant, chargé à la demande. */
export const LazyConsentPage = (): ReactElement => (
  <Suspense fallback={<LoadingState variant="screen" />}>
    <ConsentPage />
  </Suspense>
)
