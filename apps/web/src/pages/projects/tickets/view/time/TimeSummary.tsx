// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { formatDuration } from '@jalon/shared'

// -- Imports internes --
import { ProgressMeter } from '@/components/ui/molecules/meters/ProgressMeter'
import classes from '@/pages/projects/tickets/view/time/Time.module.css'
import type { TimeProgress, TimeSummaryProps } from '@/pages/projects/tickets/view/time/time.types'
import { timeProgress } from '@/pages/projects/tickets/view/time/time.utils'

/** Temps saisi contre l'estimation : les valeurs, une barre décorative, et le reste ou le dépassement en toutes lettres. */
export const TimeSummary = ({ figures }: TimeSummaryProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const progress: TimeProgress = timeProgress(t, figures)
  const logged: string = formatDuration(figures.loggedMinutes)

  return (
    <span className={classes['summary']}>
      <span className={classes['figures']}>
        {figures.estimateMinutes === null
          ? logged
          : t('time.spentOf', { logged, estimate: formatDuration(figures.estimateMinutes) })}
      </span>
      {figures.estimateMinutes !== null && (
        <>
          <ProgressMeter
            value={figures.loggedMinutes}
            max={figures.estimateMinutes}
            tone={progress.tone}
          />
          <span
            className={classes['status']}
            data-over={progress.over ? '' : undefined}
          >
            {progress.text}
          </span>
        </>
      )}
    </span>
  )
}
