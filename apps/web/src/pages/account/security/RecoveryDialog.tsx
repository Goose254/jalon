// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { RecoveryCodeGrid } from '@/components/ui/molecules/security/RecoveryCodeGrid'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useAccountMutation } from '@/hooks/account/useAccountMutation'
import { useReauth } from '@/hooks/account/useReauth'
import { CurrentPasswordForm } from '@/pages/account/security/CurrentPasswordForm'
import classes from '@/pages/account/security/Security.module.css'
import type { RecoveryDialogProps } from '@/pages/account/security/types'
import { useFailureText } from '@/pages/account/security/useFailureText'
import { regenerateRecoveryCodes } from '@/services/account/security.service'
import type { NewRecoveryCodes } from '@/types/account/security.types'

/**
 * Régénération des codes de secours : le mot de passe, puis les dix nouveaux codes, montrés une seule fois.
 * Les codes ne vivent que dans cette boîte ; la fermer les efface.
 */
export const RecoveryDialog = ({ onClose }: RecoveryDialogProps): ReactElement => {
  const { t } = useTranslation('account')
  const failureText = useFailureText()
  const reauth = useReauth()
  const [password, setPassword] = useState<string>('')
  const [issued, setIssued] = useState<NewRecoveryCodes | null>(null)
  const mutation = useAccountMutation(regenerateRecoveryCodes, { secret: true })

  const submit = (): void => {
    if (!reauth.canSubmit(password)) {
      return
    }
    mutation.mutate(reauth.proof(password), {
      onSuccess: (codes: NewRecoveryCodes): void => {
        setPassword('')
        setIssued(codes)
      },
    })
  }

  if (issued !== null) {
    return (
      <ConfirmDialog
        opened
        hideConfirm
        title={t('recovery.dialog.newTitle')}
        confirmLabel={t('recovery.dialog.close')}
        cancelLabel={t('recovery.dialog.close')}
        onConfirm={onClose}
        onCancel={onClose}
      >
        <Box className={classes['dialog']}>
          <InlineAlert tone="ok">{t('recovery.dialog.oldStopped')}</InlineAlert>
          <p className={classes['dialogLead']}>{t('recovery.dialog.newLead')}</p>
          <RecoveryCodeGrid
            codes={issued.recoveryCodes}
            fileName={t('recovery.dialog.fileName')}
            fileHeader={t('recovery.dialog.fileHeader')}
            labels={{
              copy: t('recovery.dialog.copy'),
              copied: t('recovery.dialog.copied'),
              download: t('recovery.dialog.download'),
              list: t('recovery.dialog.list'),
            }}
          />
        </Box>
      </ConfirmDialog>
    )
  }

  return (
    <ConfirmDialog
      opened
      title={t('recovery.dialog.title')}
      confirmLabel={t('recovery.dialog.confirm')}
      loading={mutation.isPending}
      onConfirm={submit}
      onCancel={onClose}
    >
      <CurrentPasswordForm
        lead={t('recovery.dialog.lead')}
        value={password}
        onChange={(value: string): void => {
          setPassword(value)
          mutation.reset()
        }}
        onSubmit={submit}
        failure={failureText(mutation.error)}
      >
        <InlineAlert tone="warn">{t('recovery.dialog.oldStop')}</InlineAlert>
      </CurrentPasswordForm>
    </ConfirmDialog>
  )
}
