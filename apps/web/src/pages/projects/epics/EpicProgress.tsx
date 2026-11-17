// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import classes from '@/pages/projects/epics/Epics.module.css'
import type { EpicProgressProps } from '@/pages/projects/epics/epics.types'
import { ProgressBar } from '@/pages/projects/releases/shared/ProgressBar'
import { percentOf } from '@/pages/projects/releases/shared/releases.utils'
import { formatPoints } from '@/pages/projects/tickets/shared/points.utils'

/** Avancement d'un epic : la barre, les enfants terminés sur le total, la répartition par catégorie en mots, puis les points. */
export const EpicProgress = ({ epic }: EpicProgressProps): ReactElement => {
  const { t } = useTranslation('releases')
  const { progress } = epic

  if (progress.total === 0) {
    return <span className={classes['muted']}>{t('epics.progress.none')}</span>
  }
  const children: string = t('epics.progress.children', {
    count: progress.done,
    total: progress.total,
  })

  return (
    <span className={classes['progress']}>
      <ProgressBar
        done={progress.done}
        total={progress.total}
        label={`${t('progress.label', { percent: percentOf(progress.done, progress.total) })}, ${children}`}
      />
      <span className={classes['progressText']}>{children}</span>
      <span className={classes['progressSub']}>
        {t('epics.progress.breakdown', {
          done: progress.done,
          inProgress: progress.inProgress,
          todo: progress.todo,
        })}
      </span>
      <span className={classes['progressSub']}>
        {progress.points.total === 0
          ? t('epics.progress.noPoints')
          : t('epics.progress.points', {
              count: progress.points.done,
              done: formatPoints(progress.points.done),
              total: formatPoints(progress.points.total),
            })}
      </span>
    </span>
  )
}
