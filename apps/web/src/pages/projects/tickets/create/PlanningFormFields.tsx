// -- Imports bibliothèques --
import type { ChangeEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import classes from '@/pages/projects/tickets/create/Create.module.css'
import type {
  PlanningChoices,
  PlanningFormFieldsProps,
} from '@/pages/projects/tickets/shared/planning.types'
import { usePlanningChoices } from '@/pages/projects/tickets/shared/usePlanningChoices'

/** Planification d'un ticket à sa création : points, version et, dans un projet à sprints, sprint pour qui les gère. */
export const PlanningFormFields = ({
  project,
  isEpic,
  points,
  fixVersionId,
  sprintId,
  error,
  onChange,
}: PlanningFormFieldsProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const choices: PlanningChoices = usePlanningChoices({
    project,
    currentVersion: null,
    currentSprint: null,
    canSprint: project.permissions.includes('sprint.manage'),
    isEpic,
  })

  return (
    <Box className={classes['pair']}>
      <TextField
        inputMode="decimal"
        autoComplete="off"
        label={t('fields.points')}
        hint={t('fields.pointsHint')}
        value={points}
        error={error}
        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
          onChange({ points: event.currentTarget.value })
        }
      />
      <SelectField
        label={t('fields.version')}
        options={choices.versions}
        value={fixVersionId}
        onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
          onChange({ fixVersionId: event.currentTarget.value })
        }
      />
      {choices.sprints !== null && (
        <SelectField
          label={t('fields.sprint')}
          options={choices.sprints}
          value={sprintId}
          onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
            onChange({ sprintId: event.currentTarget.value })
          }
        />
      )}
    </Box>
  )
}
