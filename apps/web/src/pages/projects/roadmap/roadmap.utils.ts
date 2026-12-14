// -- Imports internes --
import {
  FLAG_CHAR_REM,
  FLAG_PAD_REM,
  MAX_MONTHS,
  MIN_BAR_MONTHS,
  MIN_MONTHS,
} from '@/pages/projects/roadmap/roadmap.constants'
import type {
  EpicPlacement,
  MonthCell,
  RoadmapRange,
  SplitEpics,
  SplitVersions,
  VersionFlag,
  YearSpan,
} from '@/pages/projects/roadmap/roadmap.types'
import type { Epic, Version } from '@/types/releases/releases.types'
import { addMonths, daysBetween, isCalendarDate, startOfMonth } from '@/utils/calendarDate.utils'
import { compareText } from '@/utils/locale.utils'

/** Rang absolu d'un mois : l'année et le mois en un seul nombre, pour compter des mois entre deux dates. */
const monthIndexOf = (date: string): number =>
  Number(date.slice(0, 4)) * 12 + (Number(date.slice(5, 7)) - 1)

/** Nombre de jours du mois de la date. */
const daysInMonth = (date: string): number =>
  daysBetween(startOfMonth(date), startOfMonth(addMonths(date, 1)))

const validDate = (date: string | null): date is string => date !== null && isCalendarDate(date)

/** Epics avec au moins une date, du plus tôt au plus tard, puis ceux qui n'en ont aucune. */
export const splitEpics = (epics: readonly Epic[]): SplitEpics => {
  const dated = (epic: Epic): boolean => validDate(epic.startDate) || validDate(epic.dueDate)
  const first = (epic: Epic): string =>
    validDate(epic.startDate) ? epic.startDate : (epic.dueDate ?? '')

  return {
    scheduled: epics
      .filter(dated)
      .sort((a: Epic, b: Epic): number => first(a).localeCompare(first(b)) || a.number - b.number),
    unscheduled: epics
      .filter((epic: Epic): boolean => !dated(epic))
      .sort((a: Epic, b: Epic): number => a.number - b.number),
  }
}

/** Versions datées (au repère de leur date de sortie, de la plus proche à la plus lointaine) et versions sans date. */
export const splitVersions = (versions: readonly Version[]): SplitVersions => ({
  dated: versions
    .filter((version: Version): boolean => validDate(version.releaseDate))
    .sort(
      (a: Version, b: Version): number =>
        (a.releaseDate ?? '').localeCompare(b.releaseDate ?? '') || compareText(a.name, b.name),
    ),
  undated: versions.filter((version: Version): boolean => !validDate(version.releaseDate)),
})

/**
 * Période affichée : du mois de la première date au mois de la dernière, aujourd'hui compris, d'au moins
 * `MIN_MONTHS` mois et d'au plus `MAX_MONTHS`. Au-delà, elle se resserre autour d'aujourd'hui et les dates qui
 * sortent de la fenêtre ne se dessinent pas (la vue en liste les donne toutes).
 */
export const buildRange = (dates: readonly (string | null)[], today: string): RoadmapRange => {
  const all: string[] = [today, ...dates.filter(validDate)]
  const indexes: number[] = all.map(monthIndexOf)
  const low: number = Math.min(...indexes)
  const high: number = Math.max(...indexes)
  let months: number = Math.max(high - low + 1, MIN_MONTHS)
  let start: number = low
  if (months > MAX_MONTHS) {
    months = MAX_MONTHS
    const aroundToday: number = monthIndexOf(today) - Math.floor(MAX_MONTHS / 3)
    start = Math.min(Math.max(aroundToday, low), high - MAX_MONTHS + 1)
  }
  const year: number = Math.floor(start / 12)
  const month: number = (start % 12) + 1

  return { start: `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-01`, months }
}

/** Abscisse d'une date, en mois depuis le début de la période : un jour tombe à sa place dans son mois. */
export const xOf = (date: string, range: RoadmapRange): number =>
  monthIndexOf(date) -
  monthIndexOf(range.start) +
  (Number(date.slice(8, 10)) - 1) / daysInMonth(date)

/** Abscisse de la fin d'un jour : la barre d'un epic couvre son dernier jour en entier. */
const endOf = (date: string, range: RoadmapRange): number =>
  xOf(date, range) + 1 / daysInMonth(date)

const clamp = (value: number, range: RoadmapRange): number =>
  Math.min(Math.max(value, 0), range.months)

/**
 * Dessin d'un epic : une barre du début à l'échéance, un repère quand une seule date existe, rien quand la
 * période affichée ne l'atteint pas. Un début après l'échéance donne une barre d'une date à l'autre, marquée
 * inversée.
 */
export const placeEpic = (epic: Epic, range: RoadmapRange): EpicPlacement => {
  const start: string | null = validDate(epic.startDate) ? epic.startDate : null
  const due: string | null = validDate(epic.dueDate) ? epic.dueDate : null
  if (start !== null && due !== null) {
    const inverted: boolean = start > due
    const [from, to]: [string, string] = inverted ? [due, start] : [start, due]
    const left: number = xOf(from, range)
    const right: number = endOf(to, range)
    if (right <= 0 || left >= range.months) {
      return { kind: 'outside', epic }
    }
    const x: number = clamp(left, range)
    const width: number = Math.max(clamp(right, range) - x, MIN_BAR_MONTHS)

    return { kind: 'bar', epic, x, width, inverted }
  }
  const date: string | null = start ?? due
  if (date === null) {
    return { kind: 'outside', epic }
  }
  const x: number = xOf(date, range)
  if (x < 0 || x >= range.months) {
    return { kind: 'outside', epic }
  }

  return { kind: 'marker', epic, x, which: start !== null ? 'start' : 'due' }
}

/** Cases des mois de la période. */
export const monthCells = (range: RoadmapRange): MonthCell[] =>
  Array.from({ length: range.months }, (_value: unknown, index: number): MonthCell => ({
    date: addMonths(range.start, index),
    index,
  }))

/** Années de la période, chacune avec le rang de son premier mois et le nombre de mois qu'elle couvre. */
export const yearSpans = (range: RoadmapRange): YearSpan[] => {
  const spans: YearSpan[] = []
  for (const cell of monthCells(range)) {
    const year: string = cell.date.slice(0, 4)
    const last: YearSpan | undefined = spans.at(-1)
    if (last?.year === year) {
      last.months += 1
    } else {
      spans.push({ year, index: cell.index, months: 1 })
    }
  }

  return spans
}

/**
 * Repères des versions datées dans la période, avec la rangée de leur étiquette : une étiquette qui en chevauche
 * une autre passe sur la rangée suivante. `monthRem` est la largeur d'un mois, en rem.
 */
export const versionFlags = (
  versions: readonly Version[],
  range: RoadmapRange,
  monthRem: number,
): { flags: VersionFlag[]; lanes: number } => {
  const flags: VersionFlag[] = []
  const laneEnds: number[] = []
  for (const version of splitVersions(versions).dated) {
    const x: number = xOf(version.releaseDate ?? '', range)
    if (x < 0 || x >= range.months) {
      continue
    }
    const width: number = (FLAG_PAD_REM + version.name.length * FLAG_CHAR_REM) / monthRem
    let lane: number = laneEnds.findIndex((end: number): boolean => end <= x)
    if (lane === -1) {
      lane = laneEnds.length
    }
    laneEnds[lane] = x + width
    flags.push({ version, x, lane })
  }

  return { flags, lanes: Math.max(laneEnds.length, 1) }
}
