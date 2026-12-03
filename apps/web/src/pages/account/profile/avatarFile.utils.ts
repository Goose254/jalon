// -- Imports bibliothèques --
import { AVATAR_IMAGE_TYPES, AVATAR_PICK_MAX_BYTES, AVATAR_TARGET_PX } from '@jalon/shared'

// -- Imports internes --
import type { CropRect } from '@/components/ui/molecules/fields/imageCrop.utils'
import type { PickedImage } from '@/pages/account/profile/types'

/** Motif de refus d'un fichier choisi, avant tout envoi. */
export type FileProblem = 'type' | 'size'

/** Contrôle d'un fichier choisi : un type d'image accepté (PNG, JPEG, WebP) et au plus 2 Mo. */
export const checkAvatarFile = (file: Pick<File, 'type' | 'size'>): FileProblem | null => {
  if (!(AVATAR_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    return 'type'
  }

  return file.size > AVATAR_PICK_MAX_BYTES ? 'size' : null
}

/**
 * Lit puis décode le fichier choisi ; refuse (rejet) un fichier que le navigateur ne sait pas lire. L'image passe par une
 * adresse `data:` et non `blob:` : la politique de sécurité du site n'autorise pour les images que `self` et `data:`.
 */
export const loadPickedImage = (file: File): Promise<PickedImage> =>
  new Promise<PickedImage>(
    (resolve: (picked: PickedImage) => void, reject: (reason: Error) => void): void => {
      const reader: FileReader = new FileReader()
      reader.onerror = (): void => reject(new Error('unreadable'))
      reader.onload = (): void => {
        const url: string = String(reader.result)
        const image: HTMLImageElement = new Image()
        image.onload = (): void => {
          resolve({ url, image, width: image.naturalWidth, height: image.naturalHeight })
        }
        image.onerror = (): void => reject(new Error('unreadable'))
        image.src = url
      }
      reader.readAsDataURL(file)
    },
  )

/**
 * Dessine la partie cadrée sur un canvas carré de 256 pixels et la ré-encode en PNG. C'est ce ré-encodage qui retire
 * les métadonnées de la photo d'origine (position, appareil, date) : le serveur contrôle le fichier reçu sans rien en retirer.
 */
export const renderCrop = (image: HTMLImageElement, rect: CropRect): Promise<Blob> =>
  new Promise<Blob>((resolve: (blob: Blob) => void, reject: (reason: Error) => void): void => {
    const canvas: HTMLCanvasElement = document.createElement('canvas')
    canvas.width = AVATAR_TARGET_PX
    canvas.height = AVATAR_TARGET_PX
    const context: CanvasRenderingContext2D | null = canvas.getContext('2d')
    if (context === null) {
      reject(new Error('canvas'))

      return
    }
    context.imageSmoothingQuality = 'high'
    context.drawImage(
      image,
      rect.x,
      rect.y,
      rect.size,
      rect.size,
      0,
      0,
      AVATAR_TARGET_PX,
      AVATAR_TARGET_PX,
    )
    canvas.toBlob((blob: Blob | null): void => {
      if (blob === null) {
        reject(new Error('canvas'))
      } else {
        resolve(blob)
      }
    }, 'image/png')
  })
