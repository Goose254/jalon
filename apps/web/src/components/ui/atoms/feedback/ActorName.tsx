// -- Imports bibliothèques --
import type { ReactElement } from 'react'

// -- Imports internes --
import { ApplicationBadge } from '@/components/ui/atoms/feedback/ApplicationBadge'
import classes from '@/components/ui/atoms/feedback/Feedback.module.css'
import { GuestBadge } from '@/components/ui/atoms/feedback/GuestBadge'
import { UserAvatar } from '@/components/ui/atoms/feedback/UserAvatar'
import type { ActorNameProps } from '@/components/ui/atoms/types/feedback.types'

/**
 * Nom d'un auteur, précédé de son avatar quand on le donne ; un compte de service porte la mention « Application », un
 * invité la mention « Invité ». Jamais un lien vers un profil.
 */
export const ActorName = ({ name, kind = 'person', id, avatar }: ActorNameProps): ReactElement => {
  return (
    <span className={classes['actor']}>
      {(id !== undefined || avatar !== undefined) && (
        <UserAvatar
          size="sm"
          person={{ id, displayName: name, kind, avatar }}
        />
      )}
      <span>{name}</span>
      {kind === 'service_account' && <ApplicationBadge />}
      {kind === 'guest' && <GuestBadge />}
    </span>
  )
}
