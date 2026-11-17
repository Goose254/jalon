// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { useTransitionsQuery } from '@/hooks/issues/useIssueQueries'
import { StatusPill } from '@/pages/projects/tickets/shared/StatusPill'
import { SelectRow } from '@/pages/projects/tickets/view/side/SelectRow'
import type { TicketSectionProps } from '@/pages/projects/tickets/view/view.types'
import type { Transition } from '@/types/issues/issues.types'

/** Statut : modifiable par les mouvements que la personne peut faire, jamais par un statut quelconque. */
export const StatusRow = ({ context }: TicketSectionProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const { project, issue, editing } = context
  const transitions = useTransitionsQuery(project.id, issue.number, issue.version)
  const list: Transition[] = transitions.data ?? []
  const options: SelectOption[] = [
    { value: '', label: issue.status.name },
    ...list.map((transition: Transition): SelectOption => ({
      value: transition.id,
      label: `${transition.name} (${transition.toStatus.name})`,
    })),
  ]

  return (
    <SelectRow
      label={t('fields.status')}
      editLabel={t('view.editField', { field: t('fields.status') })}
      editable={list.length > 0}
      display={<StatusPill status={issue.status} />}
      options={options}
      value=""
      saving={editing.saving}
      onSave={(transitionId: string): Promise<boolean> =>
        transitionId === '' ? Promise.resolve(true) : editing.move(transitionId)
      }
    />
  )
}
