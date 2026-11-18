// -- Imports bibliothèques --
import { useEffect, useRef, useState } from 'react'
import { useQueryClient, type QueryClient } from '@tanstack/react-query'

// -- Imports internes --
import type {
  PageUploadEntry,
  PageUploadsState,
} from '@/pages/spaces/page/attachments/attachments.types'
import { uploadPageAttachment } from '@/services/spaces/pageAttachments.service'
import { PAGE_KEYS } from '@/services/spaces/spaceKeys'
import type { UploadProgress } from '@/types/issues/related.types'

/**
 * Envois de pièces jointes d'une page : un par fichier, en parallèle, chacun avec sa progression et son annulation.
 * Un envoi réussi disparaît de la liste et rafraîchit les pièces jointes ; un refus reste affiché jusqu'à ce qu'on
 * le ferme. Les envois en cours sont annulés quand l'écran se ferme.
 */
export const usePageUploads = (pageId: string): PageUploadsState => {
  const client: QueryClient = useQueryClient()
  const [uploads, setUploads] = useState<PageUploadEntry[]>([])
  const controllers = useRef<Map<string, AbortController>>(new Map())
  const counter = useRef<number>(0)

  useEffect((): (() => void) => {
    const running: Map<string, AbortController> = controllers.current

    return (): void => running.forEach((controller: AbortController): void => controller.abort())
  }, [])

  const patch = (id: string, change: Partial<PageUploadEntry>): void =>
    setUploads((current: PageUploadEntry[]): PageUploadEntry[] =>
      current.map((entry: PageUploadEntry): PageUploadEntry =>
        entry.id === id ? { ...entry, ...change } : entry,
      ),
    )

  const drop = (id: string): void => {
    controllers.current.delete(id)
    setUploads((current: PageUploadEntry[]): PageUploadEntry[] =>
      current.filter((entry: PageUploadEntry): boolean => entry.id !== id),
    )
  }

  const start = (files: readonly File[]): void => {
    for (const file of files) {
      counter.current += 1
      const id: string = `upload-${counter.current}`
      const controller: AbortController = new AbortController()
      controllers.current.set(id, controller)
      setUploads((current: PageUploadEntry[]): PageUploadEntry[] => [
        ...current,
        { id, fileName: file.name, progress: { loaded: 0, total: file.size }, error: null },
      ])
      uploadPageAttachment(
        pageId,
        file,
        (progress: UploadProgress): void => patch(id, { progress }),
        controller.signal,
      )
        .then((): void => {
          drop(id)
          void client.invalidateQueries({ queryKey: PAGE_KEYS.attachments(pageId) })
        })
        .catch((error: unknown): void => {
          if (error instanceof DOMException && error.name === 'AbortError') {
            drop(id)

            return
          }
          controllers.current.delete(id)
          patch(id, { error: error instanceof Error ? error : new Error('upload') })
        })
    }
  }

  return {
    uploads,
    start,
    cancel: (id: string): void => controllers.current.get(id)?.abort(),
    dismiss: drop,
  }
}
