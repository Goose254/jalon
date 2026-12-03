// -- Imports bibliothèques --
import { useState } from 'react'
import type { ReactElement, ReactNode } from 'react'
import { Avatar } from '@mantine/core'

// -- Imports internes --
import { PresetAvatar } from '@/components/ui/atoms/avatars/PresetAvatar'
import classes from '@/components/ui/atoms/feedback/Feedback.module.css'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import type { ImageLoad } from '@/components/ui/atoms/types/avatar.types'
import type { UserAvatarProps } from '@/components/ui/atoms/types/feedback.types'
import { avatarImageUrl } from '@/components/ui/atoms/utils/avatar.utils'
import { getInitials } from '@/components/ui/atoms/utils/initials.utils'

/**
 * Avatar rond d'un compte : initiales sur la couleur choisie, image intégrée ou image déposée, ou l'icône neutre d'une
 * application. Il ne reçoit que la référence de compte de l'API et fabrique lui-même l'adresse d'une image. Les initiales
 * restent dessous tant que l'image n'est pas chargée, et reviennent si elle ne se charge pas : le disque garde sa taille.
 * Décoratif, le nom accompagne toujours l'avatar.
 */
export const UserAvatar = ({ person, size = 'md' }: UserAvatarProps): ReactElement => {
  const [load, setLoad] = useState<ImageLoad | null>(null)
  const application: boolean = person.kind === 'service_account'
  const avatar = application ? null : (person.avatar ?? null)
  const src: string | null =
    avatar?.kind === 'image' && person.id !== undefined && avatar.version !== undefined
      ? avatarImageUrl(person.id, avatar.version)
      : null
  const status: ImageLoad['status'] | null = load !== null && load.src === src ? load.status : null
  const color: string | undefined = avatar?.kind === 'initials' ? avatar.color : undefined
  const content: ReactNode =
    avatar?.kind === 'preset' && avatar.preset !== undefined ? (
      <PresetAvatar preset={avatar.preset} />
    ) : status === 'loaded' ? null : (
      getInitials(person.displayName)
    )

  return (
    <Avatar
      data-avatar-size={size}
      data-application={application ? '' : undefined}
      data-avatar-color={color}
      data-avatar-kind={avatar?.kind}
      className={classes['avatar']}
      classNames={{ placeholder: classes['avatarPlaceholder'] }}
      aria-hidden="true"
    >
      {application ? <Icon name="monitor" /> : content}
      {src !== null && status !== 'failed' && (
        <img
          className={classes['avatarImage']}
          src={src}
          alt=""
          loading="lazy"
          onLoad={(): void => setLoad({ src, status: 'loaded' })}
          onError={(): void => setLoad({ src, status: 'failed' })}
        />
      )}
    </Avatar>
  )
}
