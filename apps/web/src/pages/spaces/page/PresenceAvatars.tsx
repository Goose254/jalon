// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { UserAvatar } from '@/components/ui/atoms/feedback/UserAvatar'
import type { CollabUser } from '@/components/ui/organisms/types/pageEditor.types'
import classes from '@/pages/spaces/page/Page.module.css'
import type { PresenceAvatarsProps } from '@/pages/spaces/page/page.types'

/** Personnes connectées à la page : un avatar (initiales, image intégrée ou photo), cerné de la couleur de leur curseur, le nom au survol. */
export const PresenceAvatars = ({ users }: PresenceAvatarsProps): ReactElement | null => {
  const { t } = useTranslation('spaces')

  if (users.length === 0) {
    return null
  }

  return (
    <ul
      className={classes['presence']}
      aria-label={t('page.presence.label', { count: users.length })}
    >
      {users.map((user: CollabUser): ReactElement => (
        <li
          key={user.userId}
          className={classes['presenceItem']}
          title={user.name}
          aria-label={user.name}
          style={{ borderColor: user.color }}
        >
          <UserAvatar
            size="sm"
            person={{ id: user.userId, displayName: user.name, avatar: user.avatar }}
          />
        </li>
      ))}
    </ul>
  )
}
