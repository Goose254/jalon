// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { useFieldsQuery, useWorkflowQuery } from '@/hooks/issues/useProjectDefinitions'
import { useProjectPeople } from '@/hooks/issues/useProjectPeople'
import { GuestShareBar } from '@/pages/guests/GuestShareBar'
import { ProjectFailure } from '@/pages/projects/shared/ProjectFailure'
import { TicketError } from '@/pages/projects/tickets/shared/TicketError'
import { issueAccess } from '@/pages/projects/tickets/shared/access.utils'
import { ArchivedBanner } from '@/pages/projects/tickets/view/ArchivedBanner'
import { CitedPagesSection } from '@/pages/projects/tickets/view/CitedPagesSection'
import { DescriptionSection } from '@/pages/projects/tickets/view/DescriptionSection'
import { EpicChildrenSection } from '@/pages/projects/tickets/view/EpicChildrenSection'
import { StaleBanner } from '@/pages/projects/tickets/view/StaleBanner'
import { TicketHeader } from '@/pages/projects/tickets/view/TicketHeader'
import { TicketTabs } from '@/pages/projects/tickets/view/TicketTabs'
import classes from '@/pages/projects/tickets/view/View.module.css'
import { TicketSide } from '@/pages/projects/tickets/view/side/TicketSide'
import { SubtasksSection } from '@/pages/projects/tickets/view/subtasks/SubtasksSection'
import { useIssueEditing } from '@/pages/projects/tickets/view/useIssueEditing'
import type { TicketViewProps } from '@/pages/projects/tickets/view/view.types'
import { projectPath } from '@/router/constants'
import { useAuthStore } from '@/store/useAuthStore'
import type { AuthState } from '@/types/auth/auth.types'

/**
 * Fiche d'un ticket : le titre et la description en colonne principale, les champs en colonne latérale.
 * Les définitions du projet (types, statuts, champs) se chargent d'abord ; le reste de l'écran en dépend.
 */
export const TicketView = ({ project, issue }: TicketViewProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const userId: string = useAuthStore((state: AuthState): string => state.user?.id ?? '')
  const workflow = useWorkflowQuery(project.id)
  const fields = useFieldsQuery(project.id)
  const { people } = useProjectPeople(project.id)
  const editing = useIssueEditing(project.id, issue)

  if (workflow.isError || fields.isError) {
    return (
      <ProjectFailure
        error={(workflow.error ?? fields.error) as Error}
        onRetry={(): void => {
          void workflow.refetch()
          void fields.refetch()
        }}
      />
    )
  }
  if (workflow.data === undefined || fields.data === undefined) {
    return <LoadingState variant="page" />
  }

  const context = {
    project,
    issue,
    editing,
    workflow: workflow.data,
    fields: fields.data,
    people,
    access: issueAccess(project.permissions, issue, userId),
  }

  return (
    <Box className={classes['view']}>
      <Link
        to={projectPath(project.id)}
        className={classes['back']}
      >
        <Icon name="chevR" />
        {t('view.back', { key: project.key })}
      </Link>
      <span
        className="jl-sr-only"
        role="status"
      >
        {editing.announcement}
      </span>
      {issue.archivedAt !== null && <ArchivedBanner context={context} />}
      {editing.stale && <StaleBanner onDismiss={editing.dismissStale} />}
      {editing.error !== null && <TicketError error={editing.error} />}
      <TicketHeader context={context} />
      <GuestShareBar target={{ kind: 'ticket', projectId: project.id, number: issue.number }} />
      <Box className={classes['layout']}>
        <Box className={classes['main']}>
          <DescriptionSection context={context} />
          <CitedPagesSection context={context} />
          {issue.type.isEpic && <EpicChildrenSection context={context} />}
          <SubtasksSection context={context} />
          <TicketTabs context={context} />
        </Box>
        <TicketSide context={context} />
      </Box>
    </Box>
  )
}
