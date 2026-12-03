// -- Imports bibliothèques --
import type { ReactElement } from 'react'

// -- Imports internes --
import { ChartFrame } from '@/components/ui/molecules/charts/ChartFrame'
import classes from '@/components/ui/molecules/charts/Charts.module.css'
import {
  formatNumber,
  linearScale,
  axisOf,
  timeTicks,
} from '@/components/ui/molecules/charts/chart.utils'
import { useChartCursor, type ChartCursor } from '@/components/ui/molecules/charts/useChartCursor'
import { useChartGeometry } from '@/components/ui/molecules/charts/useChartGeometry'
import type {
  AxisTick,
  ChartReference,
  ChartTableRow,
  ChartTip,
  LegendItem,
  ScatterChartProps,
  ScatterPoint,
} from '@/components/ui/molecules/types/chart.types'

/**
 * Nuage de points dessiné en SVG : l'abscisse est un instant, l'ordonnée une durée en jours, avec des droites de
 * référence (médiane, 85e centile). Le clavier parcourt les points dans l'ordre du temps.
 */
export const ScatterChart = ({
  title,
  description,
  points,
  references,
  formatX,
  formatValue = formatNumber,
  xLabel,
  yLabel,
}: ScatterChartProps): ReactElement => {
  const { canvasRef, geometry } = useChartGeometry()
  const { plotWidth, plotHeight } = geometry
  const ordered: ScatterPoint[] = [...points].sort(
    (a: ScatterPoint, b: ScatterPoint): number => a.x - b.x || a.key.localeCompare(b.key),
  )
  const cursor: ChartCursor = useChartCursor(ordered.length, plotWidth)
  const min: number = ordered[0]?.x ?? 0
  const max: number = ordered.at(-1)?.x ?? 0
  const axis = axisOf([
    ...ordered.map((point: ScatterPoint): number => point.y),
    ...references.map((line: ChartReference): number => line.value),
  ])
  const x: (value: number) => number = linearScale([min, max], [0, plotWidth])
  const y: (value: number) => number = linearScale([0, axis.top], [plotHeight, 0])
  const active: number | null = cursor.active
  const current: ScatterPoint | undefined = active === null ? undefined : ordered[active]
  const tip: ChartTip | null =
    current === undefined
      ? null
      : {
          x: x(current.x),
          title: current.label,
          lines: [`${formatX(current.x)} : ${formatValue(current.y)}`],
        }
  // Le pointeur désigne le point dont l'abscisse est la plus proche.
  const onPointer = (px: number | null): void => {
    if (px === null || ordered.length === 0) {
      cursor.onPointer(null)

      return
    }
    const target: number = min + (px / plotWidth) * (max - min)
    let best: number = 0
    ordered.forEach((point: ScatterPoint, index: number): void => {
      if (Math.abs(point.x - target) < Math.abs((ordered[best]?.x ?? 0) - target)) {
        best = index
      }
    })
    cursor.onPointer(ordered.length <= 1 ? 0 : (best / (ordered.length - 1)) * plotWidth)
  }

  return (
    <ChartFrame
      title={title}
      description={description}
      geometry={geometry}
      canvasRef={canvasRef}
      xTicks={timeTicks(min, max).map((value: number): AxisTick => ({
        position: x(value),
        label: formatX(value),
      }))}
      yTicks={axis.ticks.map((value: number): AxisTick => ({
        position: y(value),
        label: formatValue(value),
      }))}
      xLabel={xLabel}
      yLabel={yLabel}
      legend={references.map((line: ChartReference, index: number): LegendItem => ({
        key: `ref-${line.label}`,
        label: `${line.label} : ${formatValue(line.value)}`,
        index: index + 1,
        dashed: true,
      }))}
      tip={tip}
      table={{
        caption: title,
        columns: [xLabel, yLabel],
        rows: ordered.map((point: ScatterPoint): ChartTableRow => ({
          key: point.key,
          cells: [`${point.label} (${formatX(point.x)})`, formatValue(point.y)],
        })),
      }}
      onKeyDown={cursor.onKeyDown}
      onPointer={onPointer}
      onFocusPlot={cursor.onFocus}
      onBlurPlot={cursor.onBlur}
    >
      {references.map((line: ChartReference, index: number): ReactElement => (
        <line
          key={line.label}
          className={classes['reference']}
          data-series={index + 1}
          x1={0}
          x2={plotWidth}
          y1={y(line.value)}
          y2={y(line.value)}
        />
      ))}
      <g data-series={0}>
        {ordered.map((point: ScatterPoint, index: number): ReactElement => (
          <circle
            key={point.key}
            className={classes['dot']}
            cx={x(point.x)}
            cy={y(point.y)}
            r={index === active ? 6 : 4}
          />
        ))}
      </g>
    </ChartFrame>
  )
}
