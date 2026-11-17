// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement, type SyntheticEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { TextAreaField } from '@/components/ui/atoms/fields/TextAreaField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useSprintMutations } from '@/hooks/planning/useSprintMutations'
import classes from '@/pages/projects/backlog/Backlog.module.css'
import type { SprintFormDialogProps } from '@/pages/projects/backlog/sprints/sprints.types'
import { endsBeforeStart } from '@/pages/projects/backlog/sprints/sprints.utils'
import { PlanningError } from '@/pages/projects/planning/PlanningError'
import { PLANNING_TEXT_MAX, SPRINT_NAME_MAX } from '@/schemas/planning/sprints.schemas'
import { planningErrorKey } from '@/utils/planningError.utils'

/** Création d'un sprint, ou modification de son nom, de son objectif et de ses dates. */
export const SprintFormDialog = ({
  projectId,
  sprint,
  opened,
  onClose,
}: SprintFormDialogProps): ReactElement => {
  const { t } = useTranslation('planning')
  const { create, update } = useSprintMutations(projectId)
  const [name, setName] = useState<string>(sprint?.name ?? '')
  const [goal, setGoal] = useState<string>(sprint?.goal ?? '')
  const [start, setStart] = useState<string>(sprint?.startDate ?? '')
  const [end, setEnd] = useState<string>(sprint?.endDate ?? '')
  const [checked, setChecked] = useState<boolean>(false)
  const mutation = sprint === null ? create : update
  const nameMissing: boolean = name.trim() === ''
  const datesWrong: boolean = endsBeforeStart(start, end)
  const taken: boolean = mutation.isError && planningErrorKey(mutation.error) === 'name_taken'

  const close = (): void => {
    setName(sprint?.name ?? '')
    setGoal(sprint?.goal ?? '')
    setStart(sprint?.startDate ?? '')
    setEnd(sprint?.endDate ?? '')
    setChecked(false)
    create.reset()
    update.reset()
    onClose()
  }

  const submit = (): void => {
    if (mutation.isPending) {
      return
    }
    setChecked(true)
    if (nameMissing || datesWrong) {
      return
    }
    const input = {
      name: name.trim(),
      goal: goal.trim(),
      startDate: start === '' ? null : start,
      endDate: end === '' ? null : end,
    }
    if (sprint === null) {
      create.mutate(input, { onSuccess: close })
    } else {
      update.mutate({ sprintId: sprint.id, input }, { onSuccess: close })
    }
  }

  return (
    <ConfirmDialog
      opened={opened}
      title={sprint === null ? t('sprints.form.createTitle') : t('sprints.form.editTitle')}
      confirmLabel={sprint === null ? t('sprints.form.create') : t('sprints.form.save')}
      loading={mutation.isPending}
      onConfirm={submit}
      onCancel={close}
    >
      <form
        className={classes['dialogBody']}
        noValidate
        onSubmit={(event: SyntheticEvent<HTMLFormElement>): void => {
          event.preventDefault()
          submit()
        }}
      >
        <TextField
          label={t('sprints.form.name')}
          autoComplete="off"
          maxLength={SPRINT_NAME_MAX}
          data-autofocus
          value={name}
          error={
            checked && nameMissing
              ? t('sprints.form.nameMissing')
              : taken
                ? t('errors.name_taken')
                : undefined
          }
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            setName(event.currentTarget.value)
          }
        />
        <TextAreaField
          label={t('sprints.form.goal')}
          maxLength={PLANNING_TEXT_MAX}
          value={goal}
          onChange={(event: ChangeEvent<HTMLTextAreaElement>): void =>
            setGoal(event.currentTarget.value)
          }
        />
        <Box className={classes['dates']}>
          <TextField
            type="date"
            label={t('sprints.form.start')}
            value={start}
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              setStart(event.currentTarget.value)
            }
          />
          <TextField
            type="date"
            label={t('sprints.form.end')}
            value={end}
            error={datesWrong ? t('sprints.form.datesWrong') : undefined}
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              setEnd(event.currentTarget.value)
            }
          />
        </Box>
        {mutation.isError && !taken && <PlanningError error={mutation.error} />}
      </form>
    </ConfirmDialog>
  )
}
