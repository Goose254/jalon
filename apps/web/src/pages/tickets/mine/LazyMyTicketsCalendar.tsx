// -- Imports bibliothèques --
import { lazy, Suspense, type ComponentType, type ReactElement } from 'react'

// -- Imports internes --
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'

// Le calendrier porte le glisser-déposer : un fichier à part, chargé au premier affichage.
const MyTicketsCalendar = lazy((): Promise<{ default: ComponentType }> =>
  import('@/pages/tickets/mine/MyTicketsCalendar').then(
    (module: { MyTicketsCalendar: ComponentType }): { default: ComponentType } => ({
      default: module.MyTicketsCalendar,
    }),
  ),
)

/** « Mes tickets » en calendrier, chargé à la demande. */
export const LazyMyTicketsCalendar = (): ReactElement => (
  <Suspense fallback={<LoadingState variant="page" />}>
    <MyTicketsCalendar />
  </Suspense>
)
