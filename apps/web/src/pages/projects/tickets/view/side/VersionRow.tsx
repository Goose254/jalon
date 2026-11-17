// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

// -- Imports internes --
import classes from '@/pages/projects/tickets/shared/Tickets.module.css'
import { usePlanningChoices } from '@/pages/projects/tickets/shared/usePlanningChoices'
import viewClasses from '@/pages/projects/tickets/view/View.module.css'
import { SelectRow } from '@/pages/projects/tickets/view/side/SelectRow'
import type { TicketSectionProps } from '@/pages/projects/tickets/view/view.types'
import { versionPath } from '@/router/constants'

/** Version corrigée : un choix parmi les versions à venir du projet, plus la version actuelle si elle est publiée. */
export const VersionRow = ({ context }: TicketSectionProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const { project, issue, access, editing } = context
  const choices = usePlanningChoices({
    project,
    currentVersion: issue.fixVersion,
    currentSprint: issue.sprint,
    canSprint: false,
    isEpic: issue.type.isEpic,
  })
  const label: string = t('fields.version')

  return (
    <SelectRow
      label={label}
      editLabel={t('view.editField', { field: label })}
      editable={access.edit}
      display={
        issue.fixVersion === null ? (
          <span className={classes['muted']}>{t('fields.noVersion')}</span>
        ) : (
          <Link
            to={versionPath(project.id, issue.fixVersion.id)}
            className={viewClasses['parentLink']}
          >
            {issue.fixVersion.name}
          </Link>
        )
      }
      options={choices.versions}
      value={issue.fixVersion?.id ?? ''}
      saving={editing.saving}
      onSave={(value: string): Promise<boolean> =>
        editing.patch({ fixVersionId: value === '' ? null : value })
      }
    />
  )
}
