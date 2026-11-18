// -- Imports internes --
import { parseAttachment, parseAttachments } from '@/schemas/issues/related.schemas'
import { apiClient, ApiClientError } from '@/services/api/client'
import type { Attachment, UploadProgress } from '@/types/issues/related.types'

const attachmentsPath = (pageId: string): string =>
  `/pages/${encodeURIComponent(pageId)}/attachments`

export const fetchPageAttachments = async (pageId: string): Promise<Attachment[]> =>
  parseAttachments(await apiClient.get<unknown>(attachmentsPath(pageId)))

export const removePageAttachment = async (pageId: string, attachmentId: string): Promise<void> => {
  await apiClient.delete<void>(`${attachmentsPath(pageId)}/${encodeURIComponent(attachmentId)}`)
}

/** Adresse du téléchargement d'une pièce jointe. */
export const pageAttachmentUrl = (pageId: string, attachmentId: string): string =>
  `/api${attachmentsPath(pageId)}/${encodeURIComponent(attachmentId)}/content`

/** Adresse de l'affichage en ligne d'une image : la source d'un nœud image. */
export const pageImageUrl = (pageId: string, attachmentId: string): string =>
  `/api${attachmentsPath(pageId)}/${encodeURIComponent(attachmentId)}/image`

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
export const uploadPageAttachment = (
  pageId: string,
  file: File,
  onProgress: (progress: UploadProgress) => void,
  signal?: AbortSignal,
): Promise<Attachment> =>
  new Promise<Attachment>(
    (resolve: (value: Attachment) => void, reject: (reason: unknown) => void): void => {
      const request: XMLHttpRequest = new XMLHttpRequest()
      request.open('POST', `/api${attachmentsPath(pageId)}`)
      request.withCredentials = true
      request.setRequestHeader('X-Jalon-CSRF', '1')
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
      signal?.addEventListener('abort', (): void => request.abort(), { once: true })

      const form: FormData = new FormData()
      form.append('file', file, file.name)
      request.send(form)
    },
  )
