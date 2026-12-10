// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useTemplateMutations } from '@/hooks/templates/useTemplateMutations'
import { DefinitionError } from '@/pages/projects/settings/shared/DefinitionError'
import classes from '@/pages/projects/settings/shared/Settings.module.css'
import type { DeleteTemplateDialogProps } from '@/pages/projects/settings/templates/templates.types'

/** Suppression d'un modèle : les tickets déjà créés avec lui ne changent pas. */
export const DeleteTemplateDialog = ({
  projectId,
  template,
  opened,
  onClose,
}: DeleteTemplateDialogProps): ReactElement => {
  const { t } = useTranslation('projectSettings')
  const { remove } = useTemplateMutations(projectId)

  const close = (): void => {
    remove.reset()
    onClose()
  }

  return (
    <ConfirmDialog
      opened={opened}
      tone="danger"
      title={t('templates.deleteDialog.title', { name: template?.name ?? '' })}
      confirmLabel={t('common.delete')}
      loading={remove.isPending}
      onConfirm={(): void => {
        if (template !== null) {
          remove.mutate(template.id, { onSuccess: close })
        }
      }}
      onCancel={close}
    >
      <Box className={classes['form']}>
        <p className={classes['note']}>{t('templates.deleteDialog.text')}</p>
        {remove.isError && <DefinitionError error={remove.error} />}
      </Box>
    </ConfirmDialog>
  )
}
