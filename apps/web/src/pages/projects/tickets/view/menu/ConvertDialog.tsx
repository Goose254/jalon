// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { parseIssueKey } from '@jalon/shared'

// -- Imports internes --
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import type { TicketDialogProps } from '@/pages/projects/tickets/view/menu/menu.types'
import { fetchIssueByKey } from '@/services/issues/issues.service'
import type { IssueType } from '@/types/issues/definitions.types'
import type { Issue } from '@/types/issues/issues.types'

/**
 * Convertit un ticket en sous-tâche (en choisissant son parent par sa clé) ou une sous-tâche en ticket ordinaire (en
 * choisissant son type). C'est une modification ordinaire du type et du parent : les mêmes règles s'appliquent.
 */
export const ConvertDialog = ({ context, opened, onClose }: TicketDialogProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const { project, issue, workflow, editing } = context
  const toSubtask: boolean = !issue.type.isSubtask
  const types: IssueType[] = workflow.types.filter(
    (type: IssueType): boolean => type.isSubtask === toSubtask && !type.isEpic,
  )
  const [typeId, setTypeId] = useState<string>(types[0]?.id ?? '')
  const [key, setKey] = useState<string>('')
  const [failed, setFailed] = useState<boolean>(false)
  const [busy, setBusy] = useState<boolean>(false)

  const submit = async (): Promise<void> => {
    setFailed(false)
    setBusy(true)
    let parentId: string | null = null
    if (toSubtask) {
      try {
        const parent: Issue = await fetchIssueByKey(key.trim().toUpperCase())
        if (parent.projectId !== project.id) {
          throw new Error('project')
        }
        parentId = parent.id
      } catch {
        setFailed(true)
        setBusy(false)

        return
      }
    }
    const done: boolean = await editing.patch({ typeId, parentId })
    setBusy(false)
    if (done) {
      onClose()
    }
  }

  return (
    <ConfirmDialog
      opened={opened}
      title={t(toSubtask ? 'convert.toSubtaskTitle' : 'convert.toTicketTitle', { key: issue.key })}
      confirmLabel={t('convert.submit')}
      loading={busy}
      confirmDisabled={
        typeId === '' || (toSubtask && parseIssueKey(key.trim().toUpperCase()) === null)
      }
      onCancel={onClose}
      onConfirm={(): void => void submit()}
    >
      {toSubtask && (
        <TextField
          label={t('convert.parent')}
          hint={t('convert.parentHint')}
          autoComplete="off"
          data-autofocus
          value={key}
          error={failed ? t('convert.parentInvalid') : undefined}
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            setKey(event.currentTarget.value)
          }
        />
      )}
      <SelectField
        label={t('convert.type')}
        options={types.map((type: IssueType): SelectOption => ({
          value: type.id,
          label: type.name,
        }))}
        value={typeId}
        onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
          setTypeId(event.currentTarget.value)
        }
      />
      {editing.error !== null && <p role="alert">{t('errors.generic')}</p>}
    </ConfirmDialog>
  )
}
