// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { TypeIcon } from '@/pages/projects/tickets/shared/TypeIcon'
import { SelectRow } from '@/pages/projects/tickets/view/side/SelectRow'
import type { TicketSectionProps } from '@/pages/projects/tickets/view/view.types'
import type { IssueType } from '@/types/issues/definitions.types'

/** Type : un changement peut être refusé (champs obligatoires du nouveau type, enfants d'un epic). */
export const TypeRow = ({ context }: TicketSectionProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const { issue, access, editing, workflow } = context

  return (
    <SelectRow
      label={t('fields.type')}
      editLabel={t('view.editField', { field: t('fields.type') })}
      editable={access.edit}
      display={
        <TypeIcon
          type={issue.type}
          showName
        />
      }
      options={workflow.types.map((type: IssueType): SelectOption => ({
        value: type.id,
        label: type.name,
      }))}
      value={issue.type.id}
      saving={editing.saving}
      onSave={(value: string): Promise<boolean> => editing.patch({ typeId: value })}
    />
  )
}
