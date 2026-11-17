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

/** Archivage d'une version : elle ne reçoit plus de ticket et ne se modifie plus. */
export const ArchiveVersionDialog = ({
  projectId,
  version,
  opened,
  onClose,
}: VersionConfirmDialogProps): ReactElement => {
  const { t } = useTranslation('releases')
  const { archive } = useVersionMutations(projectId)

  const close = (): void => {
    archive.reset()
    onClose()
  }

  return (
    <ConfirmDialog
      opened={opened}
      title={t('versions.archive.title', { name: version?.name ?? '' })}
      confirmLabel={t('versions.archive.confirm')}
      loading={archive.isPending}
      onConfirm={(): void => {
        if (version !== null && !archive.isPending) {
          archive.mutate(version.id, { onSuccess: close })
        }
      }}
      onCancel={close}
    >
      <Box className={classes['form']}>
        <p className={classes['note']}>{t('versions.archive.text')}</p>
        {archive.isError && <ReleaseError error={archive.error} />}
      </Box>
    </ConfirmDialog>
  )
}
