// -- Imports bibliothèques --
import {
  lazy,
  Suspense,
  type ComponentType,
  type LazyExoticComponent,
  type ReactElement,
} from 'react'

// -- Imports internes --
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { loadIntegrationsNamespace } from '@/i18n'

/** Écran chargé à la demande avec les textes des intégrations, que l'écran lit dès son premier rendu. */
const lazyScreen = (
  load: () => Promise<Record<string, ComponentType>>,
  name: string,
): LazyExoticComponent<ComponentType> =>
  lazy(async (): Promise<{ default: ComponentType }> => {
    const [module] = await Promise.all([load(), loadIntegrationsNamespace()])

    return { default: module[name] as ComponentType }
  })

// Les comptes de service, les destinations et les webhooks ne servent qu'à quelques administrateurs : des fichiers à part.
const ServiceAccountsPage = lazyScreen(
  (): Promise<Record<string, ComponentType>> =>
    import('@/pages/admin/serviceAccounts/AdminServiceAccountsPage'),
  'AdminServiceAccountsPage',
)

const ServiceAccountPage = lazyScreen(
  (): Promise<Record<string, ComponentType>> =>
    import('@/pages/admin/serviceAccounts/ServiceAccountDetailPage'),
  'ServiceAccountDetailPage',
)

const WebhooksTab = lazyScreen(
  (): Promise<Record<string, ComponentType>> =>
    import('@/pages/projects/settings/webhooks/ProjectWebhooksTab'),
  'ProjectWebhooksTab',
)

/** Liste des comptes de service, chargée à la demande. */
export const LazyAdminServiceAccountsPage = (): ReactElement => (
  <Suspense fallback={<LoadingState variant="page" />}>
    <ServiceAccountsPage />
  </Suspense>
)

/** Détail d'un compte de service, chargé à la demande. */
export const LazyServiceAccountDetailPage = (): ReactElement => (
  <Suspense fallback={<LoadingState variant="page" />}>
    <ServiceAccountPage />
  </Suspense>
)

/** Section des webhooks des paramètres d'un projet, chargée à la demande. */
export const LazyProjectWebhooksTab = (): ReactElement => (
  <Suspense fallback={<LoadingState variant="page" />}>
    <WebhooksTab />
  </Suspense>
)
