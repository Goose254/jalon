// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { ISSUE_PRIORITIES, type IssuePriority } from '@jalon/shared'

// -- Imports internes --
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { PriorityMark } from '@/pages/projects/tickets/shared/PriorityMark'
import { SelectRow } from '@/pages/projects/tickets/view/side/SelectRow'
import type { TicketSectionProps } from '@/pages/projects/tickets/view/view.types'

/** Priorité : de très basse à très haute. */
export const PriorityRow = ({ context }: TicketSectionProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const { issue, access, editing } = context

  return (
    <SelectRow
      label={t('fields.priority')}
      editLabel={t('view.editField', { field: t('fields.priority') })}
      editable={access.edit}
      display={<PriorityMark priority={issue.priority} />}
      options={ISSUE_PRIORITIES.map((priority: IssuePriority): SelectOption => ({
        value: priority,
        label: t(`priority.${priority}`),
      }))}
      value={issue.priority}
      saving={editing.saving}
      onSave={(value: string): Promise<boolean> =>
        editing.patch({ priority: value as IssuePriority })
      }
    />
  )
}
