// -- Imports internes --
import { useVersionSummaryQuery } from '@/hooks/releases/useReleaseQueries'

/**
 * Vrai quand un dépôt lié et actif crée la release GitLab à la publication d'une version. Le résumé de livraison
 * le dit à quiconque gère les versions, sans rien révéler du lien : il partage la requête de `ReleaseSummary`.
 */
export const useGitlabReleaseOut = (
  projectId: string,
  versionId: string | null,
  enabled: boolean,
): boolean =>
  useVersionSummaryQuery(projectId, versionId ?? '', enabled && versionId !== null).data
    ?.gitlabReleaseSync ?? false
