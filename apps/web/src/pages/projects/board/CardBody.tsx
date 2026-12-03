// -- Imports bibliothèques --
import { memo, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { UserAvatar } from '@/components/ui/atoms/feedback/UserAvatar'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import classes from '@/pages/projects/board/Board.module.css'
import type { CardBodyProps } from '@/pages/projects/board/board.types'
import { PointsBadge } from '@/pages/projects/tickets/shared/PointsBadge'
import { PriorityMark } from '@/pages/projects/tickets/shared/PriorityMark'
import { TypeIcon } from '@/pages/projects/tickets/shared/TypeIcon'
import { ticketPath } from '@/router/constants'

/**
 * Contenu d'une carte : clé, epic, titre, type, priorité, points et responsable. Mémorisé : pendant un glisser
 * seule l'enveloppe de la carte se redessine, jamais son contenu.
 */
const CardBodyView = ({ issue, projectId, pending, onMove }: CardBodyProps): ReactElement => {
  const { t } = useTranslation('planning')

  return (
    <>
      <Box className={classes['cardHead']}>
        <span className={classes['cardKey']}>{issue.key}</span>
        {issue.parent !== null && (
          <span
            className={classes['cardEpic']}
            title={`${issue.parent.key} ${issue.parent.title}`}
          >
            <StatusBadge tone="outline">{issue.parent.title}</StatusBadge>
          </span>
        )}
        {onMove !== undefined && (
          <Box className={classes['cardTools']}>
            <button
              type="button"
              className={classes['iconButton']}
              aria-label={t('board.card.move', { key: issue.key })}
              title={t('board.card.moveShort')}
              onClick={(): void => onMove(issue)}
            >
              <Icon name="chevR" />
            </button>
          </Box>
        )}
      </Box>
      <p className={classes['cardTitle']}>
        <Link
          to={ticketPath(projectId, issue.number)}
          draggable={false}
        >
          {issue.title}
        </Link>
      </p>
      <Box className={classes['cardFoot']}>
        <TypeIcon type={issue.type} />
        <PriorityMark priority={issue.priority} />
        <PointsBadge points={issue.points} />
        {issue.assignee !== null && (
          <span
            className={classes['avatar']}
            role="img"
            aria-label={t('board.card.assignee', { name: issue.assignee.displayName })}
            title={issue.assignee.displayName}
          >
            <UserAvatar
              name={issue.assignee.displayName}
              application={issue.assignee.kind === 'service_account'}
            />
          </span>
        )}
      </Box>
      {issue.subtaskCount > 0 && (
        <Box
          className={classes['cardSubtasks']}
          title={t('board.card.subtasks', { done: issue.subtaskDone, total: issue.subtaskCount })}
        >
          <progress
            className={classes['cardProgress']}
            max={issue.subtaskCount}
            value={issue.subtaskDone}
            aria-label={t('board.card.subtasks', {
              done: issue.subtaskDone,
              total: issue.subtaskCount,
            })}
          />
          <span>{`${issue.subtaskDone}/${issue.subtaskCount}`}</span>
        </Box>
      )}
      {pending && <span className="jl-sr-only">{t('board.card.pending')}</span>}
    </>
  )
}

export const CardBody = memo(CardBodyView)
