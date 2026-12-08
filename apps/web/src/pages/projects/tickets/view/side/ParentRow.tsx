// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

// -- Imports internes --
import { EpicBadge } from '@/components/ui/atoms/feedback/EpicBadge'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { useEpicsQuery } from '@/hooks/issues/useEpicsQuery'
import classes from '@/pages/projects/tickets/shared/Tickets.module.css'
import viewClasses from '@/pages/projects/tickets/view/View.module.css'
import { SelectRow } from '@/pages/projects/tickets/view/side/SelectRow'
import type { TicketSectionProps } from '@/pages/projects/tickets/view/view.types'
import { ticketPath } from '@/router/constants'
import type { Issue } from '@/types/issues/issues.types'

/** Epic parent : sans objet pour un epic, qui compte plutôt ses enfants. */
export const ParentRow = ({ context }: TicketSectionProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const { project, issue, access, editing, workflow } = context
  const epics = useEpicsQuery(project.id, workflow.types)
  const label: string = t('fields.parent')

  if (issue.type.isEpic) {
    return (
      <>
        <dt className={viewClasses['fieldLabel']}>{t('fields.children')}</dt>
        <dd className={viewClasses['fieldValue']}>
          {t('fields.childCount', { count: issue.childCount })}
        </dd>
      </>
    )
  }

  if (issue.type.isSubtask) {
    return (
      <>
        <dt className={viewClasses['fieldLabel']}>{t('subtasks.parent')}</dt>
        <dd className={viewClasses['fieldValue']}>
          {issue.parent === null ? (
            <span className={classes['muted']}>{t('fields.noParent')}</span>
          ) : (
            <Link
              to={ticketPath(project.id, issue.parent.number)}
              className={viewClasses['parentLink']}
            >
              <span className={classes['keyText']}>{issue.parent.key}</span> {issue.parent.title}
            </Link>
          )}
        </dd>
      </>
    )
  }

  const options: SelectOption[] = [
    { value: '', label: t('fields.noParent') },
    ...(epics.data ?? []).map((epic: Issue): SelectOption => ({
      value: epic.id,
      label: `${epic.key} ${epic.title}`,
    })),
  ]

  return (
    <SelectRow
      label={label}
      editLabel={t('view.editField', { field: label })}
      editable={access.edit && options.length > 1}
      display={
        issue.parent === null ? (
          <span className={classes['muted']}>{t('fields.noParent')}</span>
        ) : (
          <span className={viewClasses['parentEpic']}>
            <span className={classes['keyText']}>{issue.parent.key}</span>
            <EpicBadge
              color={issue.parent.epicColor}
              title={`${issue.parent.key} ${issue.parent.title}`}
            >
              <Link to={ticketPath(project.id, issue.parent.number)}>{issue.parent.title}</Link>
            </EpicBadge>
          </span>
        )
      }
      options={options}
      value={issue.parent?.id ?? ''}
      saving={editing.saving}
      onSave={(value: string): Promise<boolean> =>
        editing.patch({ parentId: value === '' ? null : value })
      }
    />
  )
}
