// -- Imports internes --
import type {
  ImageUploadErrorKey,
  ImageUploadFailure,
} from '@/components/ui/organisms/types/pageEditor.types'
import { reasonOf, statusOf } from '@/services/api/error.utils'

/** Clé du texte d'un refus d'envoi d'image : type, taille, limite de pièces jointes, droits, espace archivé. */
export const imageUploadErrorKey = (failure: ImageUploadFailure): ImageUploadErrorKey => {
  if (failure.kind === 'type') {
    return 'unsupported'
  }
  const reason: string | undefined = reasonOf(failure.error)
  if (reason === 'page_attachment_limit') {
    return 'limit'
  }
  if (reason === 'space_archived') {
    return 'archived'
  }
  const status: number | undefined = statusOf(failure.error)
  if (status === 413) {
    return 'tooLarge'
  }

  return status === 403 ? 'forbidden' : 'generic'
}
