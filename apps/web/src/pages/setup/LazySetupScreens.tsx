// -- Imports bibliothèques --
import { lazy, Suspense, type ComponentType, type ReactElement } from 'react'

// -- Imports internes --
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { loadSettingsNamespace } from '@/i18n'

// L'installation ne sert qu'une fois : un fichier à part, chargé à la première ouverture, avec ses textes.
const SetupScreen = lazy((): Promise<{ default: ComponentType }> =>
  Promise.all([import('@/pages/setup/SetupPage'), loadSettingsNamespace()]).then(
    ([module]: [{ SetupPage: ComponentType }, void]): { default: ComponentType } => ({
      default: module.SetupPage,
    }),
  ),
)

/** Page d'installation, chargée à la demande. */
export const LazySetupPage = (): ReactElement => (
  <Suspense fallback={<LoadingState variant="screen" />}>
    <SetupScreen />
  </Suspense>
)
