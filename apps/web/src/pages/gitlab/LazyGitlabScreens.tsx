// -- Imports bibliothèques --
import { lazy, Suspense, type ComponentType, type ReactElement } from 'react'

// -- Imports internes --
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { loadIntegrationsNamespace } from '@/i18n'

// Les écrans du lien GitLab ne servent qu'aux administrateurs : un fichier à part, chargé à la première ouverture.
// Elle porte aussi la liste des destinations des webhooks, dont les textes sont ceux des intégrations.
const IntegrationsPage = lazy((): Promise<{ default: ComponentType }> =>
  Promise.all([
    import('@/pages/admin/integrations/AdminIntegrationsPage'),
    loadIntegrationsNamespace(),
  ]).then(
    ([module]: [{ AdminIntegrationsPage: ComponentType }, void]): { default: ComponentType } => ({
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
  <Suspense fallback={<LoadingState variant="page" />}>
    <IntegrationsPage />
  </Suspense>
)

/** Section GitLab des paramètres d'un projet, chargée à la demande. */
export const LazyProjectGitlabTab = (): ReactElement => (
  <Suspense fallback={<LoadingState variant="page" />}>
    <GitlabTab />
  </Suspense>
)
