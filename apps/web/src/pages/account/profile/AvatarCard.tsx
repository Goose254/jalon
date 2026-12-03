// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { AVATAR_COLORS } from '@jalon/shared'
import type { AvatarColor } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { UserAvatar } from '@/components/ui/atoms/feedback/UserAvatar'
import { getInitials } from '@/components/ui/atoms/utils/initials.utils'
import { Card } from '@/components/ui/molecules/cards/Card'
import { CardBody } from '@/components/ui/molecules/cards/CardBody'
import { AvatarColorPicker } from '@/components/ui/molecules/fields/AvatarColorPicker'
import type { AvatarColorOption } from '@/components/ui/molecules/types/picker.types'
import { useUpdateProfile } from '@/hooks/account/useProfileMutations'
import classes from '@/pages/account/profile/Profile.module.css'
import type { ProfileCardProps } from '@/pages/account/profile/types'

/**
 * Avatar : les initiales sur une couleur de la palette du thème, enregistrée dès qu'on la choisit. Aucune image n'est
 * déposée : l'avatar est le même partout où le nom apparaît.
 */
export const AvatarCard = ({ profile }: ProfileCardProps): ReactElement => {
  const { t } = useTranslation('account')
  const update = useUpdateProfile()
  const [saved, setSaved] = useState<boolean>(false)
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
  const initials: string = getInitials(profile.displayName)

  return (
    <Card
      title={t('profile.avatar.title')}
      description={t('profile.avatar.description')}
    >
      <CardBody>
        <Box className={classes['avatarRow']}>
          <UserAvatar
            name={profile.displayName}
            size="lg"
            color={shown}
          />
          <AvatarColorPicker
            legend={t('profile.avatar.legend')}
            initials={initials}
            options={options}
            value={shown ?? 'info'}
            disabled={update.isPending}
            onChange={(color: AvatarColor): void => {
              setSaved(false)
              update.mutate({ avatarColor: color }, { onSuccess: (): void => setSaved(true) })
            }}
          />
        </Box>
        <Box
          role="status"
          className={classes['note']}
        >
          {saved && t('profile.avatar.saved')}
        </Box>
        {update.isError && <InlineAlert tone="danger">{t('profile.avatar.failed')}</InlineAlert>}
      </CardBody>
    </Card>
  )
}
