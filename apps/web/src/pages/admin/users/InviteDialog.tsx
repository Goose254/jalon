// -- Imports bibliothèques --
import { useState, type ChangeEvent, type KeyboardEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { CheckField } from '@/components/ui/atoms/fields/CheckField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import type { InvitationMutations } from '@/hooks/admin/types'
import { useInvitationMutations } from '@/hooks/admin/useInvitationMutations'
import { usePermissions } from '@/hooks/usePermissions'
import { statusOf } from '@/pages/admin/shared/adminError.utils'
import { SecretLink } from '@/pages/admin/users/SecretLink'
import type { InviteDialogProps } from '@/pages/admin/users/users.types'
import type { IssuedInvitation } from '@/types/admin/users.types'

/** Invitation d'une personne : l'adresse et le rôle, puis le lien à transmettre, montré une seule fois. */
export const InviteDialog = ({ opened, onClose }: InviteDialogProps): ReactElement => {
  const { t } = useTranslation('admin')
  const { invite }: InvitationMutations = useInvitationMutations()
  const { holdsEveryInstanceKey } = usePermissions()
  const [email, setEmail] = useState<string>('')
  const [grantsAdmin, setGrantsAdmin] = useState<boolean>(false)
  const [issued, setIssued] = useState<IssuedInvitation | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  // Le lien est un secret : il ne survit pas à la fermeture de la boîte.
  const close = (): void => {
    setEmail('')
    setGrantsAdmin(false)
    setIssued(null)
    setProblem(null)
    invite.reset()
    onClose()
  }

  const submit = (): void => {
    const address: string = email.trim()
    if (invite.isPending || issued !== null) {
      return
    }
    if (!address.includes('@')) {
      setProblem(t('invite.errors.invalid'))

      return
    }
    setProblem(null)
    invite.mutate(
      { email: address, grantsAdmin },
      {
        onSuccess: setIssued,
        onError: (error: Error): void => {
          const status: number | undefined = statusOf(error)
          setProblem(
            status === 400
              ? t('invite.errors.invalid')
              : status === 409
                ? t('invite.errors.exists')
                : t('invite.errors.generic'),
          )
        },
      },
    )
  }

  return (
    <ConfirmDialog
      opened={opened}
      title={t('invite.title')}
      confirmLabel={t('invite.submit')}
      cancelLabel={issued === null ? undefined : t('invite.close')}
      hideConfirm={issued !== null}
      loading={invite.isPending}
      onConfirm={submit}
      onCancel={close}
    >
      <TextField
        label={t('invite.email')}
        type="email"
        autoComplete="off"
        placeholder={t('invite.emailPlaceholder')}
        value={email}
        readOnly={issued !== null}
        error={problem ?? undefined}
        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
          setEmail(event.currentTarget.value)
        }
        onKeyDown={(event: KeyboardEvent<HTMLInputElement>): void => {
          if (event.key === 'Enter') {
            submit()
          }
        }}
      />
      {holdsEveryInstanceKey && (
        <CheckField
          label={t('invite.admin')}
          hint={t('invite.adminHint')}
          checked={grantsAdmin}
          disabled={issued !== null}
          onChange={setGrantsAdmin}
        />
      )}
      {issued !== null && (
        <SecretLink
          label={t('invite.link')}
          link={issued.link}
          mailSent={issued.mailSent}
          mailFailedText={t('invite.mailFailed')}
          intro={t('invite.created')}
        />
      )}
    </ConfirmDialog>
  )
}
