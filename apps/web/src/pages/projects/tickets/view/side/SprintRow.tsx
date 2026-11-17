// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import classes from '@/pages/projects/tickets/shared/Tickets.module.css'
import { usePlanningChoices } from '@/pages/projects/tickets/shared/usePlanningChoices'
import { SelectRow } from '@/pages/projects/tickets/view/side/SelectRow'
import type { TicketSectionProps } from '@/pages/projects/tickets/view/view.types'

/**
 * Sprint : seulement dans un projet à sprints, jamais pour un epic. Le choix (sprints actifs et planifiés) n'est
 * ouvert qu'à qui gère les sprints ; les autres lisent le sprint actuel.
 */
export const SprintRow = ({ context }: TicketSectionProps): ReactElement | null => {
  const { t } = useTranslation('tickets')
  const { project, issue, editing } = context
  const canSprint: boolean = project.permissions.includes('sprint.manage')
  const choices = usePlanningChoices({
    project,
    currentVersion: issue.fixVersion,
    currentSprint: issue.sprint,
    canSprint,
    isEpic: issue.type.isEpic,
  })
  const label: string = t('fields.sprint')

  if (!project.sprintsEnabled || issue.type.isEpic) {
    return null
  }

  return (
    <SelectRow
      label={label}
      editLabel={t('view.editField', { field: label })}
      editable={choices.sprints !== null}
      display={
        issue.sprint === null ? (
          <span className={classes['muted']}>{t('fields.noSprint')}</span>
        ) : (
          issue.sprint.name
        )
      }
      options={choices.sprints ?? []}
      value={issue.sprint?.id ?? ''}
      saving={editing.saving}
      onSave={(value: string): Promise<boolean> =>
        editing.patch({ sprintId: value === '' ? null : value })
      }
    />
  )
}
