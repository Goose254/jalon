// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useRoleMutations } from '@/hooks/admin/useRoles'
import classes from '@/pages/admin/roles/Roles.module.css'
import type { DeleteRoleDialogProps } from '@/pages/admin/roles/roles.types'
import { AccessError } from '@/pages/admin/shared/AccessError'

/** Confirmation de suppression d'un rôle personnalisé ; un rôle encore accordé est refusé par le serveur et le dit. */
export const DeleteRoleDialog = ({
  role,
  opened,
  onClose,
  onDeleted,
}: DeleteRoleDialogProps): ReactElement => {
  const { t } = useTranslation('admin')
  const { remove } = useRoleMutations()

  const close = (): void => {
    remove.reset()
    onClose()
  }

  return (
    <ConfirmDialog
      opened={opened}
      tone="danger"
      title={t('roleEditor.delete.title', { name: role.name })}
      confirmLabel={t('roleEditor.delete.confirm')}
      loading={remove.isPending}
      onConfirm={(): void => remove.mutate(role.id, { onSuccess: onDeleted })}
      onCancel={close}
    >
      <p className={classes['lead']}>{t('roleEditor.delete.text')}</p>
      {remove.error && <AccessError error={remove.error} />}
    </ConfirmDialog>
  )
}
