// -- Imports bibliothèques --
import type { PointerEvent, ReactElement } from 'react'
import { Box } from '@mantine/core'

// -- Imports internes --
import { ChartLegend } from '@/components/ui/molecules/charts/ChartLegend'
import { ChartTable } from '@/components/ui/molecules/charts/ChartTable'
import classes from '@/components/ui/molecules/charts/Charts.module.css'
import type { AxisTick, ChartFrameProps } from '@/components/ui/molecules/types/chart.types'

/** Part de la largeur, en pourcentage, où l'info-bulle peut se poser : elle ne déborde jamais du cadre. */
const TIP_MIN: number = 14
const TIP_MAX: number = 86

/**
 * Cadre commun des graphiques dessinés en SVG : titre, légende, axes gradués et nommés, zone de tracé (focus clavier,
 * pointeur), info-bulle, puis le tableau qui porte les mêmes données. Les teintes viennent des jetons du thème.
 */
export const ChartFrame = ({
  title,
  description,
  geometry,
  canvasRef,
  xTicks,
  yTicks,
  xLabel,
  yLabel,
  legend,
  tip,
  children,
  table,
  onKeyDown,
  onPointer,
  onFocusPlot,
  onBlurPlot,
}: ChartFrameProps): ReactElement => {
  const { width, height, margin, plotWidth, plotHeight, scale } = geometry

  const toPlotX = (event: PointerEvent<SVGRectElement>): number => {
    const svg: SVGSVGElement | null = event.currentTarget.ownerSVGElement
    const box: DOMRect | undefined = svg?.getBoundingClientRect()
    if (box === undefined || box.width === 0) {
      return 0
    }

    return ((event.clientX - box.left) / box.width) * width - margin.left
  }

  const tipLeft: number =
    tip === null ? 0 : Math.max(TIP_MIN, Math.min(TIP_MAX, ((margin.left + tip.x) / width) * 100))

  return (
    <figure className={classes['figure']}>
      <figcaption className={classes['caption']}>
        <strong>{title}</strong>
        <span>{description}</span>
      </figcaption>
      <ChartLegend items={legend} />
      <Box
        ref={canvasRef}
        className={classes['canvas']}
      >
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className={classes['svg']}
          role="group"
          aria-label={title}
        >
          <g transform={`translate(${margin.left} ${margin.top})`}>
            {yTicks.map((tick: AxisTick): ReactElement => (
              <g key={`y-${tick.position}`}>
                <line
                  className={classes['grid']}
                  x1={0}
                  x2={plotWidth}
                  y1={tick.position}
                  y2={tick.position}
                />
                <text
                  className={classes['tick']}
                  x={-8 * scale}
                  y={tick.position}
                  textAnchor="end"
                  dominantBaseline="middle"
                >
                  {tick.label}
                </text>
              </g>
            ))}
            <line
              className={classes['axis']}
              x1={0}
              x2={plotWidth}
              y1={plotHeight}
              y2={plotHeight}
            />
            <line
              className={classes['axis']}
              x1={0}
              x2={0}
              y1={0}
              y2={plotHeight}
            />
            {xTicks.map((tick: AxisTick): ReactElement => (
              <g key={`x-${tick.position}-${tick.label}`}>
                <line
                  className={classes['axis']}
                  x1={tick.position}
                  x2={tick.position}
                  y1={plotHeight}
                  y2={plotHeight + 5 * scale}
                />
                <text
                  className={classes['tick']}
                  x={tick.position}
                  y={plotHeight + 20 * scale}
                  textAnchor="middle"
                >
                  {tick.label}
                </text>
              </g>
            ))}
            <text
              className={classes['axisName']}
              x={plotWidth / 2}
              y={plotHeight + 42 * scale}
              textAnchor="middle"
            >
              {xLabel}
            </text>
            <text
              className={classes['axisName']}
              transform={`translate(${-margin.left + 12 * scale} ${plotHeight / 2}) rotate(-90)`}
              textAnchor="middle"
            >
              {yLabel}
            </text>
            {children}
            <g
              className={classes['plot']}
              tabIndex={0}
              role="group"
              aria-label={`${title}. ${description}`}
              onKeyDown={onKeyDown}
              onFocus={onFocusPlot}
              onBlur={onBlurPlot}
            >
              <rect
                className={classes['hit']}
                x={0}
                y={0}
                width={plotWidth}
                height={plotHeight}
                onPointerMove={(event: PointerEvent<SVGRectElement>): void =>
                  onPointer(toPlotX(event))
                }
                onPointerLeave={(): void => onPointer(null)}
              />
              <rect
                className={classes['focusRing']}
                x={-1}
                y={-1}
                width={plotWidth + 2}
                height={plotHeight + 2}
              />
            </g>
          </g>
        </svg>
        {tip !== null && (
          <Box
            className={classes['tip']}
            style={{ left: `${tipLeft}%` }}
            role="status"
          >
            <strong>{tip.title}</strong>
            {tip.lines.map((line: string): ReactElement => (
              <span key={line}>{line}</span>
            ))}
          </Box>
        )}
      </Box>
      <ChartTable {...table} />
    </figure>
  )
}
