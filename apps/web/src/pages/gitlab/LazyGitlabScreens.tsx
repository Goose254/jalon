// -- Imports bibliothèques --
import { lazy, Suspense, type ComponentType, type ReactElement } from 'react'

// -- Imports internes --
import { PageLoader } from '@/components/ui/molecules/feedback/PageLoader'

// Les écrans du lien GitLab ne servent qu'aux administrateurs : un fichier à part, chargé à la première ouverture.
const IntegrationsPage = lazy((): Promise<{ default: ComponentType }> =>
  import('@/pages/admin/integrations/AdminIntegrationsPage').then(
    (module: { AdminIntegrationsPage: ComponentType }): { default: ComponentType } => ({
      default: module.AdminIntegrationsPage,
    }),
  ),
)

const GitlabTab = lazy((): Promise<{ default: ComponentType }> =>
  import('@/pages/projects/settings/gitlab/ProjectGitlabTab').then(
    (module: { ProjectGitlabTab: ComponentType }): { default: ComponentType } => ({
      default: module.ProjectGitlabTab,
    }),
  ),
)

/** Page des intégrations de l'instance, chargée à la demande. */
export const LazyAdminIntegrationsPage = (): ReactElement => (
  <Suspense fallback={<PageLoader />}>
    <IntegrationsPage />
  </Suspense>
)

/** Section GitLab des paramètres d'un projet, chargée à la demande. */
export const LazyProjectGitlabTab = (): ReactElement => (
  <Suspense fallback={<PageLoader />}>
    <GitlabTab />
  </Suspense>
)
