// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useSprintMutations } from '@/hooks/planning/useSprintMutations'
import classes from '@/pages/projects/backlog/Backlog.module.css'
import type { StartSprintDialogProps } from '@/pages/projects/backlog/sprints/sprints.types'
import { addDays, endsBeforeStart, isoDay } from '@/pages/projects/backlog/sprints/sprints.utils'
import { PlanningError } from '@/pages/projects/planning/PlanningError'

/** Démarrage d'un sprint : les deux dates sont exigées ; un autre sprint actif le fait refuser, et la fenêtre le dit. */
export const StartSprintDialog = ({
  projectId,
  sprint,
  active,
  opened,
  onClose,
}: StartSprintDialogProps): ReactElement => {
  const { t } = useTranslation('planning')
  const { start } = useSprintMutations(projectId)
  const today: string = isoDay(new Date())
  const [startDate, setStartDate] = useState<string>(sprint.startDate ?? today)
  const [endDate, setEndDate] = useState<string>(sprint.endDate ?? addDays(today, 14))
  const [checked, setChecked] = useState<boolean>(false)
  const missing: boolean = startDate === '' || endDate === ''
  const wrong: boolean = endsBeforeStart(startDate, endDate)

  const close = (): void => {
    setChecked(false)
    start.reset()
    onClose()
  }

  const submit = (): void => {
    if (start.isPending) {
      return
    }
    setChecked(true)
    if (missing || wrong) {
      return
    }
    start.mutate({ sprintId: sprint.id, startDate, endDate }, { onSuccess: close })
  }

  return (
    <ConfirmDialog
      opened={opened}
      title={t('sprints.start.title', { name: sprint.name })}
      confirmLabel={t('sprints.start.confirm')}
      loading={start.isPending}
      onConfirm={submit}
      onCancel={close}
    >
      <Box className={classes['dialogBody']}>
        <p className={classes['hint']}>{t('sprints.start.text')}</p>
        {active !== null && (
          <InlineAlert tone="warn">
            {t('sprints.start.alreadyActive', { name: active.name })}
          </InlineAlert>
        )}
        <Box className={classes['dates']}>
          <TextField
            type="date"
            label={t('sprints.form.start')}
            data-autofocus
            value={startDate}
            error={checked && startDate === '' ? t('sprints.start.required') : undefined}
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              setStartDate(event.currentTarget.value)
            }
          />
          <TextField
            type="date"
            label={t('sprints.form.end')}
            value={endDate}
            error={
              checked && endDate === ''
                ? t('sprints.start.required')
                : wrong
                  ? t('sprints.form.datesWrong')
                  : undefined
            }
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              setEndDate(event.currentTarget.value)
            }
          />
        </Box>
        {start.isError && <PlanningError error={start.error} />}
      </Box>
    </ConfirmDialog>
  )
}
