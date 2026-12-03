// -- Imports bibliothèques --
import { lazy, Suspense, type ComponentType, type ReactElement } from 'react'

// -- Imports internes --
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'

// Les rapports portent les graphiques : un fichier à part, chargé à la première ouverture de l'onglet.
const ReportsTab = lazy((): Promise<{ default: ComponentType }> =>
  import('@/pages/projects/reports/ProjectReportsTab').then(
    (module: { ProjectReportsTab: ComponentType }): { default: ComponentType } => ({
      default: module.ProjectReportsTab,
    }),
  ),
)

/** Onglet des rapports, chargé à la demande. */
export const LazyReportsTab = (): ReactElement => (
  <Suspense fallback={<LoadingState variant="page" />}>
    <ReportsTab />
  </Suspense>
)
