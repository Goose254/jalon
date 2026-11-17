/** Jour local au format `AAAA-MM-JJ`. */
export const isoDay = (date: Date): string => {
  const month: string = String(date.getMonth() + 1).padStart(2, '0')
  const day: string = String(date.getDate()).padStart(2, '0')

  return `${date.getFullYear()}-${month}-${day}`
}

/** Le jour qui suit de `days` jours le jour donné (`AAAA-MM-JJ`). */
export const addDays = (day: string, days: number): string => {
  const date: Date = new Date(`${day}T12:00:00`)
  date.setDate(date.getDate() + days)

  return isoDay(date)
}

/** Vrai quand les deux dates sont données et que la fin ne vient pas après le début. */
export const endsBeforeStart = (start: string, end: string): boolean =>
  start !== '' && end !== '' && end <= start
