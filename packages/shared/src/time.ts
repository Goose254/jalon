/*
 * Vocabulaire du suivi du temps : bornes d'une saisie, regroupements du rapport, et la lecture et l'écriture d'une
 * durée. Le serveur ne reçoit que des minutes ; la forme écrite (`1h30`, `1,5h`, `90m`) ne vit que dans l'interface.
 */

/** Durée d'une saisie, en minutes : d'une minute à 24 heures. */
export const TIME_LOG_MIN_MINUTES = 1
export const TIME_LOG_MAX_MINUTES = 1440

/** Estimation la plus longue, en minutes (999 heures). */
export const TIME_ESTIMATE_MAX_MINUTES = 59_940

/** Longueur maximale de la note d'une saisie, en caractères. */
export const TIME_NOTE_MAX = 500

/** Au-delà de cet âge en jours, une saisie ne se crée, ne se modifie ni ne se supprime qu'avec `issue.time.manage`. */
export const TIME_LOG_EDITABLE_DAYS = 90

/** Plus longue période du rapport de temps et de son export, en jours. */
export const TIME_REPORT_MAX_DAYS = 366

/** Lignes au plus dans un export du temps. */
export const TIME_EXPORT_MAX = 50_000

/** Regroupements du rapport de temps. */
export const TIME_REPORT_GROUPS = ['person', 'ticket', 'epic', 'week'] as const

export type TimeReportGroup = (typeof TIME_REPORT_GROUPS)[number]

/** Colonnes de l'export CSV du temps, dans l'ordre. */
export const TIME_EXPORT_COLUMNS = [
  'date',
  'person',
  'key',
  'title',
  'epic',
  'minutes',
  'hours',
  'note',
] as const

/**
 * Champs de l'historique d'un ticket. Une saisie de temps n'y porte que son geste (`added`, `edited`, `deleted`),
 * jamais sa durée ni sa note ; l'estimation y porte ses minutes avant et après.
 */
export const TIME_LOG_FIELD = 'timeLog'
export const TIME_ESTIMATE_FIELD = 'timeEstimate'

export const TIME_LOG_ACTIONS = ['added', 'edited', 'deleted'] as const

export type TimeLogAction = (typeof TIME_LOG_ACTIONS)[number]

const HOURS_ONLY = /^(\d{1,4}(?:\.\d{1,2})?)\s*h$/
const HOURS_MINUTES = /^(\d{1,4})\s*h\s*(\d{1,2})\s*(?:m|min)?$/
const MINUTES_ONLY = /^(\d{1,6})\s*(?:m|min)?$/

/**
 * Lit une durée écrite et la rend en minutes : `90` et `90m` sont des minutes, `1h30` et `1h 30m` des heures et des
 * minutes, `1,5h` et `1.5h` des heures décimales (arrondies à la minute). Aucune unité de jour : une journée de travail
 * n'a pas la même durée partout. `null` pour un texte illisible ou des minutes au-delà de 59 après les heures.
 */
export const parseDuration = (text: string): number | null => {
  const value = text.trim().toLowerCase().replace(',', '.').replace(/\s+/g, ' ')
  const hours = HOURS_ONLY.exec(value)
  if (hours !== null) {
    return Math.round(Number(hours[1]) * 60)
  }
  const mixed = HOURS_MINUTES.exec(value)
  if (mixed !== null) {
    const minutes = Number(mixed[2])

    return minutes > 59 ? null : Number(mixed[1]) * 60 + minutes
  }
  const minutes = MINUTES_ONLY.exec(value)

  return minutes === null ? null : Number(minutes[1])
}

/** Écrit une durée en minutes : `45 min`, `2 h`, `1 h 30`, `1 h 05`. */
export const formatDuration = (minutes: number): string => {
  const total = Math.max(0, Math.round(minutes))
  const hours = Math.floor(total / 60)
  const rest = total % 60
  if (hours === 0) {
    return `${String(rest)} min`
  }

  return rest === 0 ? `${String(hours)} h` : `${String(hours)} h ${String(rest).padStart(2, '0')}`
}

/** Vrai pour une durée de saisie acceptée : un entier de minutes, d'une minute à 24 heures. */
export const isValidLogMinutes = (value: unknown): value is number =>
  typeof value === 'number' &&
  Number.isInteger(value) &&
  value >= TIME_LOG_MIN_MINUTES &&
  value <= TIME_LOG_MAX_MINUTES
