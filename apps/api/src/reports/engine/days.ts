/** Jour calendaire `AAAA-MM-JJ`. */
export type Day = string

/** Donne le jour calendaire d'un instant, dans le fuseau de l'instance. */
export type DayOf = (at: Date) => Day

const MS_PER_DAY = 86_400_000

export const utcDayOf: DayOf = (at) => at.toISOString().slice(0, 10)

/** Le fuseau, ou `UTC` quand il n'est pas reconnu : un fuseau invalide ne doit pas faire échouer un rapport. */
export const validTimeZone = (timeZone: string): string => {
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone })

    return timeZone
  } catch {
    return 'UTC'
  }
}

export const dayResolver = (timeZone: string): DayOf => {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: validTimeZone(timeZone),
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })

  return (at) => formatter.format(at)
}

const toMs = (day: Day): number => Date.parse(`${day}T00:00:00.000Z`)

export const addDays = (day: Day, count: number): Day =>
  new Date(toMs(day) + count * MS_PER_DAY).toISOString().slice(0, 10)

/** Nombre de jours de `from` à `to` (négatif quand `to` précède `from`). */
export const daysBetween = (from: Day, to: Day): number =>
  Math.round((toMs(to) - toMs(from)) / MS_PER_DAY)

/** Les jours de `from` à `to` inclus ; vide quand `to` précède `from`. */
export const dayRange = (from: Day, to: Day): Day[] =>
  Array.from({ length: Math.max(0, daysBetween(from, to) + 1) }, (_, index) => addDays(from, index))

/** Arrondi à une décimale : les sommes de points ne portent jamais de reste binaire. */
export const round1 = (value: number): number => Math.round(value * 10) / 10

export const round2 = (value: number): number => Math.round(value * 100) / 100
