// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useSprintMutations } from '@/hooks/planning/useSprintMutations'
import classes from '@/pages/projects/backlog/Backlog.module.css'
import type { ToggleSprintsDialogProps } from '@/pages/projects/backlog/sprints/sprints.types'
import { PlanningError } from '@/pages/projects/planning/PlanningError'

/** Active ou désactive les sprints du projet, avec ce que chaque choix change et ce qui fait refuser la désactivation. */
export const ToggleSprintsDialog = ({
  projectId,
  enable,
  blockers,
  opened,
  onClose,
}: ToggleSprintsDialogProps): ReactElement => {
  const { t } = useTranslation('planning')
  const { setEnabled } = useSprintMutations(projectId)
  const blocked: boolean = !enable && (blockers.active || blockers.planned > 0)

  const close = (): void => {
    setEnabled.reset()
    onClose()
  }

  return (
    <ConfirmDialog
      opened={opened}
      tone={enable ? 'default' : 'danger'}
      title={enable ? t('sprints.toggle.enableTitle') : t('sprints.toggle.disableTitle')}
      confirmLabel={enable ? t('sprints.toggle.enable') : t('sprints.toggle.disable')}
      loading={setEnabled.isPending}
      onConfirm={(): void => {
        if (!setEnabled.isPending) {
          setEnabled.mutate(enable, { onSuccess: close })
        }
      }}
      onCancel={close}
    >
      <Box className={classes['dialogBody']}>
        <p className={classes['hint']}>
          {enable ? t('sprints.toggle.enableText') : t('sprints.toggle.disableText')}
        </p>
        {blocked && blockers.active && (
          <InlineAlert tone="warn">{t('sprints.toggle.blockedActive')}</InlineAlert>
        )}
        {blocked && blockers.planned > 0 && (
          <InlineAlert tone="warn">
            {t('sprints.toggle.blockedPlanned', { count: blockers.planned })}
          </InlineAlert>
        )}
        {setEnabled.isError && <PlanningError error={setEnabled.error} />}
      </Box>
    </ConfirmDialog>
  )
}
