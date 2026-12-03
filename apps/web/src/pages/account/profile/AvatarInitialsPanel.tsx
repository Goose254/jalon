// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { AVATAR_COLORS } from '@jalon/shared'
import type { AvatarColor } from '@jalon/shared'

// -- Imports internes --
import { getInitials } from '@/components/ui/atoms/utils/initials.utils'
import { AvatarColorPicker } from '@/components/ui/molecules/fields/AvatarColorPicker'
import type { AvatarColorOption } from '@/components/ui/molecules/types/picker.types'
import { useClearAvatar } from '@/hooks/account/useAvatarMutations'
import { useUpdateProfile } from '@/hooks/account/useProfileMutations'
import type { AvatarPanelProps } from '@/pages/account/profile/types'

/**
 * Initiales : la couleur se choisit dans la palette du thème, enregistrée dès qu'on la choisit. Quand l'avatar est une
 * image, choisir une couleur revient d'abord aux initiales.
 */
export const AvatarInitialsPanel = ({ profile, onNotice }: AvatarPanelProps): ReactElement => {
  const { t } = useTranslation('account')
  const update = useUpdateProfile()
  const clear = useClearAvatar()
  const pending: boolean = update.isPending || clear.isPending
  // Pendant l'enregistrement, l'aperçu montre déjà la couleur demandée.
  const shown: AvatarColor | null =
    update.isPending && update.variables.avatarColor !== undefined
      ? update.variables.avatarColor
      : profile.avatarColor
  const options: AvatarColorOption[] = AVATAR_COLORS.map(
    (value: AvatarColor): AvatarColorOption => ({
      value,
      label: t(`profile.avatar.colors.${value}`),
    }),
  )

  const choose = async (color: AvatarColor): Promise<void> => {
    onNotice(null)
    try {
      if (profile.avatar.kind !== 'initials') {
        await clear.mutateAsync()
      }
      await update.mutateAsync({ avatarColor: color })
      onNotice({ tone: 'ok', text: t('profile.avatar.saved') })
    } catch {
      onNotice({ tone: 'danger', text: t('profile.avatar.failed') })
    }
  }

  return (
    <AvatarColorPicker
      legend={t('profile.avatar.legend')}
      initials={getInitials(profile.displayName)}
      options={options}
      value={shown ?? 'info'}
      disabled={pending}
      onChange={(color: AvatarColor): void => void choose(color)}
    />
  )
}
