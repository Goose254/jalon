// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DangerButton } from '@/components/ui/atoms/buttons/DangerButton'
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { useInvitationMutations } from '@/hooks/admin/useInvitationMutations'
import { DeactivateDialog } from '@/pages/admin/users/DeactivateDialog'
import { RevokeInvitationDialog } from '@/pages/admin/users/RevokeInvitationDialog'
import { SecretLink } from '@/pages/admin/users/SecretLink'
import classes from '@/pages/admin/users/Users.module.css'
import type {
  PendingConfirmation,
  ShownLink,
  UserActionsSectionProps,
} from '@/pages/admin/users/users.types'
import type { IssuedLink } from '@/types/admin/users.types'

const SELF_DEACTIVATE_NOTE: string = 'self-deactivate-note'
const SELF_DEMOTE_NOTE: string = 'self-demote-note'

/**
 * Actions sur un compte selon son statut. Chaque action attend la réponse du serveur ; les règles de
 * protection (se désactiver, se rétrograder) sont aussi grisées ici avec leur explication.
 */
export const UserActionsSection = ({
  user,
  sessionCount,
  isSelf,
  canManageAdmins,
  mutations,
  onError,
}: UserActionsSectionProps): ReactElement => {
  const { t } = useTranslation('admin')
  const [confirm, setConfirm] = useState<PendingConfirmation>(null)
  // Le lien est un secret : il vit dans ce composant et disparaît avec le panneau.
  const [shown, setShown] = useState<ShownLink | null>(null)
  const { setRole, deactivate, reactivate, resetLink, revokeAll } = mutations
  const { renew, revoke } = useInvitationMutations()
  const busy: boolean = [setRole, deactivate, reactivate, resetLink, revokeAll, renew, revoke].some(
    (mutation: { isPending: boolean }): boolean => mutation.isPending,
  )
  const invitationId: string | null = user.openLink?.purpose === 'invite' ? user.openLink.id : null
  // Le serveur refuse ces actions sans toutes les clés d'instance ; l'écran suit.
  const locked: boolean = user.isInstanceAdmin && !canManageAdmins
  const canReset: boolean =
    !locked && user.status === 'active' && user.signInProviders.includes('local')

  const settle: { onError: (error: Error) => void } = { onError }
  const show =
    (kind: ShownLink['kind']): ((issued: IssuedLink) => void) =>
    (issued: IssuedLink): void => {
      onError(null)
      setShown({ kind, link: issued.link, expiresAt: issued.expiresAt, mailSent: issued.mailSent })
    }
  const done = (): void => {
    onError(null)
    setConfirm(null)
  }

  return (
    <section className={classes['section']}>
      <SectionTitle level={3}>{t('detail.actions.title')}</SectionTitle>
      <Box className={classes['actions']}>
        {canReset && (
          <DefaultButton
            leftSection={<Icon name="key" />}
            loading={resetLink.isPending}
            disabled={busy}
            onClick={(): void =>
              resetLink.mutate(undefined, { ...settle, onSuccess: show('reset') })
            }
          >
            {t('detail.actions.resetLink')}
          </DefaultButton>
        )}
        {invitationId !== null && (
          <>
            <DefaultButton
              loading={renew.isPending}
              disabled={busy}
              onClick={(): void =>
                renew.mutate(invitationId, { ...settle, onSuccess: show('invite') })
              }
            >
              {t('detail.actions.renewInvitation')}
            </DefaultButton>
            <DefaultButton
              disabled={busy}
              onClick={(): void => setConfirm('revokeInvitation')}
            >
              {t('detail.actions.revokeInvitation')}
            </DefaultButton>
          </>
        )}
        {user.status === 'invited' && invitationId === null && (
          <p className={classes['muted']}>{t('detail.actions.noInvitation')}</p>
        )}
        {locked && <p className={classes['muted']}>{t('detail.actions.adminLocked')}</p>}
        {shown && (
          <SecretLink
            label={
              shown.kind === 'reset'
                ? t('detail.actions.resetLinkLabel')
                : t('detail.actions.renewedLabel')
            }
            hint={shown.kind === 'reset' ? t('detail.actions.resetLinkHint') : undefined}
            link={shown.link}
            mailSent={shown.mailSent}
            mailFailedText={t('detail.actions.mailFailed')}
          />
        )}
        {sessionCount > 0 && user.status !== 'invited' && !locked && (
          <DefaultButton
            loading={revokeAll.isPending}
            disabled={busy}
            onClick={(): void => revokeAll.mutate(undefined, { ...settle, onSuccess: done })}
          >
            {t('detail.actions.revokeAll')}
          </DefaultButton>
        )}
        {user.status === 'active' && canManageAdmins && (
          <Box className={classes['actionBlock']}>
            <DefaultButton
              loading={setRole.isPending}
              disabled={busy || (isSelf && user.isInstanceAdmin)}
              aria-describedby={isSelf && user.isInstanceAdmin ? SELF_DEMOTE_NOTE : undefined}
              onClick={(): void =>
                setRole.mutate(!user.isInstanceAdmin, { ...settle, onSuccess: done })
              }
            >
              {user.isInstanceAdmin
                ? t('detail.actions.removeAdmin')
                : t('detail.actions.grantAdmin')}
            </DefaultButton>
            {isSelf && user.isInstanceAdmin && (
              <p
                id={SELF_DEMOTE_NOTE}
                className={classes['note']}
              >
                {t('detail.actions.selfDemote')}
              </p>
            )}
          </Box>
        )}
        {user.status === 'active' && !locked && (
          <Box className={classes['actionBlock']}>
            <DangerButton
              disabled={busy || isSelf}
              aria-describedby={isSelf ? SELF_DEACTIVATE_NOTE : undefined}
              onClick={(): void => {
                onError(null)
                setConfirm('deactivate')
              }}
            >
              {t('detail.actions.deactivate')}
            </DangerButton>
            {isSelf && (
              <p
                id={SELF_DEACTIVATE_NOTE}
                className={classes['note']}
              >
                {t('detail.actions.selfDeactivate')}
              </p>
            )}
          </Box>
        )}
        {user.status === 'deactivated' && !locked && (
          <DefaultButton
            loading={reactivate.isPending}
            disabled={busy}
            onClick={(): void => reactivate.mutate(undefined, { ...settle, onSuccess: done })}
          >
            {t('detail.actions.reactivate')}
          </DefaultButton>
        )}
      </Box>
      <DeactivateDialog
        opened={confirm === 'deactivate'}
        name={user.displayName}
        sessionCount={sessionCount}
        loading={deactivate.isPending}
        error={deactivate.error}
        onConfirm={(): void => deactivate.mutate(undefined, { onSuccess: done })}
        onCancel={(): void => {
          deactivate.reset()
          setConfirm(null)
        }}
      />
      <RevokeInvitationDialog
        opened={confirm === 'revokeInvitation'}
        name={user.displayName}
        loading={revoke.isPending}
        onConfirm={(): void => {
          if (invitationId !== null) {
            revoke.mutate(invitationId, {
              onSuccess: done,
              onError: (error: Error): void => {
                setConfirm(null)
                onError(error)
              },
            })
          }
        }}
        onCancel={(): void => setConfirm(null)}
      />
    </section>
  )
}
