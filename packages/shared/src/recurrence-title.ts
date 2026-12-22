/*
 * Titre d'un ticket récurrent : quelques variables fixes, remplacées par la date de l'occurrence. Rien n'est évalué, et
 * des accolades inconnues restent telles quelles.
 */

// -- Imports internes --
import { ISSUE_TITLE_MAX } from './issues.js'
import { LANGUAGE_LOCALES } from './language.js'
import type { Language } from './language.js'
import { isoWeekOf, localDateIn } from './recurrence-time.js'

/** Variables du titre ; les deux langues acceptent les deux noms. */
export const RECURRENCE_TITLE_VARIABLES = {
  date: ['date'],
  week: ['semaine', 'week'],
  month: ['mois', 'month'],
  year: ['annee', 'year'],
} as const

type TitleVariable = keyof typeof RECURRENCE_TITLE_VARIABLES

const variableOf = (name: string): TitleVariable | undefined =>
  (Object.keys(RECURRENCE_TITLE_VARIABLES) as TitleVariable[]).find((variable) =>
    (RECURRENCE_TITLE_VARIABLES[variable] as readonly string[]).includes(name),
  )

/** Le titre à la date locale de `instant` dans le fuseau, coupé à la longueur maximale d'un titre. */
export const renderRecurrenceTitle = (
  template: string,
  instant: Date,
  timeZone: string,
  language: Language,
): string => {
  const date = localDateIn(instant, timeZone)
  const [year = '', month = '', day = ''] = date.split('-')
  const values: Record<TitleVariable, string> = {
    date: `${day}/${month}/${year}`,
    week: String(isoWeekOf(date)),
    month: new Intl.DateTimeFormat(LANGUAGE_LOCALES[language], {
      month: 'long',
      timeZone: 'UTC',
    }).format(new Date(`${date}T00:00:00Z`)),
    year,
  }
  const rendered = template.replace(/\{([a-z]+)\}/g, (typed, name: string) => {
    const variable = variableOf(name)

    return variable === undefined ? typed : values[variable]
  })

  return rendered.slice(0, ISSUE_TITLE_MAX).replace(/[\uD800-\uDBFF]$/, '')
}
