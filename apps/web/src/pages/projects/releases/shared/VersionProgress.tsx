// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { ProgressBar } from '@/pages/projects/releases/shared/ProgressBar'
import classes from '@/pages/projects/releases/shared/Releases.module.css'
import { percentOf } from '@/pages/projects/releases/shared/releases.utils'
import type { VersionProgressProps } from '@/pages/projects/releases/shared/shared.types'
import { formatPoints } from '@/pages/projects/tickets/shared/points.utils'

/** Avancement d'une version : la barre, les tickets terminés sur le total, puis les points. */
export const VersionProgress = ({ totals }: VersionProgressProps): ReactElement => {
  const { t } = useTranslation('releases')
  const percent: number = percentOf(totals.doneIssues, totals.issues)
  const issues: string =
    totals.issues === 0
      ? t('progress.noIssues')
      : t('progress.issues', { count: totals.doneIssues, total: totals.issues })

  return (
    <span className={classes['progress']}>
      <ProgressBar
        done={totals.doneIssues}
        total={totals.issues}
        label={`${t('progress.label', { percent })}, ${issues}`}
      />
      <span className={classes['progressText']}>{issues}</span>
      <span className={classes['progressSub']}>
        {totals.points === 0
          ? t('progress.noPoints')
          : t('progress.points', {
              count: totals.donePoints,
              done: formatPoints(totals.donePoints),
              total: formatPoints(totals.points),
            })}
      </span>
    </span>
  )
}
