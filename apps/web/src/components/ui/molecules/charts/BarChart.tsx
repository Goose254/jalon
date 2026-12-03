// -- Imports bibliothèques --
import type { ReactElement } from 'react'

// -- Imports internes --
import { ChartFrame } from '@/components/ui/molecules/charts/ChartFrame'
import classes from '@/components/ui/molecules/charts/Charts.module.css'
import {
  formatNumber,
  labelIndices,
  legendOf,
  linearScale,
  axisOf,
} from '@/components/ui/molecules/charts/chart.utils'
import { useChartCursor, type ChartCursor } from '@/components/ui/molecules/charts/useChartCursor'
import { useChartGeometry } from '@/components/ui/molecules/charts/useChartGeometry'
import type {
  AxisTick,
  BarChartProps,
  ChartReference,
  ChartSeries,
  ChartTableRow,
  ChartTip,
  LegendItem,
} from '@/components/ui/molecules/types/chart.types'

/** Part de la largeur d'une catégorie occupée par ses barres ; le reste fait l'espace entre catégories. */
const FILL: number = 0.72

/**
 * Barres groupées dessinées en SVG : une barre par série dans chaque catégorie (le prévu et le fait de chaque sprint,
 * les classes d'une distribution), avec des droites de référence horizontales en tirets.
 */
export const BarChart = ({
  title,
  description,
  categories,
  formatCategory,
  series,
  references = [],
  xLabel,
  yLabel,
  formatValue = formatNumber,
}: BarChartProps): ReactElement => {
  const { canvasRef, geometry } = useChartGeometry()
  const { plotWidth, plotHeight } = geometry
  const cursor: ChartCursor = useChartCursor(categories.length, plotWidth)
  const axis = axisOf([
    ...series.flatMap((entry: ChartSeries): number[] =>
      entry.values.map((value: number | null): number => value ?? 0),
    ),
    ...references.map((line: ChartReference): number => line.value),
  ])
  const band: number = plotWidth / Math.max(1, categories.length)
  const barWidth: number = (band * FILL) / Math.max(1, series.length)
  const y: (value: number) => number = linearScale([0, axis.top], [plotHeight, 0])
  const centre = (index: number): number => band * index + band / 2
  const yTicks: AxisTick[] = axis.ticks.map((value: number): AxisTick => ({
    position: y(value),
    label: formatValue(value),
  }))
  const active: number | null = cursor.active
  const tip: ChartTip | null =
    active === null
      ? null
      : {
          x: centre(active),
          title: formatCategory(categories[active] ?? ''),
          lines: series.map(
            (entry: ChartSeries): string =>
              `${entry.label} : ${formatValue(entry.values[active] ?? 0)}`,
          ),
        }

  return (
    <ChartFrame
      title={title}
      description={description}
      geometry={geometry}
      canvasRef={canvasRef}
      xTicks={labelIndices(categories.length).map((index: number): AxisTick => ({
        position: centre(index),
        label: formatCategory(categories[index] ?? ''),
      }))}
      yTicks={yTicks}
      xLabel={xLabel}
      yLabel={yLabel}
      legend={[
        ...legendOf(series),
        ...references.map((line: ChartReference, index: number): LegendItem => ({
          key: `ref-${line.label}`,
          label: `${line.label} : ${formatValue(line.value)}`,
          index: series.length + index,
          dashed: true,
        })),
      ]}
      tip={tip}
      table={{
        caption: title,
        columns: [xLabel, ...series.map((entry: ChartSeries): string => entry.label)],
        rows: categories.map((category: string, index: number): ChartTableRow => ({
          key: `${index}-${category}`,
          cells: [
            formatCategory(category),
            ...series.map((entry: ChartSeries): string => formatValue(entry.values[index] ?? 0)),
          ],
        })),
      }}
      onKeyDown={cursor.onKeyDown}
      onPointer={(x: number | null): void =>
        cursor.onPointer(
          x === null
            ? null
            : (Math.max(0, Math.min(categories.length - 1, Math.floor(x / band))) /
                Math.max(1, categories.length - 1)) *
                plotWidth,
        )
      }
      onFocusPlot={cursor.onFocus}
      onBlurPlot={cursor.onBlur}
    >
      {active !== null && (
        <rect
          className={classes['band']}
          x={band * active}
          y={0}
          width={band}
          height={plotHeight}
        />
      )}
      {series.map((entry: ChartSeries, rank: number): ReactElement => (
        <g
          key={entry.key}
          data-series={rank}
        >
          {categories.map((category: string, index: number): ReactElement => {
            const value: number = entry.values[index] ?? 0

            return (
              <rect
                key={`${index}-${category}`}
                className={classes['bar']}
                x={band * index + (band * (1 - FILL)) / 2 + barWidth * rank}
                y={y(value)}
                width={barWidth}
                height={Math.max(0, plotHeight - y(value))}
              />
            )
          })}
        </g>
      ))}
      {references.map((line: ChartReference, index: number): ReactElement => (
        <line
          key={line.label}
          className={classes['reference']}
          data-series={series.length + index}
          x1={0}
          x2={plotWidth}
          y1={y(line.value)}
          y2={y(line.value)}
        />
      ))}
    </ChartFrame>
  )
}
