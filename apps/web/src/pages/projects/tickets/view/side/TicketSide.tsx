// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { PersonLabel } from '@/pages/projects/tickets/shared/PersonLabel'
import { applicableFields } from '@/pages/projects/tickets/shared/custom.utils'
import classes from '@/pages/projects/tickets/view/View.module.css'
import { AssigneeRow } from '@/pages/projects/tickets/view/side/AssigneeRow'
import { CustomFieldRow } from '@/pages/projects/tickets/view/side/CustomFieldRow'
import { DueDateRow } from '@/pages/projects/tickets/view/side/DueDateRow'
import { EpicColorRow } from '@/pages/projects/tickets/view/side/EpicColorRow'
import { LabelsRow } from '@/pages/projects/tickets/view/side/LabelsRow'
import { ParentRow } from '@/pages/projects/tickets/view/side/ParentRow'
import { PointsRow } from '@/pages/projects/tickets/view/side/PointsRow'
import { PriorityRow } from '@/pages/projects/tickets/view/side/PriorityRow'
import { SprintRow } from '@/pages/projects/tickets/view/side/SprintRow'
import { StartDateRow } from '@/pages/projects/tickets/view/side/StartDateRow'
import { StatusRow } from '@/pages/projects/tickets/view/side/StatusRow'
import { TypeRow } from '@/pages/projects/tickets/view/side/TypeRow'
import { VersionRow } from '@/pages/projects/tickets/view/side/VersionRow'
import { TimeSide } from '@/pages/projects/tickets/view/time/TimeSide'
import type { TicketSectionProps } from '@/pages/projects/tickets/view/view.types'
import type { FieldDefinition } from '@/types/issues/definitions.types'
import { formatDateTime, formatRelative } from '@/utils/date.utils'

/**
 * Colonne latérale : les champs du ticket, modifiables sur place pour qui le peut, le temps quand le projet le suit,
 * puis les champs du type et les dates.
 */
export const TicketSide = ({ context }: TicketSectionProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const { issue, fields } = context
  const custom: FieldDefinition[] = applicableFields(fields, issue.type.id)

  return (
    <Box
      component="aside"
      className={classes['side']}
      aria-label={t('side.label')}
    >
      <dl className={classes['fields']}>
        <StatusRow context={context} />
        <AssigneeRow context={context} />
        <dt className={classes['fieldLabel']}>{t('fields.reporter')}</dt>
        <dd className={classes['fieldValue']}>
          <PersonLabel
            person={issue.reporter}
            emptyText={t('fields.unknownReporter')}
          />
        </dd>
        <PriorityRow context={context} />
        <TypeRow context={context} />
        <ParentRow context={context} />
        {issue.type.isEpic && <EpicColorRow context={context} />}
        {issue.type.isEpic && <StartDateRow context={context} />}
        <DueDateRow context={context} />
        <PointsRow context={context} />
        {context.project.timeTrackingEnabled && <TimeSide context={context} />}
        <VersionRow context={context} />
        <SprintRow context={context} />
        <LabelsRow context={context} />
      </dl>
      {custom.length > 0 && (
        <>
          <SectionTitle
            level={3}
            className={classes['sideTitle']}
          >
            {t('side.custom')}
          </SectionTitle>
          <dl className={classes['fields']}>
            {custom.map((field: FieldDefinition): ReactElement => (
              <CustomFieldRow
                key={field.id}
                field={field}
                context={context}
              />
            ))}
          </dl>
        </>
      )}
      <dl className={`${classes['fields']} ${classes['dates']}`}>
        <dt className={classes['fieldLabel']}>{t('side.created')}</dt>
        <dd className={classes['fieldValue']}>
          <time
            dateTime={issue.createdAt}
            title={formatDateTime(issue.createdAt)}
          >
            {formatRelative(issue.createdAt)}
          </time>
        </dd>
        <dt className={classes['fieldLabel']}>{t('side.updated')}</dt>
        <dd className={classes['fieldValue']}>
          <time
            dateTime={issue.updatedAt}
            title={formatDateTime(issue.updatedAt)}
          >
            {formatRelative(issue.updatedAt)}
          </time>
        </dd>
      </dl>
    </Box>
  )
}
