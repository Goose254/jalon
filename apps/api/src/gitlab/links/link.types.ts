// -- Imports internes --
import type { ConnectionRecord } from '../connections/connection.types.js'

/** La ligne d'un lien avec sa connexion : elle porte le secret chiffré et ne sort pas du module. */
export type LinkRecord = {
  id: string
  projectId: string
  /** Clé des tickets du projet de l'application. */
  projectKey: string
  connection: ConnectionRecord
  gitlabProjectId: number
  path: string
  name: string
  webUrl: string
  defaultBranch: string | null
  hookId: number | null
  hookSecretSealed: string
  enabled: boolean
  syncReleasesIn: boolean
  syncReleasesOut: boolean
  reconciledAt: Date | null
  createdAt: Date
}

export type NewLink = {
  id: string
  projectId: string
  connectionId: string
  gitlabProjectId: number
  path: string
  name: string
  webUrl: string
  defaultBranch: string | null
  hookId: number
  hookSecretSealed: string
  syncReleasesIn: boolean
  syncReleasesOut: boolean
}

export type LinkPatch = Partial<
  Pick<
    LinkRecord,
    | 'enabled'
    | 'syncReleasesIn'
    | 'syncReleasesOut'
    | 'path'
    | 'name'
    | 'webUrl'
    | 'defaultBranch'
    | 'reconciledAt'
  >
>

/** Un lien tel que les routes le servent. */
export type LinkView = {
  id: string
  projectId: string
  connection: { id: string; name: string; baseUrl: string }
  gitlabProject: { id: number; path: string; name: string; webUrl: string | null }
  defaultBranch: string | null
  enabled: boolean
  syncReleasesIn: boolean
  syncReleasesOut: boolean
  reconciledAt: Date | null
  createdAt: Date
}

export type LinkHealthState =
  | 'ok'
  | 'hook_missing'
  | 'hook_disabled'
  | 'hook_url_changed'
  | 'project_missing'
  | 'token_rejected'
  | 'unreachable'
