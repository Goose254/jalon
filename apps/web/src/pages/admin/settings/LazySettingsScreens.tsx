// -- Imports bibliothèques --
import { lazy, Suspense, type ComponentType, type ReactElement } from 'react'

// -- Imports internes --
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { loadSettingsNamespace } from '@/i18n'

// Les paramètres de l'instance ne servent qu'aux administrateurs : un fichier à part, chargé à la première ouverture.
const SettingsPage = lazy((): Promise<{ default: ComponentType }> =>
  Promise.all([import('@/pages/admin/settings/AdminSettingsPage'), loadSettingsNamespace()]).then(
    ([module]: [{ AdminSettingsPage: ComponentType }, void]): { default: ComponentType } => ({
      default: module.AdminSettingsPage,
    }),
  ),
)

/** Page des paramètres de l'instance, chargée à la demande. */
export const LazyAdminSettingsPage = (): ReactElement => (
  <Suspense fallback={<LoadingState variant="page" />}>
    <SettingsPage />
  </Suspense>
)
