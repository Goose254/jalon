// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DangerButton } from '@/components/ui/atoms/buttons/DangerButton'
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { Card } from '@/components/ui/molecules/cards/Card'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useProjectMutations } from '@/hooks/projects/useProjectMutations'
import type { ArchiveCardProps } from '@/pages/projects/settings/settings.types'
import { settingsErrorKey } from '@/pages/projects/settings/settingsError.utils'
import classes from '@/pages/projects/shared/Projects.module.css'

/** Archivage et restauration, chacun derrière une confirmation. Le serveur tranche si le droit a été retiré. */
export const ArchiveCard = ({ project }: ArchiveCardProps): ReactElement => {
  const { t } = useTranslation('projects')
  const { archive, restore } = useProjectMutations(project.id)
  const [confirming, setConfirming] = useState<boolean>(false)
  const archived: boolean = project.archivedAt !== null
  const mutation = archived ? restore : archive

  const close = (): void => {
    setConfirming(false)
    mutation.reset()
  }

  return (
    <Card
      title={t('settings.archive.title')}
      description={archived ? t('settings.archive.textArchived') : t('settings.archive.textActive')}
    >
      <Box className={classes['cardBody']}>
        <Box className={classes['actions']}>
          {archived ? (
            <DefaultButton onClick={(): void => setConfirming(true)}>
              {t('settings.archive.restore')}
            </DefaultButton>
          ) : (
            <DangerButton onClick={(): void => setConfirming(true)}>
              {t('settings.archive.archive')}
            </DangerButton>
          )}
        </Box>
      </Box>
      <ConfirmDialog
        opened={confirming}
        tone={archived ? 'default' : 'danger'}
        title={t(archived ? 'settings.archive.restoreTitle' : 'settings.archive.archiveTitle', {
          name: project.name,
        })}
        confirmLabel={t(
          archived ? 'settings.archive.restoreConfirm' : 'settings.archive.archiveConfirm',
        )}
        loading={mutation.isPending}
        onConfirm={(): void => mutation.mutate(undefined, { onSuccess: close })}
        onCancel={close}
      >
        <p className={classes['lead']}>
          {t(archived ? 'settings.archive.restoreBody' : 'settings.archive.archiveBody')}
        </p>
        {mutation.isError && (
          <InlineAlert tone="danger">
            {t(`settings.errors.${settingsErrorKey(mutation.error)}`)}
          </InlineAlert>
        )}
      </ConfirmDialog>
    </Card>
  )
}
