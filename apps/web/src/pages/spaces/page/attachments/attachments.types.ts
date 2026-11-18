// -- Imports internes --
import type { UploadProgress } from '@/types/issues/related.types'

/** Envoi de pièce jointe en cours ou refusé */
export type PageUploadEntry = {
  id: string
  fileName: string
  progress: UploadProgress
  /** Refus de l'envoi ; nul tant qu'il est en cours */
  error: Error | null
}

/** Ce que renvoie le hook des envois */
export type PageUploadsState = {
  uploads: PageUploadEntry[]
  start: (files: readonly File[]) => void
  cancel: (id: string) => void
  dismiss: (id: string) => void
}
