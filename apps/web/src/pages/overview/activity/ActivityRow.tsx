// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

// -- Imports internes --
import { UserAvatar } from '@/components/ui/atoms/feedback/UserAvatar'
import classes from '@/pages/overview/activity/Activity.module.css'
import type { ActivityRowProps } from '@/pages/overview/activity/activity.types'
import { projectDocumentsPath, ticketPath } from '@/router/constants'
import { formatRelative } from '@/utils/date.utils'

/**
 * Une ligne du flux : qui, ce qu'il a fait, sur quoi (un lien vers le ticket ou la page), le détail et, pour un
 * commentaire, une ligne d'extrait. Un événement sans auteur (une version livrée, un sprint) s'écrit sans sujet.
 */
export const ActivityRow = ({ event, withProject }: ActivityRowProps): ReactElement => {
  const { t } = useTranslation('overview')
  const { issue, page, project, detail } = event
  const subject: string = event.actor?.displayName ?? ''
  const target: ReactElement | null =
    issue !== null ? (
      <Link to={ticketPath(project.id, issue.number)}>{`${issue.key} ${issue.title}`}</Link>
    ) : page !== null ? (
      <Link to={projectDocumentsPath(project.id, page.id)}>{page.title}</Link>
    ) : null
  const tail: string =
    event.kind === 'status_changed'
      ? t('activity.detail.status', { from: detail.from ?? '', to: detail.to ?? '' })
      : event.kind === 'assigned'
        ? detail.to === null
          ? t('activity.detail.unassigned')
          : t('activity.detail.assignedTo', { name: detail.to })
        : ''

  return (
    <li className={classes['row']}>
      <span className={classes['sentence']}>
        {withProject && <span className={classes['project']}>{project.key}</span>}
        {event.actor !== null && (
          <UserAvatar
            size="sm"
            person={event.actor}
          />
        )}
        {subject !== '' && <strong> {subject} </strong>}
        {t(`activity.kinds.${event.kind}`, { name: detail.name ?? '' })} {target}
        {tail !== '' && <span className={classes['detail']}> {tail}</span>}
      </span>
      <time
        className={classes['when']}
        dateTime={event.at}
      >
        {formatRelative(event.at)}
      </time>
      {detail.excerpt !== null && detail.excerpt !== '' && (
        <p className={classes['excerpt']}>{detail.excerpt}</p>
      )}
    </li>
  )
}
