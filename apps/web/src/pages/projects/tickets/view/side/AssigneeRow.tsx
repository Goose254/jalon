// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { usePageShortcut } from '@/components/ui/organisms/command/usePageShortcut'
import { useSelfAssignee } from '@/hooks/issues/useSelfAssignee'
import { PersonLabel } from '@/pages/projects/tickets/shared/PersonLabel'
import { AssigneeEditor } from '@/pages/projects/tickets/view/side/AssigneeEditor'
import { FieldRow } from '@/pages/projects/tickets/view/side/FieldRow'
import type { TicketSectionProps } from '@/pages/projects/tickets/view/view.types'
import type { UserRef } from '@/types/issues/issues.types'

/**
 * Responsable : choisi en cherchant parmi les personnes désignables du projet ; « non assigné » le retire. La personne
 * connectée, quand elle est désignable, s'assigne en un clic (« M'assigner »), par l'option épinglée en tête de liste
 * ou par la touche `i`.
 */
export const AssigneeRow = ({ context }: TicketSectionProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const { project, issue, access, editing } = context
  const current: UserRef | null = issue.assignee
  const self = useSelfAssignee(project.permissions, current?.id ?? null)
  const selfId: string | null = access.assign ? (self.person?.id ?? null) : null
  const assignSelf: (() => void) | null =
    selfId === null || editing.saving
      ? null
      : (): void => void editing.patch({ assigneeId: selfId })
  usePageShortcut('i', assignSelf)

  return (
    <FieldRow
      label={t('fields.assignee')}
      editLabel={t('view.editField', { field: t('fields.assignee') })}
      editable={access.assign}
      display={<PersonLabel person={current} />}
      action={
        selfId === null
          ? undefined
          : {
              label: t('fields.assignToMe'),
              disabled: editing.saving,
              onClick: (): void => assignSelf?.(),
            }
      }
      renderEditor={(close: () => void): ReactElement => (
        <AssigneeEditor
          projectId={project.id}
          label={t('fields.assignee')}
          current={current}
          self={access.assign ? self.person : null}
          saving={editing.saving}
          onSave={(assigneeId: string | null): Promise<boolean> => editing.patch({ assigneeId })}
          close={close}
        />
      )}
    />
  )
}
