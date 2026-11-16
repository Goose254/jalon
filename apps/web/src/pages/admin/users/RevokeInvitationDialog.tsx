// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import classes from '@/pages/admin/users/Users.module.css'
import type { RevokeInvitationDialogProps } from '@/pages/admin/users/users.types'

/** Confirmation de révocation d'une invitation ouverte. */
export const RevokeInvitationDialog = ({
  opened,
  name,
  loading,
  onConfirm,
  onCancel,
}: RevokeInvitationDialogProps): ReactElement => {
  const { t } = useTranslation('admin')

  return (
    <ConfirmDialog
      opened={opened}
      title={t('revokeInvitation.title', { name })}
      confirmLabel={t('revokeInvitation.confirm')}
      loading={loading}
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      <p className={classes['lead']}>{t('revokeInvitation.text')}</p>
    </ConfirmDialog>
  )
}
