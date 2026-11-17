// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useFieldMutations } from '@/hooks/fields/useFieldMutations'
import type { DeleteFieldDialogProps } from '@/pages/projects/settings/fields/fields.types'
import { DefinitionError } from '@/pages/projects/settings/shared/DefinitionError'
import classes from '@/pages/projects/settings/shared/Settings.module.css'

/** Suppression d'un champ : refusée tant que des tickets portent une valeur, avec l'archivage en recours. */
export const DeleteFieldDialog = ({
  projectId,
  field,
  opened,
  onClose,
}: DeleteFieldDialogProps): ReactElement => {
  const { t } = useTranslation('projectSettings')
  const { remove } = useFieldMutations(projectId)

  const close = (): void => {
    remove.reset()
    onClose()
  }

  return (
    <ConfirmDialog
      opened={opened}
      tone="danger"
      title={t('fields.deleteDialog.title', { name: field?.name ?? '' })}
      confirmLabel={t('common.delete')}
      loading={remove.isPending}
      onConfirm={(): void => {
        if (field !== null) {
          remove.mutate(field.id, { onSuccess: close })
        }
      }}
      onCancel={close}
    >
      <Box className={classes['form']}>
        <p className={classes['note']}>{t('fields.deleteDialog.text')}</p>
        {remove.isError && <DefinitionError error={remove.error} />}
      </Box>
    </ConfirmDialog>
  )
}
