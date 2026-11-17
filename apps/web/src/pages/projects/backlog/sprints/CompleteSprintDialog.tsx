// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useSprintMutations } from '@/hooks/planning/useSprintMutations'
import classes from '@/pages/projects/backlog/Backlog.module.css'
import type { CompleteSprintDialogProps } from '@/pages/projects/backlog/sprints/sprints.types'
import { PlanningError } from '@/pages/projects/planning/PlanningError'
import { Totals } from '@/pages/projects/planning/Totals'
import type { Sprint } from '@/types/planning/sprints.types'

/** Clôture d'un sprint : ce qui est terminé, ce qui ne l'est pas, et où vont les tickets non terminés. */
export const CompleteSprintDialog = ({
  projectId,
  sprint,
  planned,
  opened,
  onClose,
}: CompleteSprintDialogProps): ReactElement => {
  const { t } = useTranslation('planning')
  const { complete } = useSprintMutations(projectId)
  const [moveTo, setMoveTo] = useState<string>('backlog')
  const { issues, points, doneIssues, donePoints } = sprint.totals
  const unfinished: number = issues - doneIssues
  const options: SelectOption[] = [
    { value: 'backlog', label: t('sprints.complete.toBacklog') },
    ...planned.map((target: Sprint): SelectOption => ({ value: target.id, label: target.name })),
  ]

  const close = (): void => {
    setMoveTo('backlog')
    complete.reset()
    onClose()
  }

  return (
    <ConfirmDialog
      opened={opened}
      title={t('sprints.complete.title', { name: sprint.name })}
      confirmLabel={t('sprints.complete.confirm')}
      loading={complete.isPending}
      onConfirm={(): void => {
        if (!complete.isPending) {
          complete.mutate({ sprintId: sprint.id, moveTo }, { onSuccess: close })
        }
      }}
      onCancel={close}
    >
      <Box className={classes['dialogBody']}>
        <dl className={classes['facts']}>
          <dt>{t('sprints.complete.done')}</dt>
          <dd>
            <Totals
              tickets={doneIssues}
              points={donePoints}
            />
          </dd>
          <dt>{t('sprints.complete.notDone')}</dt>
          <dd>
            <Totals
              tickets={unfinished}
              points={points - donePoints}
            />
          </dd>
        </dl>
        {unfinished > 0 ? (
          <SelectField
            label={t('sprints.complete.destination')}
            hint={t('sprints.complete.destinationHint')}
            options={options}
            value={moveTo}
            data-autofocus
            onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
              setMoveTo(event.currentTarget.value)
            }
          />
        ) : (
          <p className={classes['hint']}>{t('sprints.complete.allDone')}</p>
        )}
        {complete.isError && <PlanningError error={complete.error} />}
      </Box>
    </ConfirmDialog>
  )
}
