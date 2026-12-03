// -- Imports bibliothèques --
import type { ReactElement } from 'react'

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
  ChartMarker,
  ChartSeries,
  ChartTableRow,
  ChartTip,
  LineChartProps,
} from '@/components/ui/molecules/types/chart.types'

const MISSING: string = '-'

/** Trace une série en segments : une absence de valeur coupe le trait. */
const pathOf = (
  values: readonly (number | null)[],
  x: (index: number) => number,
  y: (value: number) => number,
): string => {
  let path: string = ''
  let pen: boolean = false
  values.forEach((value: number | null, index: number): void => {
    if (value === null) {
      pen = false

      return
    }
    path += `${pen ? 'L' : 'M'}${x(index).toFixed(2)} ${y(value).toFixed(2)}`
    pen = true
  })

  return path
}

/**
 * Graphique en lignes dessiné en SVG : une ligne par série sur des catégories ordonnées (des jours), repères de
 * changement sur l'axe, info-bulle au pointeur et au clavier, tableau des mêmes valeurs dessous.
 */
export const LineChart = ({
  title,
  description,
  categories,
  formatCategory,
  series,
  markers = [],
  xLabel,
  yLabel,
  formatValue = formatNumber,
}: LineChartProps): ReactElement => {
  const { canvasRef, geometry } = useChartGeometry()
  const { plotWidth, plotHeight } = geometry
  const cursor: ChartCursor = useChartCursor(categories.length, plotWidth)
  const axis = axisOf(
    series.flatMap((entry: ChartSeries): number[] =>
      entry.values.map((value: number | null): number => value ?? 0),
    ),
  )
  const x = (index: number): number =>
    categories.length <= 1 ? plotWidth / 2 : (index / (categories.length - 1)) * plotWidth
  const y: (value: number) => number = linearScale([0, axis.top], [plotHeight, 0])
  const yTicks: AxisTick[] = axis.ticks.map((value: number): AxisTick => ({
    position: y(value),
    label: formatValue(value),
  }))
  const active: number | null = cursor.active
  const markersAt = (index: number): ChartMarker[] =>
    markers.filter((marker: ChartMarker): boolean => marker.index === index)
  const showPoints: boolean = categories.length <= 31

  const tip: ChartTip | null =
    active === null
      ? null
      : {
          x: x(active),
          title: formatCategory(categories[active] ?? ''),
          lines: [
            ...series.map(
              (entry: ChartSeries): string =>
                `${entry.label} : ${entry.values[active] == null ? MISSING : formatValue(entry.values[active] as number)}`,
            ),
            ...markersAt(active).map((marker: ChartMarker): string => marker.label),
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
        columns: [xLabel, ...series.map((entry: ChartSeries): string => entry.label)],
        rows: categories.map((category: string, index: number): ChartTableRow => ({
          key: category,
          cells: [
            formatCategory(category),
            ...series.map((entry: ChartSeries): string =>
              entry.values[index] == null ? MISSING : formatValue(entry.values[index] as number),
            ),
          ],
        })),
      }}
      onKeyDown={cursor.onKeyDown}
      onPointer={cursor.onPointer}
      onFocusPlot={cursor.onFocus}
      onBlurPlot={cursor.onBlur}
    >
      {active !== null && (
        <line
          className={classes['guide']}
          x1={x(active)}
          x2={x(active)}
          y1={0}
          y2={plotHeight}
        />
      )}
      {series.map((entry: ChartSeries, rank: number): ReactElement => (
        <g
          key={entry.key}
          data-series={rank}
        >
          <path
            className={classes['line']}
            d={pathOf(entry.values, x, y)}
            data-dashed={entry.dashed === true ? '' : undefined}
          />
          {entry.values.map((value: number | null, index: number): ReactElement | null =>
            value === null || !(showPoints || index === active) ? null : (
              <circle
                key={index}
                className={classes['dot']}
                cx={x(index)}
                cy={y(value)}
                r={index === active ? 5 : 3}
              />
            ),
          )}
        </g>
      ))}
      {markers.map((marker: ChartMarker): ReactElement => (
        <path
          key={`${marker.index}-${marker.label}`}
          className={classes['marker']}
          d={`M${x(marker.index) - 5} ${plotHeight} L${x(marker.index) + 5} ${plotHeight} L${x(marker.index)} ${plotHeight - 9} Z`}
        >
          <title>{marker.label}</title>
        </path>
      ))}
    </ChartFrame>
  )
}
