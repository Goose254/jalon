// -- Imports bibliothèques --
import { memo, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { EpicBadge } from '@/components/ui/atoms/feedback/EpicBadge'
import { UserAvatar } from '@/components/ui/atoms/feedback/UserAvatar'
import classes from '@/pages/projects/backlog/Backlog.module.css'
import type { RowBodyProps } from '@/pages/projects/backlog/backlog.types'
import { PointsBadge } from '@/pages/projects/tickets/shared/PointsBadge'
import { PriorityMark } from '@/pages/projects/tickets/shared/PriorityMark'
import { TypeIcon } from '@/pages/projects/tickets/shared/TypeIcon'
import { ticketPath } from '@/router/constants'

/**
 * Contenu d'une ligne : clé, titre, epic, type, priorité, points et responsable. Les points et le responsable gardent leur
 * place quand ils manquent : les colonnes s'alignent d'une ligne à l'autre. Mémorisé : un glisser ne le redessine pas.
 */
const RowBodyView = ({ issue, projectId, pending }: RowBodyProps): ReactElement => {
  const { t } = useTranslation('planning')

  return (
    <>
      <Box className={classes['rowLead']}>
        <span className={classes['rowKey']}>{issue.key}</span>
        <p className={classes['rowTitle']}>
          <Link
            to={ticketPath(projectId, issue.number)}
            draggable={false}
          >
            {issue.title}
          </Link>
        </p>
        {issue.parent !== null && !issue.type.isSubtask && (
          <span className={classes['rowEpic']}>
            <EpicBadge
              color={issue.parent.epicColor}
              title={`${issue.parent.key} ${issue.parent.title}`}
            >
              {issue.parent.title}
            </EpicBadge>
          </span>
        )}
      </Box>
      <Box className={classes['rowMeta']}>
        <TypeIcon type={issue.type} />
        <PriorityMark priority={issue.priority} />
        <span className={classes['pointsSlot']}>
          <PointsBadge points={issue.points} />
        </span>
        {issue.assignee !== null ? (
          <span
            className={classes['avatar']}
            role="img"
            aria-label={t('board.card.assignee', { name: issue.assignee.displayName })}
            title={issue.assignee.displayName}
          >
            <UserAvatar person={issue.assignee} />
          </span>
        ) : (
          <span className={classes['avatar']} />
        )}
      </Box>
      {pending && <span className="jl-sr-only">{t('board.card.pending')}</span>}
    </>
  )
}

export const RowBody = memo(RowBodyView)
