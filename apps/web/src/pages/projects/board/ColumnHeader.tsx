// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import classes from '@/pages/projects/board/Board.module.css'
import { OlderDone } from '@/pages/projects/board/OlderDone'
import type { ColumnHeaderProps } from '@/pages/projects/board/board.types'
import { PROJECT_TABS, projectPath } from '@/router/constants'

/** En-tête d'une colonne : son nom, le nombre de tickets et leurs points, et ce que le tableau ne montre pas. */
export const ColumnHeader = ({ projectId, column, done }: ColumnHeaderProps): ReactElement => {
  const { t } = useTranslation('planning')
  const limit: number | null = column.status.wipLimit
  // Le texte porte le sens (la couleur n'est qu'un appui) : « limite atteinte », « limite dépassée ».
  const level: 'ok' | 'at' | 'over' =
    limit === null || column.wipCount < limit ? 'ok' : column.wipCount === limit ? 'at' : 'over'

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
        {limit === null ? (
          <span
            className={classes['columnCount']}
            aria-label={t('board.column.count', { count: column.total })}
          >
            {column.total}
          </span>
        ) : (
          <span
            className={classes['columnCount']}
            data-wip={level}
            aria-label={t(`board.wip.label.${level}`, { current: column.wipCount, limit })}
          >
            {t('board.wip.ratio', { current: column.wipCount, limit })}
          </span>
        )}
      </SectionTitle>
      <span className={classes['columnMeta']}>
        {t('board.column.points', { count: column.points })}
      </span>
      {level !== 'ok' && (
        <span
          className={classes['wipState']}
          data-wip={level}
        >
          {t(`board.wip.state.${level}`)}
        </span>
      )}
      {column.beyond > 0 && (
        <span className={classes['beyond']}>
          {t('board.column.beyond', { count: column.beyond })}{' '}
          <Link to={`${projectPath(projectId, PROJECT_TABS.tickets)}?status=${column.status.id}`}>
            {t('board.column.seeList')}
          </Link>
        </span>
      )}
      {column.older > 0 && (
        <OlderDone
          projectId={projectId}
          column={column}
          {...done}
        />
      )}
    </Box>
  )
}
