// -- Imports bibliothèques --
import { useEffect, useRef, useState } from 'react'
import { useQueryClient, type QueryClient } from '@tanstack/react-query'

// -- Imports internes --
import type { UploadEntry, UploadsState } from '@/pages/projects/tickets/view/view.types'
import { ISSUE_KEYS } from '@/services/issues/issueKeys'
import { uploadAttachment } from '@/services/issues/upload.service'
import type { UploadProgress } from '@/types/issues/related.types'

/**
 * Envois de pièces jointes : un par fichier, en parallèle, chacun avec sa progression et son annulation.
 * Un envoi réussi disparaît de la liste et rafraîchit le ticket ; un refus reste affiché jusqu'à ce qu'on
 * le ferme. Les envois en cours sont annulés quand l'écran se ferme.
 */
export const useUploads = (projectId: string, number: number): UploadsState => {
  const client: QueryClient = useQueryClient()
  const [uploads, setUploads] = useState<UploadEntry[]>([])
  const controllers = useRef<Map<string, AbortController>>(new Map())
  const counter = useRef<number>(0)

  useEffect((): (() => void) => {
    const running: Map<string, AbortController> = controllers.current

    return (): void => running.forEach((controller: AbortController): void => controller.abort())
  }, [])

  const patch = (id: string, change: Partial<UploadEntry>): void =>
    setUploads((current: UploadEntry[]): UploadEntry[] =>
      current.map((entry: UploadEntry): UploadEntry =>
        entry.id === id ? { ...entry, ...change } : entry,
      ),
    )

  const drop = (id: string): void => {
    controllers.current.delete(id)
    setUploads((current: UploadEntry[]): UploadEntry[] =>
      current.filter((entry: UploadEntry): boolean => entry.id !== id),
    )
  }

  const start = (files: readonly File[]): void => {
    for (const file of files) {
      counter.current += 1
      const id: string = `upload-${counter.current}`
      const controller: AbortController = new AbortController()
      controllers.current.set(id, controller)
      setUploads((current: UploadEntry[]): UploadEntry[] => [
        ...current,
        { id, fileName: file.name, progress: { loaded: 0, total: file.size }, error: null },
      ])
      uploadAttachment(
        projectId,
        number,
        file,
        (progress: UploadProgress): void => patch(id, { progress }),
        controller.signal,
      )
        .then((): void => {
          drop(id)
          void client.invalidateQueries({ queryKey: ISSUE_KEYS.project(projectId) })
        })
        .catch((error: unknown): void => {
          if (error instanceof DOMException && error.name === 'AbortError') {
            drop(id)

            return
          }
          controllers.current.delete(id)
          patch(id, { error: error instanceof Error ? error : new Error('upload') })
          // Le ticket a pu changer (limite atteinte, pièce déjà prise en compte) : on le relit.
          void client.invalidateQueries({ queryKey: ISSUE_KEYS.project(projectId) })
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
