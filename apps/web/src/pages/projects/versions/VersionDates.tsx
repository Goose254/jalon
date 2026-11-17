// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import classes from '@/pages/projects/versions/Versions.module.css'
import type { VersionDatesProps } from '@/pages/projects/versions/versions.types'
import { formatCalendarDate } from '@/utils/calendarDate.utils'

/** Dates d'une version, en jours calendaires : la sortie prévue, ou la date de publication une fois publiée. */
export const VersionDates = ({ version }: VersionDatesProps): ReactElement => {
  const { t } = useTranslation('releases')
  const start: string | null = version.startDate
  const release: string | null = version.releaseDate

  return (
    <span className={classes['dates']}>
      {version.state === 'unreleased' || release === null ? (
        <span>
          {release === null && start === null
            ? t('versions.dates.none')
            : release === null
              ? t('versions.dates.from', { start: formatCalendarDate(start ?? '', 'medium') })
              : t('versions.dates.planned', { date: formatCalendarDate(release, 'medium') })}
        </span>
      ) : (
        <span>{t('versions.dates.released', { date: formatCalendarDate(release, 'medium') })}</span>
      )}
      {start !== null && release !== null && (
        <span className={classes['datesSub']}>
          {t('versions.dates.range', {
            start: formatCalendarDate(start, 'medium'),
            end: formatCalendarDate(release, 'medium'),
          })}
        </span>
      )}
    </span>
  )
}
