// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { CodeField } from '@/components/ui/atoms/fields/CodeField'
import { QrCode } from '@/components/ui/molecules/security/QrCode'
import { SecretKeyBox } from '@/components/ui/molecules/security/SecretKeyBox'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useAccountMutation } from '@/hooks/account/useAccountMutation'
import { useReauth } from '@/hooks/account/useReauth'
import { CurrentPasswordForm } from '@/pages/account/security/CurrentPasswordForm'
import classes from '@/pages/account/security/Security.module.css'
import type { TotpReplaceDialogProps } from '@/pages/account/security/types'
import { useFailureText } from '@/pages/account/security/useFailureText'
import { isTotpCode } from '@/schemas/account/security.schemas'
import { confirmTotpReplacement, startTotpReplacement } from '@/services/account/security.service'
import type { TotpSecret } from '@/types/account/security.types'

/**
 * Remplacement de l'application d'authentification en deux temps : le mot de passe, puis le secret (code QR
 * et clé) et un premier code. Le mot de passe, le secret et le code ne vivent que dans cette boîte.
 */
export const TotpReplaceDialog = ({
  replacing,
  onClose,
  onDone,
}: TotpReplaceDialogProps): ReactElement => {
  const { t } = useTranslation('account')
  const failureText = useFailureText()
  const reauth = useReauth()
  const [password, setPassword] = useState<string>('')
  const [secret, setSecret] = useState<TotpSecret | null>(null)
  const [code, setCode] = useState<string>('')
  const [incomplete, setIncomplete] = useState<boolean>(false)
  // Le champ est remonté après un refus pour vider les cases et y ramener le focus.
  const [fieldKey, setFieldKey] = useState<number>(0)
  const start = useAccountMutation(startTotpReplacement, { secret: true })
  const confirm = useAccountMutation(confirmTotpReplacement, { secret: true })

  const submitPassword = (): void => {
    if (!reauth.canSubmit(password)) {
      return
    }
    start.mutate(reauth.proof(password), { onSuccess: setSecret })
  }

  const submitCode = (value: string): void => {
    if (!isTotpCode(value)) {
      setIncomplete(true)

      return
    }
    setIncomplete(false)
    confirm.mutate(
      { proof: reauth.proof(password), code: value },
      {
        onSuccess: onDone,
        onError: (): void => {
          setCode('')
          setFieldKey((key: number): number => key + 1)
        },
      },
    )
  }

  const title: string = replacing
    ? t('totp.replaceDialog.title')
    : t('totp.replaceDialog.setupTitle')

  if (secret === null) {
    return (
      <ConfirmDialog
        opened
        title={title}
        confirmLabel={t('currentPassword.continue')}
        loading={start.isPending}
        onConfirm={submitPassword}
        onCancel={onClose}
      >
        <CurrentPasswordForm
          lead={t('totp.replaceDialog.passwordLead')}
          value={password}
          onChange={(value: string): void => {
            setPassword(value)
            start.reset()
          }}
          onSubmit={submitPassword}
          failure={failureText(start.error)}
        />
      </ConfirmDialog>
    )
  }

  const alertText: string | null = incomplete
    ? t('totp.replaceDialog.incomplete')
    : failureText(confirm.error, { rejected: t('totp.replaceDialog.invalid') })

  return (
    <ConfirmDialog
      opened
      title={title}
      confirmLabel={t('totp.replaceDialog.confirm')}
      loading={confirm.isPending}
      onConfirm={(): void => submitCode(code)}
      onCancel={onClose}
    >
      <Box className={classes['dialog']}>
        <p className={classes['dialogLead']}>{t('totp.replaceDialog.scanLead')}</p>
        {alertText && <InlineAlert tone="danger">{alertText}</InlineAlert>}
        <Box className={classes['scan']}>
          <QrCode
            value={secret.otpauthUri}
            label={t('totp.replaceDialog.qr')}
          />
          <Box className={classes['manual']}>
            <p className={classes['note']}>{t('totp.replaceDialog.manual')}</p>
            <SecretKeyBox
              value={secret.secret}
              labels={{
                copy: t('totp.replaceDialog.copyKey'),
                copied: t('totp.replaceDialog.keyCopied'),
              }}
            />
          </Box>
        </Box>
        <Box className={classes['codeGroup']}>
          <p className={classes['codeLabel']}>{t('totp.replaceDialog.code')}</p>
          <CodeField
            key={fieldKey}
            autoFocus
            label={t('totp.replaceDialog.code')}
            value={code}
            error={alertText !== null}
            disabled={confirm.isPending}
            onChange={(value: string): void => {
              setCode(value)
              setIncomplete(false)
              confirm.reset()
            }}
            onComplete={submitCode}
          />
        </Box>
      </Box>
    </ConfirmDialog>
  )
}
