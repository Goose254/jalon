// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import classes from '@/pages/projects/tickets/shared/Tickets.module.css'
import type { PointsBadgeProps } from '@/pages/projects/tickets/shared/shared.types'

/** Points d'histoire d'un ticket dans une pastille ; rien quand le ticket n'est pas estimé. */
export const PointsBadge = ({ points }: PointsBadgeProps): ReactElement | null => {
  const { t } = useTranslation('tickets')

  if (points === null) {
    return null
  }

  return (
    <span
      className={classes['points']}
      aria-label={t('points.label', { count: points })}
      title={t('points.label', { count: points })}
    >
      {points}
    </span>
  )
}
