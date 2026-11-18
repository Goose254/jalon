// -- Imports internes --
import { useLinksQuery } from '@/hooks/gitlab/useLinks'
import { useProjectContext } from '@/pages/projects/project/useProjectContext'
import type { GitlabLink } from '@/types/gitlab/gitlab.types'

/**
 * Vrai quand un dépôt lié et actif crée la release GitLab à la publication d'une version. Les liens ne se lisent
 * qu'avec le droit de gérer les réglages : sans lui, rien n'est demandé et la boîte n'en dit rien.
 */
export const useGitlabReleaseOut = (enabled: boolean): boolean => {
  const { project } = useProjectContext()
  const readable: boolean = project.permissions.includes('project.settings.manage')
  const links = useLinksQuery(project.id, enabled && readable)

  return (
    links.data?.some((link: GitlabLink): boolean => link.enabled && link.syncReleasesOut) ?? false
  )
}
