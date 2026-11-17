// -- Imports internes --
import { parseAttachment } from '@/schemas/issues/related.schemas'
import { ApiClientError } from '@/services/api/client'
import type { Attachment, UploadProgress } from '@/types/issues/related.types'

/** Entête exigé par l'API sur toute écriture. */
const CSRF_HEADER: string = 'X-Jalon-CSRF'

const readPayload = (request: XMLHttpRequest): unknown => {
  try {
    return JSON.parse(request.responseText) as unknown
  } catch {
    return null
  }
}

/**
 * Envoie un fichier en multipart par XMLHttpRequest, seul moyen d'observer la progression de l'envoi.
 * Le signal annule la requête ; la promesse échoue alors avec une `AbortError`.
 */
export const uploadAttachment = (
  projectId: string,
  number: number,
  file: File,
  onProgress: (progress: UploadProgress) => void,
  signal: AbortSignal,
): Promise<Attachment> =>
  new Promise<Attachment>(
    (resolve: (value: Attachment) => void, reject: (reason: unknown) => void): void => {
      const request: XMLHttpRequest = new XMLHttpRequest()
      request.open(
        'POST',
        `/api/projects/${encodeURIComponent(projectId)}/issues/${number}/attachments`,
      )
      request.withCredentials = true
      request.setRequestHeader(CSRF_HEADER, '1')
      request.setRequestHeader('Accept', 'application/json')
      request.upload.onprogress = (event: ProgressEvent): void => {
        if (event.lengthComputable) {
          onProgress({ loaded: event.loaded, total: event.total })
        }
      }
      request.onload = (): void => {
        const payload: unknown = readPayload(request)
        if (request.status >= 200 && request.status < 300) {
          try {
            resolve(parseAttachment(payload))
          } catch (error: unknown) {
            reject(error)
          }

          return
        }
        reject(new ApiClientError(request.status, '', payload))
      }
      request.onerror = (): void => reject(new TypeError('network'))
      request.onabort = (): void => reject(new DOMException('Aborted', 'AbortError'))
      signal.addEventListener('abort', (): void => request.abort(), { once: true })

      const form: FormData = new FormData()
      form.append('file', file, file.name)
      request.send(form)
    },
  )
