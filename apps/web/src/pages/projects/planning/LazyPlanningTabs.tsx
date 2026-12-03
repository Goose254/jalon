// -- Imports bibliothèques --
import { lazy, Suspense, type ComponentType, type ReactElement } from 'react'

// -- Imports internes --
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'

// Le tableau et le backlog portent le glisser-déposer : un fichier à part, chargé à la première ouverture.
const BoardTab = lazy((): Promise<{ default: ComponentType }> =>
  import('@/pages/projects/board/ProjectBoardTab').then(
    (module: { ProjectBoardTab: ComponentType }): { default: ComponentType } => ({
      default: module.ProjectBoardTab,
    }),
  ),
)

const BacklogTab = lazy((): Promise<{ default: ComponentType }> =>
  import('@/pages/projects/backlog/ProjectBacklogTab').then(
    (module: { ProjectBacklogTab: ComponentType }): { default: ComponentType } => ({
      default: module.ProjectBacklogTab,
    }),
  ),
)

/** Onglet du tableau, chargé à la demande. */
export const LazyBoardTab = (): ReactElement => (
  <Suspense fallback={<LoadingState variant="page" />}>
    <BoardTab />
  </Suspense>
)

/** Onglet du backlog, chargé à la demande. */
export const LazyBacklogTab = (): ReactElement => (
  <Suspense fallback={<LoadingState variant="page" />}>
    <BacklogTab />
  </Suspense>
)
