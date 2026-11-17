// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import classes from '@/pages/projects/backlog/Backlog.module.css'
import type { ClosedSprintsProps } from '@/pages/projects/backlog/sprints/sprints.types'
import type { Sprint } from '@/types/planning/sprints.types'
import { formatShortDate } from '@/utils/date.utils'

/** Sprints clos, repliés par défaut ; chacun ouvre son rapport. */
export const ClosedSprints = ({ sprints, onReport }: ClosedSprintsProps): ReactElement | null => {
  const { t } = useTranslation('planning')

  if (sprints.length === 0) {
    return null
  }

  return (
    <details className={classes['closed']}>
      <summary className={classes['closedSummary']}>
        {t('sprints.closed.title', { count: sprints.length })}
      </summary>
      <ul className={classes['closedList']}>
        {sprints.map((sprint: Sprint): ReactElement => (
          <li
            key={sprint.id}
            className={classes['closedItem']}
          >
            <span>
              <strong>{sprint.name}</strong>{' '}
              <span className={classes['groupMeta']}>
                {sprint.completedAt !== null
                  ? t('sprints.closed.on', { date: formatShortDate(sprint.completedAt) })
                  : ''}
                {' - '}
                {t('sprints.closed.totals', {
                  count: sprint.totals.doneIssues,
                  done: sprint.totals.doneIssues,
                  total: sprint.totals.issues,
                })}
              </span>
            </span>
            <DefaultButton
              size="sm"
              aria-label={t('sprints.closed.reportNamed', { name: sprint.name })}
              onClick={(): void => onReport(sprint)}
            >
              {t('sprints.closed.report')}
            </DefaultButton>
          </li>
        ))}
      </ul>
    </details>
  )
}
