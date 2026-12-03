// -- Imports bibliothèques --
import { ISSUE_BULK_MAX } from '@jalon/shared'

// -- Imports internes --
import {
  parseBulkResult,
  parseCloneResult,
  parseMovePlan,
  parseMoveResult,
} from '@/schemas/issues/actions.schemas'
import { parseIssue } from '@/schemas/issues/issues.schemas'
import { apiClient, ApiClientError } from '@/services/api/client'
import type {
  BulkInput,
  BulkResult,
  CloneInput,
  CloneResult,
  ArchiveDoneInput,
  ExportRequest,
  MoveChoice,
  MoveInput,
  MovePlan,
  MoveResult,
} from '@/types/issues/actions.types'
import type { Issue } from '@/types/issues/issues.types'
import { requestParams } from '@/utils/issueFilters.utils'

const issuePath = (projectId: string, number: number): string =>
  `/projects/${encodeURIComponent(projectId)}/issues/${number}`

/** Copie le ticket : la copie naît par la création ordinaire, avec ce que la personne a choisi de reprendre. */
export const cloneIssue = async (
  projectId: string,
  number: number,
  input: CloneInput,
): Promise<CloneResult> =>
  parseCloneResult(await apiClient.post<unknown>(`${issuePath(projectId, number)}/clone`, input))

/** Ce que le déplacement ferait, sans rien changer. */
export const previewMove = async (
  projectId: string,
  number: number,
  choice: MoveChoice,
): Promise<MovePlan> =>
  parseMovePlan(
    await apiClient.post<unknown>(`${issuePath(projectId, number)}/move/preview`, choice),
  )

export const moveIssue = async (
  projectId: string,
  number: number,
  input: MoveInput,
): Promise<MoveResult> =>
  parseMoveResult(await apiClient.post<unknown>(`${issuePath(projectId, number)}/move`, input))

/** Une action en lot sur au plus `ISSUE_BULK_MAX` tickets ; au-delà, l'appelant découpe. */
export const runBulk = async (projectId: string, input: BulkInput): Promise<BulkResult> =>
  parseBulkResult(
    await apiClient.post<unknown>(`/projects/${encodeURIComponent(projectId)}/issues/bulk`, input),
  )

/** Archive un ticket terminé, à partir de la version lue. */
export const archiveIssue = async (
  projectId: string,
  number: number,
  version: number,
): Promise<Issue> =>
  parseIssue(await apiClient.post<unknown>(`${issuePath(projectId, number)}/archive`, { version }))

/** Restaure un ticket archivé : il reprend son statut terminé. */
export const restoreIssue = async (
  projectId: string,
  number: number,
  version: number,
): Promise<Issue> =>
  parseIssue(await apiClient.post<unknown>(`${issuePath(projectId, number)}/restore`, { version }))

/** Archive les tickets terminés depuis plus longtemps que la fenêtre du projet, dans une colonne ou dans toutes. */
export const archiveDone = async (
  projectId: string,
  input: ArchiveDoneInput,
): Promise<{ archived: number }> => {
  const payload: unknown = await apiClient.post<unknown>(
    `/projects/${encodeURIComponent(projectId)}/issues/bulk/archive-done`,
    input,
  )
  const archived: unknown =
    typeof payload === 'object' && payload !== null && 'archived' in payload ? payload.archived : 0

  return { archived: typeof archived === 'number' ? archived : 0 }
}

/** Adresse du fichier d'export de la liste : les filtres et le tri de l'écran, dans le format choisi. */
export const exportUrl = ({ projectId, filters, format }: ExportRequest): string => {
  const query: URLSearchParams = new URLSearchParams()
  for (const [name, value] of Object.entries({ ...requestParams(filters), format })) {
    for (const item of Array.isArray(value) ? value : [String(value)]) {
      query.append(name, item)
    }
  }

  return `/api/projects/${encodeURIComponent(projectId)}/exports/issues?${query.toString()}`
}

/** Découpe une liste d'identifiants en lots que l'API accepte. */
export const bulkChunks = (ids: readonly string[]): string[][] => {
  const chunks: string[][] = []
  for (let start = 0; start < ids.length; start += ISSUE_BULK_MAX) {
    chunks.push(ids.slice(start, start + ISSUE_BULK_MAX))
  }

  return chunks
}

/** Réunit les réponses des lots d'une même action. */
export const mergeBulk = (parts: readonly BulkResult[]): BulkResult => ({
  results: parts.flatMap((part: BulkResult): BulkResult['results'] => part.results),
  summary: {
    done: parts.reduce((sum: number, part: BulkResult): number => sum + part.summary.done, 0),
    skipped: parts.reduce((sum: number, part: BulkResult): number => sum + part.summary.skipped, 0),
    failed: parts.reduce((sum: number, part: BulkResult): number => sum + part.summary.failed, 0),
  },
})

/** Exécute l'action lot après lot, dans l'ordre, et rend la somme : la personne voit tout ce qui a été ignoré. */
export const runBulkChunked = async (projectId: string, input: BulkInput): Promise<BulkResult> => {
  const parts: BulkResult[] = []
  for (const ids of bulkChunks(input.ids)) {
    parts.push(await runBulk(projectId, { ...input, ids }))
  }

  return mergeBulk(parts)
}

/** Nom du fichier de l'en-tête `Content-Disposition` d'un export ; un nom neutre à défaut. */
const fileNameOf = (header: string | null, format: string): string =>
  /filename="([^"]+)"/.exec(header ?? '')?.[1] ?? `tickets.${format}`

/**
 * Télécharge l'export : le fichier est lu ici plutôt que par une navigation, pour dire en clair un refus (au-delà du
 * plafond de lignes, par exemple) au lieu d'ouvrir une page d'erreur.
 */
export const downloadExport = async (request: ExportRequest): Promise<void> => {
  const response: Response = await fetch(exportUrl(request), { credentials: 'same-origin' })
  if (!response.ok) {
    const payload: unknown = await response.json().catch((): unknown => null)
    throw new ApiClientError(response.status, 'export', payload)
  }
  const blob: Blob = await response.blob()
  const link: HTMLAnchorElement = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = fileNameOf(response.headers.get('Content-Disposition'), request.format)
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(link.href)
}
