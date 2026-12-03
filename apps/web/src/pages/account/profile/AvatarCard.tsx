// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { UserAvatar } from '@/components/ui/atoms/feedback/UserAvatar'
import { Card } from '@/components/ui/molecules/cards/Card'
import { CardBody } from '@/components/ui/molecules/cards/CardBody'
import { SegmentedFilter } from '@/components/ui/molecules/navigation/SegmentedFilter'
import type { SegmentedFilterOption } from '@/components/ui/molecules/types/navigation.types'
import { useSession } from '@/hooks/useSession'
import { AvatarInitialsPanel } from '@/pages/account/profile/AvatarInitialsPanel'
import { AvatarPhotoPanel } from '@/pages/account/profile/AvatarPhotoPanel'
import { AvatarPresetPanel } from '@/pages/account/profile/AvatarPresetPanel'
import classes from '@/pages/account/profile/Profile.module.css'
import type { AvatarNotice, AvatarSection, ProfileCardProps } from '@/pages/account/profile/types'

const SECTIONS: readonly AvatarSection[] = ['initials', 'preset', 'image']

/**
 * Avatar : trois façons de se représenter, des initiales sur une couleur, une image de l'application ou sa propre photo.
 * L'aperçu montre l'avatar tel que les autres le voient. Chaque choix est enregistré dès qu'on le fait.
 */
export const AvatarCard = ({ profile }: ProfileCardProps): ReactElement => {
  const { t } = useTranslation('account')
  const session = useSession()
  const [section, setSection] = useState<AvatarSection>(profile.avatar.kind)
  const [notice, setNotice] = useState<AvatarNotice | null>(null)

  return (
    <Card
      title={t('profile.avatar.title')}
      description={t('profile.avatar.description')}
    >
      <CardBody>
        <Box className={classes['avatarRow']}>
          <UserAvatar
            person={{
              id: session.data?.id,
              displayName: profile.displayName,
              avatar: profile.avatar,
            }}
            size="lg"
          />
          <SegmentedFilter
            label={t('profile.avatar.kindLabel')}
            value={section}
            options={SECTIONS.map((value: AvatarSection): SegmentedFilterOption => ({
              value,
              label: t(`profile.avatar.kinds.${value}`),
            }))}
            onChange={(value: string): void => {
              setNotice(null)
              setSection(value as AvatarSection)
            }}
          />
        </Box>
        {section === 'initials' && (
          <AvatarInitialsPanel
            profile={profile}
            onNotice={setNotice}
          />
        )}
        {section === 'preset' && (
          <AvatarPresetPanel
            profile={profile}
            onNotice={setNotice}
          />
        )}
        {section === 'image' && (
          <AvatarPhotoPanel
            profile={profile}
            onNotice={setNotice}
          />
        )}
        <Box
          role="status"
          className={classes['note']}
        >
          {notice?.tone === 'ok' && notice.text}
        </Box>
        {notice?.tone === 'danger' && <InlineAlert tone="danger">{notice.text}</InlineAlert>}
      </CardBody>
    </Card>
  )
}
