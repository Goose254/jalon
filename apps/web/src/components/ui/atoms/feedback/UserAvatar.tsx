// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Avatar } from '@mantine/core'

// -- Imports internes --
import classes from '@/components/ui/atoms/feedback/Feedback.module.css'
import type { UserAvatarProps } from '@/components/ui/atoms/types/feedback.types'
import { getInitials } from '@/components/ui/atoms/utils/initials.utils'

/** Avatar rond aux initiales de la personne ; décoratif, le nom l'accompagne toujours. */
export const UserAvatar = ({ name, size = 'md' }: UserAvatarProps): ReactElement => {
  return (
    <Avatar
      data-avatar-size={size}
      className={classes['avatar']}
      classNames={{ placeholder: classes['avatarPlaceholder'] }}
      aria-hidden="true"
    >
      {getInitials(name)}
    </Avatar>
  )
}
