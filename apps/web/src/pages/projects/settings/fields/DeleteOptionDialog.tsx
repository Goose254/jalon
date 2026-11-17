// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useOptionMutations } from '@/hooks/fields/useFieldMutations'
import type { DeleteOptionDialogProps } from '@/pages/projects/settings/fields/fields.types'
import { DefinitionError } from '@/pages/projects/settings/shared/DefinitionError'
import classes from '@/pages/projects/settings/shared/Settings.module.css'

/** Suppression d'une option : refusée tant que des tickets l'ont choisie, avec l'archivage en recours. */
export const DeleteOptionDialog = ({
  projectId,
  fieldId,
  option,
  opened,
  onClose,
}: DeleteOptionDialogProps): ReactElement => {
  const { t } = useTranslation('projectSettings')
  const { remove } = useOptionMutations(projectId)

  const close = (): void => {
    remove.reset()
    onClose()
  }

  return (
    <ConfirmDialog
      opened={opened}
      tone="danger"
      title={t('fields.options.deleteDialog.title', { name: option?.label ?? '' })}
      confirmLabel={t('common.delete')}
      loading={remove.isPending}
      onConfirm={(): void => {
        if (option !== null) {
          remove.mutate({ fieldId, optionId: option.id }, { onSuccess: close })
        }
      }}
      onCancel={close}
    >
      <Box className={classes['form']}>
        <p className={classes['note']}>{t('fields.options.deleteDialog.text')}</p>
        {remove.isError && <DefinitionError error={remove.error} />}
      </Box>
    </ConfirmDialog>
  )
}
