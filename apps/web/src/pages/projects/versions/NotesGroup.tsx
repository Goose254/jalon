// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { PointsBadge } from '@/pages/projects/tickets/shared/PointsBadge'
import { StatusPill } from '@/pages/projects/tickets/shared/StatusPill'
import { TypeIcon } from '@/pages/projects/tickets/shared/TypeIcon'
import classes from '@/pages/projects/versions/Versions.module.css'
import type { NotesGroupProps } from '@/pages/projects/versions/versions.types'
import { ticketPath } from '@/router/constants'
import type { SummaryIssue } from '@/types/releases/releases.types'

/** Tickets d'un type dans les notes de version : un titre, puis une ligne par ticket avec sa clé, son titre et son statut. */
export const NotesGroup = ({ projectId, group }: NotesGroupProps): ReactElement => {
  const { t } = useTranslation('releases')

  return (
    <Box
      component="section"
      className={classes['notesGroup']}
      aria-label={t('versions.notes.list', { type: group.type.name })}
    >
      <SectionTitle
        level={4}
        className={classes['notesType']}
      >
        <TypeIcon
          type={group.type}
          showName
        />
        <span className={classes['notesCount']}>
          {t('versions.notes.groupCount', { count: group.total })}
        </span>
      </SectionTitle>
      <ul className={classes['notesList']}>
        {group.issues.map((issue: SummaryIssue): ReactElement => (
          <li key={issue.id}>
            <span className={classes['key']}>{issue.key}</span>
            <Link
              to={ticketPath(projectId, issue.number)}
              className={`${classes['nameLink']} ${classes['notesTitle']}`}
            >
              {issue.title}
            </Link>
            <StatusPill status={issue.status} />
            <PointsBadge points={issue.points} />
          </li>
        ))}
      </ul>
      {group.beyond > 0 && (
        <p className={classes['note']}>{t('versions.notes.beyond', { count: group.beyond })}</p>
      )}
    </Box>
  )
}
