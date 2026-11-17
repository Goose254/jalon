// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useSprintMutations } from '@/hooks/planning/useSprintMutations'
import classes from '@/pages/projects/backlog/Backlog.module.css'
import type { SprintTargetDialogProps } from '@/pages/projects/backlog/sprints/sprints.types'
import { PlanningError } from '@/pages/projects/planning/PlanningError'

/** Suppression d'un sprint planifié : ses tickets retournent au backlog, ce que la fenêtre dit. */
export const DeleteSprintDialog = ({
  projectId,
  sprint,
  opened,
  onClose,
}: SprintTargetDialogProps): ReactElement => {
  const { t } = useTranslation('planning')
  const { remove } = useSprintMutations(projectId)

  const close = (): void => {
    remove.reset()
    onClose()
  }

  return (
    <ConfirmDialog
      opened={opened}
      tone="danger"
      title={t('sprints.delete.title', { name: sprint.name })}
      confirmLabel={t('sprints.delete.confirm')}
      loading={remove.isPending}
      onConfirm={(): void => {
        if (!remove.isPending) {
          remove.mutate(sprint.id, { onSuccess: close })
        }
      }}
      onCancel={close}
    >
      <Box className={classes['dialogBody']}>
        <p className={classes['hint']}>
          {t('sprints.delete.text', { count: sprint.totals.issues })}
        </p>
        {remove.isError && <PlanningError error={remove.error} />}
      </Box>
    </ConfirmDialog>
  )
}
