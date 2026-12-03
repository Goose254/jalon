// -- Imports bibliothèques --
import { useRef, type CSSProperties, type KeyboardEvent, type ReactElement } from 'react'
import { Box, Table } from '@mantine/core'

// -- Imports internes --
import { SelectCell } from '@/components/ui/molecules/tables/SelectCell'
import classes from '@/components/ui/molecules/tables/Table.module.css'
import type { DataTableColumn, DataTableProps } from '@/components/ui/molecules/types/table.types'
import { useElementWidth } from '@/hooks/useElementWidth'
import { useFirstReveal } from '@/hooks/useFirstReveal'
import { MOTION_CLASS } from '@/theme/motion'

/**
 * Tableau de données : en-tête sur la surface, lignes de 60 px, ligne cliquable et état vide. Une colonne qui porte
 * `hideBelow` disparaît quand le cadre du tableau (et non la fenêtre) est plus étroit ; dès qu'une colonne manque,
 * les marges des cellules se resserrent d'un cran. Sur un téléphone, les cellules ne se coupent plus, le tableau
 * défile dans son cadre et sa première colonne reste en place.
 */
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
  selection,
}: DataTableProps<Row>): ReactElement => {
  const revealing: boolean = useFirstReveal(reveal)
  const frame = useRef<HTMLDivElement>(null)
  const width: number | null = useElementWidth(frame)
  const selectColumn: DataTableColumn<Row>[] =
    selection === undefined
      ? []
      : [
          {
            key: 'select',
            header: (
              <SelectCell
                label={selection.pageLabel}
                checked={
                  rows.length > 0 &&
                  rows.every((row: Row): boolean => selection.selected.has(getRowKey(row)))
                }
                indeterminate={rows.some((row: Row): boolean =>
                  selection.selected.has(getRowKey(row)),
                )}
                onToggle={selection.onTogglePage}
              />
            ),
            render: (row: Row): ReactElement => (
              <SelectCell
                label={selection.rowLabel(row)}
                checked={selection.selected.has(getRowKey(row))}
                onToggle={(range: boolean): void => selection.onToggle(getRowKey(row), range)}
              />
            ),
          },
        ]
  const shown: readonly DataTableColumn<Row>[] = [...selectColumn, ...columns].filter(
    (column: DataTableColumn<Row>): boolean =>
      column.hideBelow === undefined || width === null || width >= column.hideBelow,
  )
  const tight: boolean = shown.length < columns.length + selectColumn.length

  if (rows.length === 0 && emptyState) {
    return (
      <Box
        ref={frame}
        className={[classes['wrap'], embedded ? classes['embedded'] : undefined]
          .filter(Boolean)
          .join(' ')}
      >
        <Box className={classes['empty']}>{emptyState}</Box>
      </Box>
    )
  }

  const onRowKeyDown = (event: KeyboardEvent<HTMLTableRowElement>, row: Row): void => {
    // Une touche pressée dans une case ou un lien de la ligne est pour eux, pas pour la ligne.
    if (event.target !== event.currentTarget) {
      return
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onRowClick?.(row)
    }
  }

  return (
    <Box
      ref={frame}
      className={[classes['wrap'], embedded ? classes['embedded'] : undefined]
        .filter(Boolean)
        .join(' ')}
    >
      <Table
        className={[
          classes['table'],
          density === 'default' ? undefined : classes[density],
          tight ? classes['tight'] : undefined,
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <Table.Caption className="jl-sr-only">{caption}</Table.Caption>
        <Table.Thead>
          <Table.Tr>
            {shown.map((column: DataTableColumn<Row>): ReactElement => {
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
                {shown.map((column: DataTableColumn<Row>): ReactElement => {
                  return (
                    <Table.Td
                      key={column.key}
                      className={classes['td']}
                      data-align={column.align}
                      data-nowrap={column.nowrap ? '' : undefined}
                      data-muted={column.muted ? '' : undefined}
                      data-grow={column.grow ? '' : undefined}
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
