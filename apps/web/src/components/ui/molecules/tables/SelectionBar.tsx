// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Box } from '@mantine/core'

// -- Imports internes --
import classes from '@/components/ui/molecules/tables/Table.module.css'
import type { SelectionBarProps } from '@/components/ui/molecules/types/table.types'

/**
 * Barre d'une sélection de lignes : le nombre de lignes cochées, les liens qui étendent la sélection (la page, tous
 * les résultats), ses actions et le moyen de la vider. Une région annoncée aux lecteurs d'écran à chaque changement.
 */
export const SelectionBar = ({
  count,
  summary,
  children,
  allOnPage,
  selectPageLabel,
  onSelectPage,
  selectAllLabel,
  onSelectAll,
  clearLabel,
  onClear,
  label,
}: SelectionBarProps): ReactElement => (
  <Box
    className={classes['selectionBar']}
    role="region"
    aria-label={label}
    data-count={count}
  >
    <span
      className={classes['selectionSummary']}
      role="status"
    >
      {summary}
    </span>
    {!allOnPage && (
      <button
        type="button"
        className={classes['selectionLink']}
        onClick={onSelectPage}
      >
        {selectPageLabel}
      </button>
    )}
    {selectAllLabel !== undefined && onSelectAll !== undefined && (
      <button
        type="button"
        className={classes['selectionLink']}
        onClick={onSelectAll}
      >
        {selectAllLabel}
      </button>
    )}
    <button
      type="button"
      className={classes['selectionLink']}
      onClick={onClear}
    >
      {clearLabel}
    </button>
    <Box className={classes['selectionActions']}>{children}</Box>
  </Box>
)
