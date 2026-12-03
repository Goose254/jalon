// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { ChartFrame } from '@/components/ui/molecules/charts/ChartFrame'
import classes from '@/components/ui/molecules/charts/Charts.module.css'
import {
  categoryTicks,
  formatNumber,
  legendOf,
  linearScale,
  axisOf,
} from '@/components/ui/molecules/charts/chart.utils'
import { useChartCursor, type ChartCursor } from '@/components/ui/molecules/charts/useChartCursor'
import { useChartGeometry } from '@/components/ui/molecules/charts/useChartGeometry'
import type {
  AxisTick,
  ChartSeries,
  ChartTableRow,
  ChartTip,
  StackedAreaChartProps,
} from '@/components/ui/molecules/types/chart.types'

/** Valeur d'une série à un rang, absence comprise pour zéro. */
const at = (entry: ChartSeries, index: number): number => entry.values[index] ?? 0

/**
 * Aires empilées dessinées en SVG : chaque série s'ajoute à celles qui la précèdent, le haut de la pile est le total.
 * Même interaction et même tableau que les autres graphiques, avec une colonne de total.
 */
export const StackedAreaChart = ({
  title,
  description,
  categories,
  formatCategory,
  series,
  xLabel,
  yLabel,
  formatValue = formatNumber,
}: StackedAreaChartProps): ReactElement => {
  const { t } = useTranslation()
  const { canvasRef, geometry } = useChartGeometry()
  const { plotWidth, plotHeight } = geometry
  const cursor: ChartCursor = useChartCursor(categories.length, plotWidth)
  const totals: number[] = categories.map((_: string, index: number): number =>
    series.reduce((sum: number, entry: ChartSeries): number => sum + at(entry, index), 0),
  )
  const axis = axisOf(totals)
  const x = (index: number): number =>
    categories.length <= 1 ? plotWidth / 2 : (index / (categories.length - 1)) * plotWidth
  const y: (value: number) => number = linearScale([0, axis.top], [plotHeight, 0])
  const below = (rank: number, index: number): number =>
    series
      .slice(0, rank)
      .reduce((sum: number, entry: ChartSeries): number => sum + at(entry, index), 0)
  const areaOf = (rank: number): string => {
    const entry: ChartSeries | undefined = series[rank]
    if (entry === undefined || categories.length === 0) {
      return ''
    }
    const upper: string = categories
      .map(
        (_: string, index: number): string =>
          `${x(index).toFixed(2)} ${y(below(rank, index) + at(entry, index)).toFixed(2)}`,
      )
      .join(' L')
    const lower: string = categories
      .map(
        (_: string, index: number): string =>
          `${x(index).toFixed(2)} ${y(below(rank, index)).toFixed(2)}`,
      )
      .reverse()
      .join(' L')

    return `M${upper} L${lower} Z`
  }
  const yTicks: AxisTick[] = axis.ticks.map((value: number): AxisTick => ({
    position: y(value),
    label: formatValue(value),
  }))
  const active: number | null = cursor.active
  const tip: ChartTip | null =
    active === null
      ? null
      : {
          x: x(active),
          title: formatCategory(categories[active] ?? ''),
          lines: [
            ...series.map(
              (entry: ChartSeries): string => `${entry.label} : ${formatValue(at(entry, active))}`,
            ),
            `${t('ui.charts.total')} : ${formatValue(totals[active] ?? 0)}`,
          ],
        }

  return (
    <ChartFrame
      title={title}
      description={description}
      geometry={geometry}
      canvasRef={canvasRef}
      xTicks={categoryTicks(categories, formatCategory, x)}
      yTicks={yTicks}
      xLabel={xLabel}
      yLabel={yLabel}
      legend={legendOf(series)}
      tip={tip}
      table={{
        caption: title,
        columns: [
          xLabel,
          ...series.map((entry: ChartSeries): string => entry.label),
          t('ui.charts.total'),
        ],
        rows: categories.map((category: string, index: number): ChartTableRow => ({
          key: category,
          cells: [
            formatCategory(category),
            ...series.map((entry: ChartSeries): string => formatValue(at(entry, index))),
            formatValue(totals[index] ?? 0),
          ],
        })),
      }}
      onKeyDown={cursor.onKeyDown}
      onPointer={cursor.onPointer}
      onFocusPlot={cursor.onFocus}
      onBlurPlot={cursor.onBlur}
    >
      {series.map((entry: ChartSeries, rank: number): ReactElement => (
        <path
          key={entry.key}
          className={classes['area']}
          data-series={rank}
          d={areaOf(rank)}
        />
      ))}
      {active !== null && (
        <line
          className={classes['guide']}
          x1={x(active)}
          x2={x(active)}
          y1={0}
          y2={plotHeight}
        />
      )}
    </ChartFrame>
  )
}
