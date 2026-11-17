// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Box } from '@mantine/core'

// -- Imports internes --
import { StatusPill } from '@/pages/projects/tickets/shared/StatusPill'
import classes from '@/pages/projects/tickets/shared/Tickets.module.css'
import { TypeIcon } from '@/pages/projects/tickets/shared/TypeIcon'
import { TicketMenu } from '@/pages/projects/tickets/view/TicketMenu'
import { TitleEditor } from '@/pages/projects/tickets/view/TitleEditor'
import { TransitionButtons } from '@/pages/projects/tickets/view/TransitionButtons'
import viewClasses from '@/pages/projects/tickets/view/View.module.css'
import { WatchButton } from '@/pages/projects/tickets/view/WatchButton'
import type { TicketSectionProps } from '@/pages/projects/tickets/view/view.types'

/** En-tête du ticket : clé et type, titre, puis le statut, les mouvements possibles, le suivi et le menu. */
export const TicketHeader = ({ context }: TicketSectionProps): ReactElement => {
  const { issue } = context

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
      </Box>
      <TitleEditor context={context} />
      <Box className={viewClasses['actions']}>
        <StatusPill status={issue.status} />
        <TransitionButtons context={context} />
        <Box className={viewClasses['grow']} />
        <WatchButton context={context} />
        <TicketMenu context={context} />
      </Box>
    </Box>
  )
}
