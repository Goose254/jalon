// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import classes from '@/pages/admin/users/Users.module.css'
import type { AccessRequestLinkDialogProps } from '@/pages/admin/users/users.types'
import { useSsoLabel } from '@/pages/auth/hooks/useSsoLabel'

/** Confirme l'approbation d'une demande dont l'adresse a déjà un compte : l'identité y est associée, aucun compte n'est créé. */
export const AccessRequestLinkDialog = ({
  request,
  loading,
  onConfirm,
  onCancel,
}: AccessRequestLinkDialogProps): ReactElement => {
  const { t } = useTranslation('admin')
  const label: string = useSsoLabel()

  return (
    <ConfirmDialog
      opened
      title={t('requests.linkDialog.title', { label })}
      confirmLabel={t('requests.linkDialog.confirm')}
      loading={loading}
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      <p className={classes['linkLead']}>{t('requests.linkDialog.lead', { label })}</p>
      <p className={classes['existing']}>
        {t('requests.linkDialog.detail', {
          label,
          name: request.existingAccount?.displayName ?? request.name,
          email: request.email,
          username: request.username === null ? request.name : `@${request.username}`,
        })}
      </p>
    </ConfirmDialog>
  )
}
