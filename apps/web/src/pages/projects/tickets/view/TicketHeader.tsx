// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { EpicBadge } from '@/components/ui/atoms/feedback/EpicBadge'
import { StatusPill } from '@/pages/projects/tickets/shared/StatusPill'
import classes from '@/pages/projects/tickets/shared/Tickets.module.css'
import { TypeIcon } from '@/pages/projects/tickets/shared/TypeIcon'
import { SubtasksConfirm } from '@/pages/projects/tickets/view/SubtasksConfirm'
import { TicketMenu } from '@/pages/projects/tickets/view/TicketMenu'
import { TitleEditor } from '@/pages/projects/tickets/view/TitleEditor'
import { TransitionButtons } from '@/pages/projects/tickets/view/TransitionButtons'
import viewClasses from '@/pages/projects/tickets/view/View.module.css'
import { WatchButton } from '@/pages/projects/tickets/view/WatchButton'
import type { TicketSectionProps } from '@/pages/projects/tickets/view/view.types'
import { ticketPath } from '@/router/constants'

/** En-tête du ticket : clé, type et epic parent, titre, puis le statut, les mouvements possibles, le suivi et le menu. */
export const TicketHeader = ({ context }: TicketSectionProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const { project, issue } = context

  return (
    <Box
      component="header"
      className={viewClasses['header']}
    >
      <Box className={viewClasses['eyebrow']}>
        <span className={classes['keyText']}>{issue.key}</span>
        <TypeIcon
          type={issue.type}
          showName
        />
        {issue.type.isSubtask && issue.parent !== null && (
          <span>
            {t('subtasks.parent')}{' '}
            <Link
              to={ticketPath(project.id, issue.parent.number)}
              className={viewClasses['parentLink']}
            >
              <span className={classes['keyText']}>{issue.parent.key}</span> {issue.parent.title}
            </Link>
          </span>
        )}
        {!issue.type.isSubtask && issue.parent !== null && (
          <span className={viewClasses['eyebrowEpic']}>
            <EpicBadge
              color={issue.parent.epicColor}
              title={`${issue.parent.key} ${issue.parent.title}`}
            >
              <Link to={ticketPath(project.id, issue.parent.number)}>{issue.parent.title}</Link>
            </EpicBadge>
          </span>
        )}
      </Box>
      <TitleEditor context={context} />
      <Box className={viewClasses['actions']}>
        <StatusPill status={issue.status} />
        <TransitionButtons context={context} />
        <Box className={viewClasses['grow']} />
        <WatchButton context={context} />
        <TicketMenu context={context} />
      </Box>
      <SubtasksConfirm context={context} />
    </Box>
  )
}
