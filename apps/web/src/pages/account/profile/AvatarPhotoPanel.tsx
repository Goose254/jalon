// -- Imports bibliothèques --
import { lazy, Suspense, useRef, useState } from 'react'
import type { ChangeEvent, ComponentType, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DangerButton } from '@/components/ui/atoms/buttons/DangerButton'
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { useClearAvatar } from '@/hooks/account/useAvatarMutations'
import classes from '@/pages/account/profile/Profile.module.css'
import { checkAvatarFile, loadPickedImage } from '@/pages/account/profile/avatarFile.utils'
import type { FileProblem } from '@/pages/account/profile/avatarFile.utils'
import type {
  AvatarCropDialogProps,
  AvatarPanelProps,
  PickedImage,
} from '@/pages/account/profile/types'

// Le cadrage n'est chargé que quand une photo est choisie.
const AvatarCropDialog = lazy(
  (): Promise<{ default: ComponentType<AvatarCropDialogProps> }> =>
    import('@/pages/account/profile/AvatarCropDialog'),
)

/**
 * Photo : choisir un fichier (PNG, JPEG ou WebP, 2 Mo au plus), le cadrer, l'envoyer ; ou retirer la photo pour
 * revenir aux initiales. Le fichier est lu et redessiné par le navigateur, qui n'envoie que l'image carrée de 256 pixels.
 */
export const AvatarPhotoPanel = ({ profile, onNotice }: AvatarPanelProps): ReactElement => {
  const { t } = useTranslation('account')
  const input = useRef<HTMLInputElement>(null)
  const [picked, setPicked] = useState<PickedImage | null>(null)
  const clear = useClearAvatar()

  const close = (): void => setPicked(null)

  const choose = (event: ChangeEvent<HTMLInputElement>): void => {
    const file: File | undefined = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (file === undefined) {
      return
    }
    onNotice(null)
    const problem: FileProblem | null = checkAvatarFile(file)
    if (problem !== null) {
      onNotice({ tone: 'danger', text: t(`profile.avatar.photo.errors.${problem}`) })

      return
    }
    loadPickedImage(file).then(setPicked, (): void =>
      onNotice({ tone: 'danger', text: t('profile.avatar.photo.errors.unreadable') }),
    )
  }

  return (
    <Box className={classes['avatarPanel']}>
      <p className={classes['note']}>{t('profile.avatar.photo.help')}</p>
      <Box className={classes['avatarActions']}>
        <SecondaryButton onClick={(): void => input.current?.click()}>
          {t('profile.avatar.photo.choose')}
        </SecondaryButton>
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          hidden
          aria-label={t('profile.avatar.photo.choose')}
          onChange={choose}
        />
        {profile.avatar.kind === 'image' && (
          <DangerButton
            loading={clear.isPending}
            onClick={(): void => {
              onNotice(null)
              clear.mutate(undefined, {
                onSuccess: (): void =>
                  onNotice({ tone: 'ok', text: t('profile.avatar.photo.removed') }),
                onError: (): void =>
                  onNotice({ tone: 'danger', text: t('profile.avatar.photo.errors.unknown') }),
              })
            }}
          >
            {t('profile.avatar.photo.remove')}
          </DangerButton>
        )}
      </Box>
      {picked !== null && (
        <Suspense fallback={null}>
          <AvatarCropDialog
            picked={picked}
            onClose={close}
            onDone={(): void => {
              close()
              onNotice({ tone: 'ok', text: t('profile.avatar.photo.saved') })
            }}
          />
        </Suspense>
      )}
    </Box>
  )
}
