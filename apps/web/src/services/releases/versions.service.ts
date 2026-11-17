// -- Imports internes --
import {
  parseVersion,
  parseVersionIssuePage,
  parseVersions,
  parseVersionSummary,
} from '@/schemas/releases/releases.schemas'
import { apiClient } from '@/services/api/client'
import type {
  CreateVersionInput,
  ReleaseVersionInput,
  UpdateVersionInput,
  Version,
  VersionIssuePage,
  VersionSummary,
} from '@/types/releases/releases.types'

/** Nombre de tickets demandés par page de la liste des tickets d'une version. */
export const VERSION_ISSUE_PAGE_SIZE: number = 50

const versionsPath = (projectId: string): string =>
  `/projects/${encodeURIComponent(projectId)}/versions`

const versionPath = (projectId: string, versionId: string): string =>
  `${versionsPath(projectId)}/${encodeURIComponent(versionId)}`

export const fetchVersions = async (projectId: string): Promise<Version[]> =>
  parseVersions(await apiClient.get<unknown>(versionsPath(projectId)))

export const createVersion = async (
  projectId: string,
  input: CreateVersionInput,
): Promise<Version> => parseVersion(await apiClient.post<unknown>(versionsPath(projectId), input))

export const updateVersion = async (
  projectId: string,
  versionId: string,
  change: UpdateVersionInput,
): Promise<Version> =>
  parseVersion(await apiClient.patch<unknown>(versionPath(projectId, versionId), change))

/** Livre une version ; sans traitement, le serveur refuse (`unfinished_tickets`) quand des tickets ne sont pas terminés. */
export const releaseVersion = async (
  projectId: string,
  versionId: string,
  input: ReleaseVersionInput,
): Promise<Version> =>
  parseVersion(await apiClient.post<unknown>(`${versionPath(projectId, versionId)}/release`, input))

export const archiveVersion = async (projectId: string, versionId: string): Promise<Version> =>
  parseVersion(await apiClient.post<unknown>(`${versionPath(projectId, versionId)}/archive`))

export const deleteVersion = async (projectId: string, versionId: string): Promise<void> => {
  await apiClient.delete<void>(versionPath(projectId, versionId))
}

/** Une page des tickets d'une version, dans l'ordre du rang, après le curseur donné. */
export const fetchVersionIssues = async (
  projectId: string,
  versionId: string,
  cursor: string | null,
): Promise<VersionIssuePage> =>
  parseVersionIssuePage(
    await apiClient.get<unknown>(`${versionPath(projectId, versionId)}/issues`, {
      params: { cursor, limit: VERSION_ISSUE_PAGE_SIZE },
    }),
  )

export const fetchVersionSummary = async (
  projectId: string,
  versionId: string,
): Promise<VersionSummary> =>
  parseVersionSummary(await apiClient.get<unknown>(`${versionPath(projectId, versionId)}/summary`))
