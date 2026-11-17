// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useVersionMutations } from '@/hooks/releases/useVersionMutations'
import { ReleaseError } from '@/pages/projects/releases/shared/ReleaseError'
import classes from '@/pages/projects/versions/Versions.module.css'
import type { VersionConfirmDialogProps } from '@/pages/projects/versions/versions.types'

/** Suppression d'une version vide ; des tickets qui la portent encore la retiennent (`version_in_use`, expliqué sur place). */
export const DeleteVersionDialog = ({
  projectId,
  version,
  opened,
  onClose,
  onDone,
}: VersionConfirmDialogProps): ReactElement => {
  const { t } = useTranslation('releases')
  const { remove } = useVersionMutations(projectId)

  const close = (): void => {
    remove.reset()
    onClose()
  }

  return (
    <ConfirmDialog
      opened={opened}
      tone="danger"
      title={t('versions.delete.title', { name: version?.name ?? '' })}
      confirmLabel={t('versions.delete.confirm')}
      loading={remove.isPending}
      onConfirm={(): void => {
        if (version !== null && !remove.isPending) {
          remove.mutate(version.id, {
            onSuccess: (): void => {
              close()
              onDone?.()
            },
          })
        }
      }}
      onCancel={close}
    >
      <Box className={classes['form']}>
        <p className={classes['note']}>{t('versions.delete.text')}</p>
        {remove.isError && <ReleaseError error={remove.error} />}
      </Box>
    </ConfirmDialog>
  )
}
