// -- Imports bibliothèques --
import { useState } from 'react'
import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import type { Editor } from '@tiptap/core'

// -- Imports internes --
import { RASTER_IMAGE_TYPES } from '@/components/ui/organisms/editor/page/pageToolbar.constants'
import type {
  ImageUploadFailure,
  ImageUploadState,
} from '@/components/ui/organisms/types/pageEditor.types'
import { uploadPageAttachment } from '@/services/spaces/pageAttachments.service'
import { PAGE_KEYS } from '@/services/spaces/spaceKeys'
import type { Attachment } from '@/types/issues/related.types'

/** Nom du fichier sans son extension : le texte alternatif de départ. */
const altOf = (fileName: string): string => fileName.replace(/\.[^.]+$/, '')

/**
 * Envoi d'images vers les pièces jointes de la page, puis insertion par identifiant de pièce jointe. Un fichier qui
 * n'est pas une image raster est refusé avant l'envoi ; un refus de l'API est gardé pour être expliqué.
 */
export const useImageUpload = (
  pageId: string,
  getEditor: () => Editor | null,
): ImageUploadState => {
  const client: QueryClient = useQueryClient()
  const [failure, setFailure] = useState<ImageUploadFailure | null>(null)
  const [pending, setPending] = useState<number>(0)

  const upload = async (files: readonly File[]): Promise<void> => {
    for (const file of files) {
      if (!RASTER_IMAGE_TYPES.includes(file.type)) {
        setFailure({ kind: 'type' })
        continue
      }
      setFailure(null)
      setPending((count: number): number => count + 1)
      try {
        const attachment: Attachment = await uploadPageAttachment(
          pageId,
          file,
          (): void => undefined,
        )
        getEditor()
          ?.chain()
          .focus()
          .insertContent({
            type: 'image',
            attrs: { attachmentId: attachment.id, alt: altOf(file.name) },
          })
          .run()
        void client.invalidateQueries({ queryKey: PAGE_KEYS.attachments(pageId) })
      } catch (error: unknown) {
        setFailure({ kind: 'api', error })
      } finally {
        setPending((count: number): number => count - 1)
      }
    }
  }

  return { failure, pending, upload, dismiss: (): void => setFailure(null) }
}
