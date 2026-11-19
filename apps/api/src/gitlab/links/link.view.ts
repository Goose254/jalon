// -- Imports internes --
import type { LinkRecord, LinkView } from './link.types.js'
import { onOrigin } from '../client/origin.js'

/** Le lien tel que les routes le servent : jamais le secret, une adresse seulement si elle est sur l'origine de la connexion. */
export const toLinkView = (link: LinkRecord): LinkView => {
  const origin = new URL(link.connection.baseUrl).origin

  return {
    id: link.id,
    projectId: link.projectId,
    connection: {
      id: link.connection.id,
      name: link.connection.name,
      baseUrl: link.connection.baseUrl,
    },
    gitlabProject: {
      id: link.gitlabProjectId,
      path: link.path,
      name: link.name,
      webUrl: onOrigin(link.webUrl, origin),
    },
    defaultBranch: link.defaultBranch,
    enabled: link.enabled,
    webhook: link.hookSecretSealed !== null,
    syncReleasesIn: link.syncReleasesIn,
    syncReleasesOut: link.syncReleasesOut,
    reconciledAt: link.reconciledAt,
    createdAt: link.createdAt,
  }
}
