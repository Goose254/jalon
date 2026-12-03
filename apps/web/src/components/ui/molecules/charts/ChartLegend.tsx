// -- Imports bibliothèques --
import type { ReactElement } from 'react'

// -- Imports internes --
import classes from '@/components/ui/molecules/charts/Charts.module.css'
import type { LegendItem } from '@/components/ui/molecules/types/chart.types'

/** Légende d'un graphique : la teinte et le trait de chaque série, avec son libellé. */
export const ChartLegend = ({ items }: { items: readonly LegendItem[] }): ReactElement => (
  <ul className={classes['legend']}>
    {items.map((item: LegendItem): ReactElement => (
      <li key={item.key}>
        <svg
          width="28"
          height="10"
          aria-hidden="true"
          className={classes['swatch']}
          data-series={item.index}
        >
          <line
            x1="1"
            y1="5"
            x2="27"
            y2="5"
            data-dashed={item.dashed === true ? '' : undefined}
          />
        </svg>
        {item.label}
      </li>
    ))}
  </ul>
)
