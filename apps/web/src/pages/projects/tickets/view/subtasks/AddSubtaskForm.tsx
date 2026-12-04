// -- Imports bibliothèques --
import { useState, type ChangeEvent, type KeyboardEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { useCreateIssue } from '@/hooks/issues/useIssueMutations'
import { useSelfAssignee } from '@/hooks/issues/useSelfAssignee'
import { TicketError } from '@/pages/projects/tickets/shared/TicketError'
import classes from '@/pages/projects/tickets/view/View.module.css'
import type { AddSubtaskFormProps } from '@/pages/projects/tickets/view/subtasks/subtasks.types'
import type { IssueType } from '@/types/issues/definitions.types'
import type { Issue, UserRef } from '@/types/issues/issues.types'

/**
 * Ajout rapide d'une sous-tâche : un titre, un responsable facultatif. Entrée ajoute la sous-tâche et garde le focus
 * dans le champ, pour en saisir plusieurs à la suite.
 */
export const AddSubtaskForm = ({ context }: AddSubtaskFormProps): ReactElement | null => {
  const { t } = useTranslation('tickets')
  const { project, issue, workflow, people } = context
  const create = useCreateIssue(project.id)
  const types: IssueType[] = workflow.types.filter((type: IssueType): boolean => type.isSubtask)
  const [title, setTitle] = useState<string>('')
  const [assigneeId, setAssigneeId] = useState<string>('')
  const [typeId, setTypeId] = useState<string>('')
  const [added, setAdded] = useState<string>('')
  const self = useSelfAssignee(people, assigneeId === '' ? null : assigneeId)
  if (types.length === 0) {
    return null
  }

  const submit = (): void => {
    const trimmed: string = title.trim()
    if (trimmed === '' || create.isPending) {
      return
    }
    create.mutate(
      {
        typeId: typeId === '' ? (types[0] as IssueType).id : typeId,
        title: trimmed,
        parentId: issue.id,
        ...(assigneeId === '' ? {} : { assigneeId }),
      },
      {
        onSuccess: (created: Issue): void => {
          setTitle('')
          setAdded(t('subtasks.added', { key: created.key }))
        },
      },
    )
  }

  const assignees: SelectOption[] = [
    ...self.options,
    { value: '', label: t('subtasks.unassigned') },
    ...people.map((person: UserRef): SelectOption => ({
      value: person.id,
      label: person.displayName,
    })),
  ]

  return (
    <Box
      className={classes['addSubtask']}
      role="group"
      aria-label={t('subtasks.add')}
    >
      <TextField
        label={t('subtasks.titleLabel')}
        hint={t('subtasks.hint')}
        autoComplete="off"
        value={title}
        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
          setTitle(event.currentTarget.value)
        }
        onKeyDown={(event: KeyboardEvent<HTMLInputElement>): void => {
          if (event.key === 'Enter') {
            event.preventDefault()
            event.stopPropagation()
            submit()
          }
        }}
      />
      {types.length > 1 && (
        <SelectField
          label={t('subtasks.typeLabel')}
          options={types.map((type: IssueType): SelectOption => ({
            value: type.id,
            label: type.name,
          }))}
          value={typeId === '' ? (types[0] as IssueType).id : typeId}
          onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
            setTypeId(event.currentTarget.value)
          }
        />
      )}
      <SelectField
        label={t('subtasks.assigneeLabel')}
        options={assignees}
        value={assigneeId}
        onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
          setAssigneeId(event.currentTarget.value)
        }
      />
      <Box className="jl-field-row-end">
        <PrimaryButton
          size="sm"
          loading={create.isPending}
          disabled={title.trim() === ''}
          onClick={submit}
        >
          {t('subtasks.submit')}
        </PrimaryButton>
      </Box>
      <span
        className="jl-sr-only"
        role="status"
      >
        {added}
      </span>
      {create.isError && <TicketError error={create.error} />}
    </Box>
  )
}
