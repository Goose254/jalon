// -- Imports bibliothèques --
import { lazy, Suspense, type ComponentType, type ReactElement } from 'react'

// -- Imports internes --
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'

// L'accueil porte plusieurs blocs et le flux d'activité : un fichier à part, chargé à la première visite.
const Home = lazy((): Promise<{ default: ComponentType }> =>
  import('@/pages/home/HomePage').then(
    (module: { HomePage: ComponentType }): { default: ComponentType } => ({
      default: module.HomePage,
    }),
  ),
)

/** Page d'accueil, chargée à la demande. */
export const LazyHomePage = (): ReactElement => (
  <Suspense fallback={<LoadingState variant="page" />}>
    <Home />
  </Suspense>
)
