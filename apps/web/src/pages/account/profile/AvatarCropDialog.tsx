// -- Imports bibliothèques --
import { useCallback, useRef, useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { ImageCropper } from '@/components/ui/molecules/fields/ImageCropper'
import type { CropRect } from '@/components/ui/molecules/fields/imageCrop.utils'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useUploadAvatarImage } from '@/hooks/account/useAvatarMutations'
import { avatarFailureKey } from '@/pages/account/profile/avatarErrors.utils'
import { renderCrop } from '@/pages/account/profile/avatarFile.utils'
import type { AvatarCropDialogProps } from '@/pages/account/profile/types'

/**
 * Cadrage de la photo : la personne choisit la partie carrée, le navigateur la dessine à 256 pixels sur un canvas et
 * envoie le résultat. Chargée à la demande : le cadrage ne pèse que pour qui dépose une photo.
 */
const AvatarCropDialog = ({ picked, onClose, onDone }: AvatarCropDialogProps): ReactElement => {
  const { t } = useTranslation('account')
  const rect = useRef<CropRect | null>(null)
  const upload = useUploadAvatarImage()
  const [renderFailed, setRenderFailed] = useState<boolean>(false)

  const remember = useCallback((next: CropRect): void => {
    rect.current = next
  }, [])

  const confirm = (): void => {
    if (rect.current === null) {
      return
    }
    setRenderFailed(false)
    renderCrop(picked.image, rect.current).then(
      (blob: Blob): void => upload.mutate(blob, { onSuccess: onDone }),
      (): void => setRenderFailed(true),
    )
  }

  const failure: string | null =
    upload.error !== null
      ? t(`profile.avatar.photo.errors.${avatarFailureKey(upload.error)}`)
      : renderFailed
        ? t('profile.avatar.photo.errors.unknown')
        : null

  return (
    <ConfirmDialog
      opened
      title={t('profile.avatar.photo.cropTitle')}
      confirmLabel={t('profile.avatar.photo.use')}
      loading={upload.isPending}
      onConfirm={confirm}
      onCancel={onClose}
    >
      {failure && <InlineAlert tone="danger">{failure}</InlineAlert>}
      <ImageCropper
        src={picked.url}
        width={picked.width}
        height={picked.height}
        label={t('profile.avatar.photo.cropLabel')}
        zoomLabel={t('profile.avatar.photo.zoom')}
        hint={t('profile.avatar.photo.cropHint')}
        onChange={remember}
      />
    </ConfirmDialog>
  )
}

export default AvatarCropDialog
