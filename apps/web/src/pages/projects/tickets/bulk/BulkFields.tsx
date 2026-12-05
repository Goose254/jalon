// -- Imports bibliothèques --
import type { ChangeEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { ISSUE_PRIORITIES } from '@jalon/shared'

// -- Imports internes --
import { CheckField } from '@/components/ui/atoms/fields/CheckField'
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { AssigneePicker } from '@/components/ui/molecules/pickers/AssigneePicker'
import { useEpicsQuery } from '@/hooks/issues/useEpicsQuery'
import { useSelfAssignee } from '@/hooks/issues/useSelfAssignee'
import type { BulkFieldsProps } from '@/pages/projects/tickets/bulk/bulk.types'
import { usePlanningChoices } from '@/pages/projects/tickets/shared/usePlanningChoices'
import type { IssueStatus } from '@/types/issues/definitions.types'
import type { Issue, UserRef } from '@/types/issues/issues.types'

/** Les saisies propres à chaque action : un choix de liste, des étiquettes, ou seulement un rappel. */
export const BulkFields = ({
  project,
  scope,
  kind,
  form,
  onChange,
}: BulkFieldsProps): ReactElement | null => {
  const { t } = useTranslation('tickets')
  const choices = usePlanningChoices({
    project,
    currentVersion: null,
    currentSprint: null,
    canSprint: project.permissions.includes('sprint.manage'),
    isEpic: false,
  })
  const epics = useEpicsQuery(project.id, scope.workflow?.types ?? [], kind === 'epic')
  // Plusieurs tickets à la fois : la personne connectée est proposée dès qu'elle est désignable.
  const self = useSelfAssignee(project.permissions, null)
  const choose = (label: string, options: SelectOption[]): ReactElement => (
    <SelectField
      label={label}
      options={options}
      value={form.value}
      onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
        onChange({ ...form, value: event.currentTarget.value })
      }
    />
  )
  const none: SelectOption = { value: '', label: t('bulk.none') }

  switch (kind) {
    case 'status':
      return (
        <>
          {choose(t('bulk.status'), [
            { value: '', label: t('bulk.none') },
            ...(scope.workflow?.statuses ?? []).map((status: IssueStatus): SelectOption => ({
              value: status.id,
              label: status.name,
            })),
          ])}
          <CheckField
            label={t('bulk.confirmSubtasks')}
            checked={form.confirmSubtasks}
            onChange={(checked: boolean): void => onChange({ ...form, confirmSubtasks: checked })}
          />
        </>
      )
    case 'assignee':
      return (
        <AssigneePicker
          projectId={project.id}
          label={t('bulk.assignee')}
          value={form.value === '' ? null : form.value}
          self={self.person}
          unassignedLabel={t('bulk.none')}
          onChange={(person: UserRef | null): void =>
            onChange({ ...form, value: person?.id ?? '' })
          }
        />
      )
    case 'priority':
      return choose(t('bulk.priority'), [
        none,
        ...ISSUE_PRIORITIES.map((priority: (typeof ISSUE_PRIORITIES)[number]): SelectOption => ({
          value: priority,
          label: t(`priority.${priority}`),
        })),
      ])
    case 'sprint':
      return choose(t('bulk.sprint'), choices.sprints ?? [none])
    case 'version':
      return choose(t('bulk.version'), choices.versions)
    case 'epic':
      return choose(t('bulk.epic'), [
        none,
        ...(epics.data ?? []).map((epic: Issue): SelectOption => ({
          value: epic.id,
          label: `${epic.key} ${epic.title}`,
        })),
      ])
    case 'labels':
      return (
        <>
          <TextField
            label={t('bulk.labelsAdd')}
            hint={t('bulk.labelsHint')}
            autoComplete="off"
            value={form.add}
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              onChange({ ...form, add: event.currentTarget.value })
            }
          />
          <TextField
            label={t('bulk.labelsRemove')}
            hint={t('bulk.labelsHint')}
            autoComplete="off"
            value={form.remove}
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              onChange({ ...form, remove: event.currentTarget.value })
            }
          />
        </>
      )
    case 'delete':
      return <p>{t('bulk.deleteText')}</p>
    case 'archive':
      return <p>{t('bulk.archiveText')}</p>
    case 'restore':
      return <p>{t('bulk.restoreText')}</p>
    case 'watch':
      return <p>{t('bulk.watchText')}</p>
    case 'unwatch':
      return <p>{t('bulk.unwatchText')}</p>
  }
}
