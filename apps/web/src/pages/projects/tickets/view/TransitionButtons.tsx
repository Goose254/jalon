// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { useTransitionsQuery } from '@/hooks/issues/useIssueQueries'
import classes from '@/pages/projects/tickets/view/View.module.css'
import type { TicketSectionProps } from '@/pages/projects/tickets/view/view.types'
import type { Transition } from '@/types/issues/issues.types'

/** Mouvements que la personne peut faire maintenant, un bouton chacun ; le serveur n'en liste que les permis. */
export const TransitionButtons = ({ context }: TicketSectionProps): ReactElement | null => {
  const { t } = useTranslation('tickets')
  const { project, issue, editing } = context
  const transitions = useTransitionsQuery(project.id, issue.number, issue.version)
  const list: Transition[] = transitions.data ?? []
  if (list.length === 0) {
    return null
  }

  return (
    <Box
      className={classes['transitions']}
      role="group"
      aria-label={t('view.transitions.label')}
    >
      {list.map((transition: Transition): ReactElement => (
        <SecondaryButton
          key={transition.id}
          size="sm"
          disabled={editing.saving}
          title={t('view.transitions.to', { status: transition.toStatus.name })}
          onClick={(): void => void editing.move(transition.id)}
        >
          {transition.name}
        </SecondaryButton>
      ))}
    </Box>
  )
}
