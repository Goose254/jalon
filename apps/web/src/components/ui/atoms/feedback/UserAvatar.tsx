// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Avatar } from '@mantine/core'

// -- Imports internes --
import classes from '@/components/ui/atoms/feedback/Feedback.module.css'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import type { UserAvatarProps } from '@/components/ui/atoms/types/feedback.types'
import { getInitials } from '@/components/ui/atoms/utils/initials.utils'

/** Avatar rond aux initiales de la personne, ou à l'icône neutre d'une application ; décoratif, le nom l'accompagne toujours. */
export const UserAvatar = ({
  name,
  size = 'md',
  application = false,
  color = null,
}: UserAvatarProps): ReactElement => {
  return (
    <Avatar
      data-avatar-size={size}
      data-application={application ? '' : undefined}
      data-avatar-color={application || color === null ? undefined : color}
      className={classes['avatar']}
      classNames={{ placeholder: classes['avatarPlaceholder'] }}
      aria-hidden="true"
    >
      {application ? <Icon name="monitor" /> : getInitials(name)}
    </Avatar>
  )
}
