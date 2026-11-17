// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useGroupMutations } from '@/hooks/admin/useGroups'
import classes from '@/pages/admin/groups/Groups.module.css'
import type { DeleteGroupDialogProps } from '@/pages/admin/groups/groups.types'
import { AccessError } from '@/pages/admin/shared/AccessError'

/** Confirmation de suppression d'un groupe : dit ce que ses membres perdent ; le dernier administrateur est protégé par le serveur. */
export const DeleteGroupDialog = ({
  group,
  opened,
  onClose,
  onDeleted,
}: DeleteGroupDialogProps): ReactElement => {
  const { t } = useTranslation('admin')
  const { remove } = useGroupMutations()

  const close = (): void => {
    remove.reset()
    onClose()
  }

  return (
    <ConfirmDialog
      opened={opened}
      tone="danger"
      title={t('groups.delete.title', { name: group.name })}
      confirmLabel={t('groups.delete.confirm')}
      loading={remove.isPending}
      onConfirm={(): void => remove.mutate(group.id, { onSuccess: onDeleted })}
      onCancel={close}
    >
      <p className={classes['lead']}>{t('groups.delete.text')}</p>
      {remove.error && <AccessError error={remove.error} />}
    </ConfirmDialog>
  )
}
