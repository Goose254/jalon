// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { nextOccurrences, renderRecurrenceTitle } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import classes from '@/pages/projects/settings/recurrences/Recurrences.module.css'
import { recurrenceSentence } from '@/pages/projects/settings/recurrences/recurrences.sentence'
import type { SchedulePreviewProps } from '@/pages/projects/settings/recurrences/recurrences.types'
import { formatDateTime } from '@/utils/date.utils'

/** Occurrences montrées pendant la saisie. */
const SHOWN: number = 3

/** Ce que donne le calendrier saisi : sa phrase, les trois prochaines créations et le titre du premier ticket. */
export const SchedulePreview = ({
  schedule,
  done,
  title,
  language,
}: SchedulePreviewProps): ReactElement => {
  const { t } = useTranslation('projectSettings')
  const [now] = useState<Date>((): Date => new Date())
  if (schedule === null) {
    return (
      <Box
        className={classes['preview']}
        aria-live="polite"
      >
        <span className={classes['previewLabel']}>{t('recurrences.preview.label')}</span>
        {t('recurrences.preview.incomplete')}
      </Box>
    )
  }
  const dates: Date[] = nextOccurrences(schedule, { after: now, limit: SHOWN, done })
  const [first] = dates

  return (
    <Box
      className={classes['preview']}
      aria-live="polite"
    >
      <span className={classes['previewLabel']}>{t('recurrences.preview.label')}</span>
      {recurrenceSentence(t, schedule)}
      <span className={classes['previewLabel']}>{t('recurrences.preview.dates')}</span>
      {first === undefined ? (
        t('recurrences.preview.none')
      ) : (
        <ol
          className={classes['dates']}
          aria-label={t('recurrences.preview.dates')}
        >
          {dates.map((date: Date): ReactElement => (
            <li key={date.getTime()}>
              <time dateTime={date.toISOString()}>{formatDateTime(date.toISOString())}</time>
            </li>
          ))}
        </ol>
      )}
      {first !== undefined && title.trim() !== '' && (
        <span className={classes['sentence']}>
          {t('recurrences.preview.title', {
            title: renderRecurrenceTitle(title.trim(), first, schedule.timeZone, language),
          })}
        </span>
      )}
    </Box>
  )
}
