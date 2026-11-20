// -- Imports bibliothèques --
import type { CSSProperties, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import classes from '@/pages/projects/roadmap/Roadmap.module.css'
import type {
  MonthCell,
  TimelineHeaderProps,
  YearSpan,
} from '@/pages/projects/roadmap/roadmap.types'
import { monthCells, yearSpans } from '@/pages/projects/roadmap/roadmap.utils'
import { formatMonthShort } from '@/utils/calendarDate.utils'

/** En-tête de la ligne de temps : l'étiquette d'aujourd'hui sur sa propre bande, puis les années et les mois. */
export const TimelineHeader = ({ range, todayX }: TimelineHeaderProps): ReactElement => {
  const { t } = useTranslation('releases')

  return (
    <Box className={classes['row']}>
      <Box className={`${classes['label']} ${classes['headLabel']}`}>{t('roadmap.epicHeader')}</Box>
      <Box
        className={classes['head']}
        aria-hidden="true"
      >
        {todayX !== null && (
          <Box className={classes['todayHead']}>
            <span
              className={classes['todayTag']}
              style={{ '--jl-x': todayX } as CSSProperties}
            >
              {t('roadmap.today')}
            </span>
          </Box>
        )}
        <Box className={classes['years']}>
          {yearSpans(range).map((span: YearSpan): ReactElement => (
            <span
              key={span.year}
              className={classes['year']}
              style={{ gridColumn: `${span.index + 1} / span ${span.months}` } as CSSProperties}
            >
              {span.year}
            </span>
          ))}
        </Box>
        <Box className={classes['months']}>
          {monthCells(range).map((cell: MonthCell): ReactElement => (
            <span
              key={cell.date}
              className={classes['month']}
            >
              {formatMonthShort(cell.date)}
            </span>
          ))}
        </Box>
      </Box>
    </Box>
  )
}
