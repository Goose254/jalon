// -- Imports bibliothèques --
import type { CSSProperties, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { EpicBadge } from '@/components/ui/atoms/feedback/EpicBadge'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { percentOf } from '@/pages/projects/releases/shared/releases.utils'
import classes from '@/pages/projects/roadmap/Roadmap.module.css'
import type { TimelineRowProps } from '@/pages/projects/roadmap/roadmap.types'
import { ticketPath } from '@/router/constants'
import { formatCalendarDate } from '@/utils/calendarDate.utils'

/**
 * Rangée d'un epic : sa pastille à gauche, sa barre ou son repère sur la ligne de temps, teintés par sa couleur. La
 * barre (ou le repère) est le lien qui ouvre l'epic ; un epic que la période n'atteint pas garde un lien dans son nom.
 */
export const TimelineRow = ({ projectId, placement }: TimelineRowProps): ReactElement => {
  const { t } = useTranslation('releases')
  const { epic } = placement
  const show = (date: string | null): string =>
    date === null ? '' : formatCalendarDate(date, 'medium')
  const href: string = ticketPath(projectId, epic.number)
  const done: number = percentOf(epic.progress.done, epic.progress.total)

  let mark: ReactElement | null = null
  if (placement.kind === 'bar') {
    mark = (
      <Link
        to={href}
        className={classes['bar']}
        data-inverted={placement.inverted ? '' : undefined}
        data-epic-color={epic.epicColor ?? undefined}
        style={{ '--jl-x': placement.x, '--jl-w': placement.width } as CSSProperties}
        aria-label={t('roadmap.bar', {
          key: epic.key,
          title: epic.title,
          start: show(epic.startDate),
          end: show(epic.dueDate),
        })}
        title={t('roadmap.barProgress', { done: epic.progress.done, total: epic.progress.total })}
      >
        <span
          className={classes['barFill']}
          style={{ width: `${done}%` }}
        />
      </Link>
    )
  } else if (placement.kind === 'marker') {
    mark = (
      <>
        <Link
          to={href}
          className={classes['marker']}
          data-which={placement.which}
          data-epic-color={epic.epicColor ?? undefined}
          style={{ '--jl-x': placement.x } as CSSProperties}
          aria-label={t(placement.which === 'start' ? 'roadmap.markerStart' : 'roadmap.markerDue', {
            key: epic.key,
            title: epic.title,
            date: show(placement.which === 'start' ? epic.startDate : epic.dueDate),
          })}
        />
        <span
          className={classes['markerText']}
          style={{ '--jl-x': placement.x } as CSSProperties}
          aria-hidden="true"
        >
          {placement.which === 'start' ? t('roadmap.startOnly') : t('roadmap.dueOnly')}
        </span>
      </>
    )
  }

  return (
    <Box className={classes['row']}>
      <Box className={classes['label']}>
        <span className={classes['labelKey']}>{epic.key}</span>
        <span className={classes['labelBadge']}>
          <EpicBadge
            color={epic.epicColor}
            title={epic.title}
          >
            {placement.kind === 'outside' ? <Link to={href}>{epic.title}</Link> : epic.title}
          </EpicBadge>
        </span>
        {placement.kind === 'bar' && placement.inverted && (
          <span className={classes['rowWarn']}>
            <Icon name="warn" />
            {t('roadmap.inverted')}
          </span>
        )}
        {placement.kind === 'outside' && (
          <span className={classes['rowNote']}>{t('roadmap.outside')}</span>
        )}
      </Box>
      <Box className={classes['track']}>{mark}</Box>
    </Box>
  )
}
