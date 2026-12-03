// -- Imports bibliothèques --
import { lazy, Suspense, type ComponentType, type ReactElement } from 'react'

// -- Imports internes --
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import type { LoadedScreen as Loaded } from '@/pages/account/types'

// L'espace « Mon compte » est rarement ouvert : un fichier à part pour la zone, un pour chaque page.
const AccountArea = lazy((): Promise<Loaded> =>
  import('@/pages/account/AccountArea').then((module: { AccountArea: ComponentType }): Loaded => ({
    default: module.AccountArea,
  })),
)
const ProfilePage = lazy((): Promise<Loaded> =>
  import('@/pages/account/profile/ProfilePage').then(
    (module: { ProfilePage: ComponentType }): Loaded => ({ default: module.ProfilePage }),
  ),
)
const AccountSecurityPage = lazy((): Promise<Loaded> =>
  import('@/pages/account/AccountSecurityPage').then(
    (module: { AccountSecurityPage: ComponentType }): Loaded => ({
      default: module.AccountSecurityPage,
    }),
  ),
)
const NotificationsPage = lazy((): Promise<Loaded> =>
  import('@/pages/account/notifications/NotificationsPage').then(
    (module: { NotificationsPage: ComponentType }): Loaded => ({
      default: module.NotificationsPage,
    }),
  ),
)
const PreferencesPage = lazy((): Promise<Loaded> =>
  import('@/pages/account/preferences/PreferencesPage').then(
    (module: { PreferencesPage: ComponentType }): Loaded => ({ default: module.PreferencesPage }),
  ),
)

/** Zone « Mon compte » : navigation des sections et page courante, chargées à la demande. */
export const LazyAccountArea = (): ReactElement => (
  <Suspense fallback={<LoadingState variant="page" />}>
    <AccountArea />
  </Suspense>
)

/** Page « Profil », chargée à la demande. */
export const LazyProfilePage = (): ReactElement => (
  <Suspense fallback={<LoadingState variant="page" />}>
    <ProfilePage />
  </Suspense>
)

/** Page de sécurité du compte, chargée à la demande. */
export const LazyAccountSecurityPage = (): ReactElement => (
  <Suspense fallback={<LoadingState variant="page" />}>
    <AccountSecurityPage />
  </Suspense>
)

/** Page des notifications du compte, chargée à la demande. */
export const LazyNotificationsPage = (): ReactElement => (
  <Suspense fallback={<LoadingState variant="page" />}>
    <NotificationsPage />
  </Suspense>
)

/** Page des préférences du compte, chargée à la demande. */
export const LazyPreferencesPage = (): ReactElement => (
  <Suspense fallback={<LoadingState variant="page" />}>
    <PreferencesPage />
  </Suspense>
)
