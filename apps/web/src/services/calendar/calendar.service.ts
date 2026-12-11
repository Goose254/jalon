// -- Imports internes --
import { parseCalendar } from '@/schemas/calendar/calendar.schemas'
import { ApiClientError, apiClient } from '@/services/api/client'
import type { ApiClientParams } from '@/types/api/client.types'
import type { CalendarData, CalendarRequest } from '@/types/calendar/calendar.types'
import { requestParams } from '@/utils/issueFilters.utils'

const calendarPath = (projectId: string | null): string =>
  projectId === null ? '/me/calendar' : `/projects/${encodeURIComponent(projectId)}/calendar`

const paramsOf = ({ from, to, filters }: CalendarRequest): ApiClientParams => ({
  ...requestParams(filters),
  from,
  to,
})

/** Le calendrier d'une période : celui d'un projet, ou celui des tickets assignés à la personne. */
export const fetchCalendar = async (request: CalendarRequest): Promise<CalendarData> =>
  parseCalendar(
    await apiClient.get<unknown>(calendarPath(request.projectId), { params: paramsOf(request) }),
  )

/** Adresse du fichier iCalendar de la période, avec les filtres de l'écran. */
export const calendarExportUrl = (request: CalendarRequest): string => {
  const query: URLSearchParams = new URLSearchParams()
  for (const [name, value] of Object.entries(paramsOf(request))) {
    for (const item of Array.isArray(value) ? value : [String(value)]) {
      query.append(name, item)
    }
  }

  return `/api${calendarPath(request.projectId)}/export?${query.toString()}`
}

/** Nom du fichier de l'en-tête `Content-Disposition` ; un nom neutre à défaut. */
const fileNameOf = (header: string | null): string =>
  /filename="([^"]+)"/.exec(header ?? '')?.[1] ?? 'calendrier.ics'

/**
 * Télécharge le fichier iCalendar de la période par une requête ordinaire de la session : il est lu ici plutôt que par
 * une navigation, pour dire un refus (au-delà du plafond) au lieu d'ouvrir une page d'erreur.
 */
export const downloadCalendar = async (request: CalendarRequest): Promise<void> => {
  const response: Response = await fetch(calendarExportUrl(request), { credentials: 'same-origin' })
  if (!response.ok) {
    const payload: unknown = await response.json().catch((): unknown => null)
    throw new ApiClientError(response.status, 'export', payload)
  }
  const blob: Blob = await response.blob()
  const link: HTMLAnchorElement = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = fileNameOf(response.headers.get('Content-Disposition'))
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(link.href)
}
