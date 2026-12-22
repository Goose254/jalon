// -- Imports bibliothèques --
import type { RecurrenceFrequency, RecurrenceSchedule } from '@jalon/shared'

// -- Imports internes --
import type { RecurrenceT } from '@/pages/projects/settings/recurrences/recurrences.types'
import { formatShortDate } from '@/utils/date.utils'

/** « a, b et c » : la conjonction ne relie que les deux derniers termes. */
const listOf = (t: RecurrenceT, parts: readonly string[]): string =>
  parts.length <= 1
    ? (parts[0] ?? '')
    : `${parts.slice(0, -1).join(', ')}${t('recurrences.sentence.and')}${parts[parts.length - 1] ?? ''}`

const frequencyText = (t: RecurrenceT, frequency: RecurrenceFrequency): string => {
  const { every } = frequency
  if (frequency.kind === 'daily') {
    if (frequency.workingDays) {
      return every === 1
        ? t('recurrences.sentence.working')
        : t('recurrences.sentence.workingEvery', { every })
    }

    return every === 1
      ? t('recurrences.sentence.daily')
      : t('recurrences.sentence.dailyEvery', { every })
  }
  if (frequency.kind === 'weekly') {
    const days = (names: 'weekdaysEvery' | 'weekdaysOn'): string =>
      listOf(
        t,
        frequency.weekdays.map((day: number): string =>
          t(`recurrences.${names}.${String(day) as '1'}`),
        ),
      )

    return every === 1
      ? t('recurrences.sentence.weekly', { days: days('weekdaysEvery') })
      : t('recurrences.sentence.weeklyEvery', { every, days: days('weekdaysOn') })
  }
  if (frequency.day === 'last') {
    return every === 1
      ? t('recurrences.sentence.monthlyLast')
      : t('recurrences.sentence.monthlyLastEvery', { every })
  }
  const day: string = frequency.day === 1 ? t('recurrences.sentence.first') : String(frequency.day)

  return every === 1
    ? t('recurrences.sentence.monthly', { day })
    : t('recurrences.sentence.monthlyEvery', { every, day })
}

/** Un calendrier en une phrase : « Tous les lundis à 9 h (Europe/Paris) », et sa fin quand il en a une. */
export const recurrenceSentence = (
  t: RecurrenceT,
  { frequency, hour, timeZone, end }: RecurrenceSchedule,
): string => {
  const sentence: string = t('recurrences.sentence.at', {
    when: frequencyText(t, frequency),
    hour,
    timeZone,
  })
  if (end.kind === 'date') {
    // Midi en UTC : la date reste la même dans le fuseau de la personne.
    return t('recurrences.sentence.until', {
      sentence,
      date: formatShortDate(`${end.date}T12:00Z`),
    })
  }

  return end.kind === 'count'
    ? t('recurrences.sentence.times', { sentence, count: end.count })
    : sentence
}
