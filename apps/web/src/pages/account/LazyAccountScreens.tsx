// -- Imports bibliothèques --
import { lazy, Suspense, type ComponentType, type ReactElement } from 'react'

// -- Imports internes --
import { PageLoader } from '@/components/ui/molecules/feedback/PageLoader'

// La page de sécurité du compte (clés d'accès, codes, sessions) est rarement ouverte : un fichier à part.
const AccountSecurityPage = lazy((): Promise<{ default: ComponentType }> =>
  import('@/pages/account/AccountSecurityPage').then(
    (module: { AccountSecurityPage: ComponentType }): { default: ComponentType } => ({
      default: module.AccountSecurityPage,
    }),
  ),
)

/** Page de sécurité du compte, chargée à la demande. */
export const LazyAccountSecurityPage = (): ReactElement => (
  <Suspense fallback={<PageLoader />}>
    <AccountSecurityPage />
  </Suspense>
)
