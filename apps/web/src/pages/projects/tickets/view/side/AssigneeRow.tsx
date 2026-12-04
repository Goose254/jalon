// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { useSelfAssignee } from '@/hooks/issues/useSelfAssignee'
import { PersonLabel } from '@/pages/projects/tickets/shared/PersonLabel'
import { SelectRow } from '@/pages/projects/tickets/view/side/SelectRow'
import { useAssignShortcut } from '@/pages/projects/tickets/view/side/useAssignShortcut'
import type { TicketSectionProps } from '@/pages/projects/tickets/view/view.types'
import type { UserRef } from '@/types/issues/issues.types'

/**
 * Responsable : choisi parmi les membres du projet ; « non assigné » le retire. La personne connectée, quand elle est
 * désignable, s'assigne en un clic (« M'assigner »), par l'option épinglée en tête de liste ou par la touche `i`.
 */
export const AssigneeRow = ({ context }: TicketSectionProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const { issue, access, editing, people } = context
  const current: UserRef | null = issue.assignee
  const self = useSelfAssignee(people, current?.id ?? null)
  const selfId: string | null = access.assign ? (self.person?.id ?? null) : null
  const assignSelf: (() => void) | null =
    selfId === null || editing.saving
      ? null
      : (): void => void editing.patch({ assigneeId: selfId })
  useAssignShortcut(assignSelf)
  // Un responsable qui n'est plus membre reste dans la liste, pour que la valeur s'affiche.
  const known: boolean =
    current === null || people.some((person: UserRef): boolean => person.id === current.id)
  const options: SelectOption[] = [
    ...self.options,
    { value: '', label: t('fields.unassigned') },
    ...(known || current === null ? [] : [{ value: current.id, label: current.displayName }]),
    ...people.map((person: UserRef): SelectOption => ({
      value: person.id,
      label: person.displayName,
    })),
  ]

  return (
    <SelectRow
      label={t('fields.assignee')}
      editLabel={t('view.editField', { field: t('fields.assignee') })}
      editable={access.assign}
      display={<PersonLabel person={current} />}
      options={options}
      value={current?.id ?? ''}
      saving={editing.saving}
      onSave={(value: string): Promise<boolean> =>
        editing.patch({ assigneeId: value === '' ? null : value })
      }
      action={
        selfId === null
          ? undefined
          : {
              label: t('fields.assignToMe'),
              disabled: editing.saving,
              onClick: (): void => assignSelf?.(),
            }
      }
    />
  )
}
