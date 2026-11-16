// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { ActionError } from '@/pages/admin/users/ActionError'
import classes from '@/pages/admin/users/Users.module.css'
import type { DeactivateDialogProps } from '@/pages/admin/users/users.types'

/** Confirmation de désactivation : dit ce qui arrive aux sessions et aux données avant de confirmer. */
export const DeactivateDialog = ({
  opened,
  name,
  sessionCount,
  loading,
  error,
  onConfirm,
  onCancel,
}: DeactivateDialogProps): ReactElement => {
  const { t } = useTranslation('admin')

  return (
    <ConfirmDialog
      opened={opened}
      tone="danger"
      title={t('deactivate.title', { name })}
      confirmLabel={t('deactivate.confirm')}
      loading={loading}
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      <p className={classes['lead']}>{t('deactivate.lead', { name })}</p>
      <ul className={classes['consequences']}>
        {sessionCount > 0 && <li>{t('deactivate.sessions', { count: sessionCount })}</li>}
        <li>{t('deactivate.data')}</li>
        <li>{t('deactivate.reactivate')}</li>
      </ul>
      {error && <ActionError error={error} />}
    </ConfirmDialog>
  )
}
