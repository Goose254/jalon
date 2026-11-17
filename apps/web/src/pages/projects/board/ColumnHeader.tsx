// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import classes from '@/pages/projects/board/Board.module.css'
import type { ColumnHeaderProps } from '@/pages/projects/board/board.types'
import { PROJECT_TABS, projectPath } from '@/router/constants'

/** En-tête d'une colonne : son nom, le nombre de tickets et leurs points, et ce que le tableau ne montre pas. */
export const ColumnHeader = ({ projectId, column }: ColumnHeaderProps): ReactElement => {
  const { t } = useTranslation('planning')

  return (
    <Box
      className={classes['columnHead']}
      data-category={column.status.category}
    >
      <SectionTitle
        level={3}
        id={`column-${column.status.id}`}
        className={classes['columnTitle']}
      >
        <span className={classes['columnName']}>{column.status.name}</span>
        <span
          className={classes['columnCount']}
          aria-label={t('board.column.count', { count: column.total })}
        >
          {column.total}
        </span>
      </SectionTitle>
      <span className={classes['columnMeta']}>
        {t('board.column.points', { count: column.points })}
      </span>
      {column.beyond > 0 && (
        <span className={classes['beyond']}>
          {t('board.column.beyond', { count: column.beyond })}{' '}
          <Link to={`${projectPath(projectId, PROJECT_TABS.tickets)}?status=${column.status.id}`}>
            {t('board.column.seeList')}
          </Link>
        </span>
      )}
    </Box>
  )
}
