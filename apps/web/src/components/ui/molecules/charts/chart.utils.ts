// -- Imports internes --
import type {
  AxisTick,
  ChartGeometry,
  ChartMargin,
  LegendItem,
} from '@/components/ui/molecules/types/chart.types'
import { byLocale } from '@/utils/locale.utils'

/** Marges du dessin à l'échelle de référence : de la place pour les graduations à gauche et les étiquettes en bas. */
const BASE_MARGIN: ChartMargin = { top: 16, right: 20, bottom: 48, left: 56 }

/** Dimensions de référence du dessin, en pixels : la boîte réelle les remplace dès qu'elle est mesurée. */
export const CHART_WIDTH: number = 760
export const CHART_HEIGHT: number = 272

/** Nombre de graduations visé sur chaque axe. */
const Y_TICKS: number = 5
const X_TICKS_MAX: number = 8

/** Géométrie d'une boîte de `width` x `height` pixels : le dessin est tracé à l'échelle 1, marges comprises. */
export const chartGeometry = (
  width: number = CHART_WIDTH,
  height: number = CHART_HEIGHT,
): ChartGeometry => {
  const scale: number = height / CHART_HEIGHT
  const margin: ChartMargin = {
    top: BASE_MARGIN.top * scale,
    right: BASE_MARGIN.right * scale,
    bottom: BASE_MARGIN.bottom * scale,
    left: BASE_MARGIN.left * scale,
  }

  return {
    width,
    height,
    margin,
    plotWidth: Math.max(1, width - margin.left - margin.right),
    plotHeight: Math.max(1, height - margin.top - margin.bottom),
    scale,
  }
}

/** Échelle linéaire : envoie une valeur du domaine dans l'intervalle de sortie. Un domaine réduit à un point va au milieu. */
export const linearScale =
  (
    domain: readonly [number, number],
    range: readonly [number, number],
  ): ((value: number) => number) =>
  (value: number): number => {
    const [d0, d1] = domain
    const [r0, r1] = range
    if (d0 === d1) {
      return (r0 + r1) / 2
    }

    return r0 + ((value - d0) / (d1 - d0)) * (r1 - r0)
  }

/** Plus petit pas « rond » (1, 2, 5, 10...) qui donne au plus `count` intervalles sur `span`. */
export const niceStep = (span: number, count: number): number => {
  if (span <= 0) {
    return 1
  }
  const raw: number = span / count
  const magnitude: number = 10 ** Math.floor(Math.log10(raw))
  const fraction: number = raw / magnitude
  const factor: number = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10

  return factor * magnitude
}

/** Graduations rondes de 0 à une borne haute arrondie : `[0, step, 2 step, ...]` et la borne. */
export const niceAxis = (
  max: number,
  count: number = Y_TICKS,
  minStep: number = 0,
): { ticks: number[]; top: number } => {
  if (max <= 0) {
    return { ticks: [0, 1], top: 1 }
  }
  const step: number = Math.max(minStep, niceStep(max, count))
  const top: number = Math.max(step, Math.ceil(max / step) * step)
  const ticks: number[] = []
  for (let value = 0; value <= top + step / 1000; value += step) {
    ticks.push(Math.round(value * 1e6) / 1e6)
  }

  return { ticks, top }
}

/** Axe vertical d'un jeu de valeurs : des graduations entières quand toutes les valeurs le sont (des tickets, des jours entiers). */
export const axisOf = (values: readonly number[]): { ticks: number[]; top: number } =>
  niceAxis(
    Math.max(0, ...values),
    Y_TICKS,
    values.every((value: number): boolean => Number.isInteger(value)) ? 1 : 0,
  )

/** Indices des catégories à étiqueter : au plus `limit`, régulièrement répartis, le premier et le dernier compris. */
export const labelIndices = (length: number, limit: number = X_TICKS_MAX): number[] => {
  if (length <= 0) {
    return []
  }
  if (length <= limit) {
    return Array.from({ length }, (_: unknown, index: number): number => index)
  }
  const step: number = Math.ceil((length - 1) / (limit - 1))
  const indices: number[] = []
  for (let index = 0; index < length; index += step) {
    indices.push(index)
  }
  const last: number = length - 1
  if (indices.at(-1) !== last) {
    if (last - (indices.at(-1) ?? 0) < step / 2) {
      indices[indices.length - 1] = last
    } else {
      indices.push(last)
    }
  }

  return indices
}

/** « 03/11 » pour le jour `2026-11-03` : le jour et le mois, sans passer par un fuseau. */
export const formatDayMonth = (day: string): string => {
  const [, month, date] = day.split('-')

  return month === undefined || date === undefined ? day : `${date}/${month}`
}

const numberFormat: () => Intl.NumberFormat = byLocale(
  (locale: string): Intl.NumberFormat =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }),
)

/** Nombre dans la langue affichée, deux décimales au plus : la même écriture partout (axes, info-bulles, tableau). */
export const formatNumber = (value: number): string => numberFormat().format(value)

/** Valeur la plus haute des séries (les trous comptent pour rien). */
export const maxOf = (series: readonly { values: readonly (number | null)[] }[]): number =>
  series.reduce(
    (top: number, entry: { values: readonly (number | null)[] }): number =>
      entry.values.reduce(
        (inner: number, value: number | null): number => Math.max(inner, value ?? 0),
        top,
      ),
    0,
  )

/** Graduations de l'axe horizontal d'après les rangs à étiqueter, à la position du milieu de chaque catégorie. */
export const categoryTicks = (
  categories: readonly string[],
  format: (category: string) => string,
  position: (index: number) => number,
): AxisTick[] =>
  labelIndices(categories.length).map((index: number): AxisTick => ({
    position: position(index),
    label: format(categories[index] ?? ''),
  }))

/** Légende d'un jeu de séries : une teinte par rang. */
export const legendOf = (
  series: readonly { key: string; label: string; dashed?: boolean }[],
): LegendItem[] =>
  series.map(
    (entry: { key: string; label: string; dashed?: boolean }, index: number): LegendItem => ({
      key: entry.key,
      label: entry.label,
      index,
      ...(entry.dashed === true ? { dashed: true } : {}),
    }),
  )

/** Rang de la catégorie la plus proche d'une abscisse de la zone de tracé. */
export const nearestIndex = (x: number, count: number, plotWidth: number): number =>
  count <= 1 ? 0 : Math.max(0, Math.min(count - 1, Math.round((x / plotWidth) * (count - 1))))

/** Graduations d'un axe de temps, en millisecondes, aux jours ronds (1, 2, 7, 14, 30, 90 jours). */
export const timeTicks = (min: number, max: number): number[] => {
  const dayMs: number = 86_400_000
  const span: number = Math.max(dayMs, max - min)
  const steps: readonly number[] = [1, 2, 7, 14, 30, 90, 180, 365]
  const step: number =
    (steps.find((days: number): boolean => span / (days * dayMs) <= X_TICKS_MAX) ?? 365) * dayMs
  const first: number = Math.ceil(min / step) * step
  const ticks: number[] = []
  for (let value = first; value <= max; value += step) {
    ticks.push(value)
  }

  return ticks.length > 0 ? ticks : [min, max]
}
