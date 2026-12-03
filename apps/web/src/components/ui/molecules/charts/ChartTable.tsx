// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Box } from '@mantine/core'

// -- Imports internes --
import classes from '@/components/ui/molecules/charts/Charts.module.css'
import type { ChartTableProps, ChartTableRow } from '@/components/ui/molecules/types/chart.types'

/**
 * Tableau d'accompagnement d'un graphique : les mêmes valeurs que le dessin, écrites de la même façon. Il se défile au
 * clavier quand il est long.
 */
export const ChartTable = ({ caption, columns, rows }: ChartTableProps): ReactElement => (
  <Box
    className={classes['tableWrap']}
    tabIndex={0}
    role="region"
    aria-label={caption}
  >
    <table className={classes['table']}>
      <caption>{caption}</caption>
      <thead>
        <tr>
          {columns.map((column: string, index: number): ReactElement => (
            <th
              key={`${index}-${column}`}
              scope="col"
            >
              {column}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row: ChartTableRow): ReactElement => (
          <tr key={row.key}>
            {row.cells.map((cell: string, index: number): ReactElement =>
              index === 0 ? (
                <th
                  key={index}
                  scope="row"
                >
                  {cell}
                </th>
              ) : (
                <td key={index}>{cell}</td>
              ),
            )}
          </tr>
        ))}
      </tbody>
    </table>
  </Box>
)
