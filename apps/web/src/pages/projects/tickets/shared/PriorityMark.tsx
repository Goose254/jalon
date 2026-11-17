// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import classes from '@/pages/projects/tickets/shared/Tickets.module.css'
import type { PriorityMarkProps } from '@/pages/projects/tickets/shared/shared.types'
import { PRIORITY_PATHS } from '@/pages/projects/tickets/shared/tickets.constants'

/** Priorité : un repère et son nom, jamais la couleur seule. */
export const PriorityMark = ({ priority }: PriorityMarkProps): ReactElement => {
  const { t } = useTranslation('tickets')

  return (
    <span
      className={classes['priority']}
      data-level={priority}
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        focusable="false"
      >
        <path d={PRIORITY_PATHS[priority]} />
      </svg>
      {t(`priority.${priority}`)}
    </span>
  )
}
