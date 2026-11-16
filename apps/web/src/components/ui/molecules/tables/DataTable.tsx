// -- Imports bibliothèques --
import type { CSSProperties, KeyboardEvent, ReactElement } from 'react'
import { Box, Table } from '@mantine/core'

// -- Imports internes --
import classes from '@/components/ui/molecules/tables/Table.module.css'
import type { DataTableColumn, DataTableProps } from '@/components/ui/molecules/types/table.types'
import { useFirstReveal } from '@/hooks/useFirstReveal'
import { MOTION_CLASS } from '@/theme/motion'

/** Tableau de données : en-tête sur la surface, lignes de 60 px, ligne cliquable et état vide. */
export const DataTable = <Row,>({
  columns,
  rows,
  getRowKey,
  caption,
  onRowClick,
  isRowMuted,
  density = 'default',
  emptyState,
  reveal = false,
  embedded = false,
}: DataTableProps<Row>): ReactElement => {
  const revealing: boolean = useFirstReveal(reveal)

  if (rows.length === 0 && emptyState) {
    return (
      <Box
        className={[classes['wrap'], embedded ? classes['embedded'] : undefined]
          .filter(Boolean)
          .join(' ')}
      >
        <Box className={classes['empty']}>{emptyState}</Box>
      </Box>
    )
  }

  const onRowKeyDown = (event: KeyboardEvent<HTMLTableRowElement>, row: Row): void => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onRowClick?.(row)
    }
  }

  return (
    <Box
      className={[classes['wrap'], embedded ? classes['embedded'] : undefined]
        .filter(Boolean)
        .join(' ')}
    >
      <Table
        className={[classes['table'], density === 'default' ? undefined : classes[density]]
          .filter(Boolean)
          .join(' ')}
      >
        <Table.Caption className="jl-sr-only">{caption}</Table.Caption>
        <Table.Thead>
          <Table.Tr>
            {columns.map((column: DataTableColumn<Row>): ReactElement => {
              return (
                <Table.Th
                  key={column.key}
                  className={classes['th']}
                  data-align={column.align}
                >
                  {column.header}
                </Table.Th>
              )
            })}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {rows.map((row: Row, index: number): ReactElement => {
            const rowClasses: string = [
              classes['row'],
              onRowClick ? classes['clickable'] : undefined,
              isRowMuted?.(row) ? classes['off'] : undefined,
              revealing ? MOTION_CLASS.stagger : undefined,
            ]
              .filter(Boolean)
              .join(' ')

            return (
              <Table.Tr
                key={getRowKey(row)}
                className={rowClasses}
                style={{ '--jl-i': index } as CSSProperties}
                tabIndex={onRowClick ? 0 : undefined}
                onClick={onRowClick ? (): void => onRowClick(row) : undefined}
                onKeyDown={
                  onRowClick
                    ? (event: KeyboardEvent<HTMLTableRowElement>): void => onRowKeyDown(event, row)
                    : undefined
                }
              >
                {columns.map((column: DataTableColumn<Row>): ReactElement => {
                  return (
                    <Table.Td
                      key={column.key}
                      className={classes['td']}
                      data-align={column.align}
                      data-nowrap={column.nowrap ? '' : undefined}
                      data-muted={column.muted ? '' : undefined}
                    >
                      {column.render(row)}
                    </Table.Td>
                  )
                })}
              </Table.Tr>
            )
          })}
        </Table.Tbody>
      </Table>
    </Box>
  )
}
