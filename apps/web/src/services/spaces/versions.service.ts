// -- Imports internes --
import {
  parseCreatedVersion,
  parsePage,
  parseVersionDetail,
  parseVersionPage,
  parseVersionSummary,
} from '@/schemas/spaces/spaces.schemas'
import { apiClient } from '@/services/api/client'
import type {
  CreatedVersion,
  PageView,
  VersionDetail,
  VersionPage,
  VersionSummary,
} from '@/types/spaces/spaces.types'

const versionsPath = (pageId: string): string => `/pages/${encodeURIComponent(pageId)}/versions`

/** Nombre de versions demandées par page de l'historique. */
export const VERSION_PAGE_SIZE: number = 30

export const fetchVersions = async (pageId: string, cursor: string | null): Promise<VersionPage> =>
  parseVersionPage(
    await apiClient.get<unknown>(versionsPath(pageId), {
      params: { cursor, limit: VERSION_PAGE_SIZE },
    }),
  )

export const fetchVersion = async (pageId: string, versionId: string): Promise<VersionDetail> =>
  parseVersionDetail(
    await apiClient.get<unknown>(`${versionsPath(pageId)}/${encodeURIComponent(versionId)}`),
  )

export const createVersion = async (pageId: string, label: string): Promise<CreatedVersion> =>
  parseCreatedVersion(
    await apiClient.post<unknown>(versionsPath(pageId), label === '' ? {} : { label }),
  )

export const labelVersion = async (
  pageId: string,
  versionId: string,
  label: string | null,
): Promise<VersionSummary> =>
  parseVersionSummary(
    await apiClient.patch<unknown>(`${versionsPath(pageId)}/${encodeURIComponent(versionId)}`, {
      label,
    }),
  )

export const restoreVersion = async (pageId: string, versionId: string): Promise<PageView> =>
  parsePage(
    await apiClient.post<unknown>(
      `${versionsPath(pageId)}/${encodeURIComponent(versionId)}/restore`,
    ),
  )
