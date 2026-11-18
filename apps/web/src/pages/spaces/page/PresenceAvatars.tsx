// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { getInitials } from '@/components/ui/atoms/utils/initials.utils'
import type { CollabUser } from '@/components/ui/organisms/types/pageEditor.types'
import classes from '@/pages/spaces/page/Page.module.css'
import type { PresenceAvatarsProps } from '@/pages/spaces/page/page.types'

/** Personnes connectées à la page : une pastille aux initiales, cernée de la couleur de leur curseur, le nom au survol. */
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
          style={{ borderColor: user.color, background: user.color }}
        >
          <span aria-hidden="true">{getInitials(user.name)}</span>
        </li>
      ))}
    </ul>
  )
}
