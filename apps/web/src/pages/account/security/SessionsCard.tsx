// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DangerButton } from '@/components/ui/atoms/buttons/DangerButton'
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { Card } from '@/components/ui/molecules/cards/Card'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useAccountMutation } from '@/hooks/account/useAccountMutation'
import { useSessionsQuery } from '@/hooks/account/useAccountQueries'
import { useRevokeSession } from '@/hooks/account/useRevokeSession'
import { useMyAssistants } from '@/hooks/assistants/useAssistantQueries'
import { CardState } from '@/pages/account/security/CardState'
import classes from '@/pages/account/security/Security.module.css'
import { deviceIcon } from '@/pages/account/security/security.utils'
import type { SessionsCardProps } from '@/pages/account/security/types'
import { useDeviceName } from '@/pages/account/security/useDeviceName'
import { revokeOtherSessions } from '@/services/account/sessions.service'
import type { AccountSession, RevokedSessions } from '@/types/account/sessions.types'
import { formatRelative } from '@/utils/date.utils'

/**
 * Sessions ouvertes : l'appareil, l'adresse, la dernière activité ; fermer une session, ou toutes les autres, ce qui
 * déconnecte aussi les assistants du compte, après confirmation. Avec `withAssistants` à faux (un invité n'en a
 * pas), les assistants ne sont ni lus ni comptés.
 */
export const SessionsCard = ({ withAssistants = true }: SessionsCardProps): ReactElement => {
  const { t } = useTranslation('account')
  const deviceName = useDeviceName()
  const query = useSessionsQuery()
  const assistants = useMyAssistants(withAssistants)
  const othersDialog: 'revokeOthersDialog' | 'revokeOthersOnlyDialog' = withAssistants
    ? 'revokeOthersDialog'
    : 'revokeOthersOnlyDialog'
  const revoke = useRevokeSession()
  const revokeOthers = useAccountMutation(revokeOtherSessions)
  const [confirming, setConfirming] = useState<boolean>(false)
  const [confirmingOthers, setConfirmingOthers] = useState<boolean>(false)
  const [closed, setClosed] = useState<RevokedSessions | null>(null)
  const sessions: AccountSession[] = query.data ?? []
  const hasOthers: boolean = sessions.some((session: AccountSession): boolean => !session.current)
  const hasAssistants: boolean = (assistants.data?.connections.length ?? 0) > 0
  const busy: boolean = revoke.isPending || revokeOthers.isPending

  const revokeRow = (session: AccountSession): void => {
    setClosed(null)
    if (session.current) {
      setConfirming(true)

      return
    }
    revoke.mutate(session)
  }

  const columns: DataTableColumn<AccountSession>[] = [
    {
      key: 'device',
      header: t('sessions.device'),
      render: (session: AccountSession): ReactElement => (
        <Box
          component="span"
          className={classes['device']}
        >
          <span className={classes['deviceIcon']}>
            <Icon name={deviceIcon(session.userAgent)} />
          </span>
          {deviceName(session.userAgent)}
          {session.current && (
            <span className={classes['deviceBadge']}>
              <StatusBadge tone="info">{t('sessions.current')}</StatusBadge>
            </span>
          )}
        </Box>
      ),
    },
    {
      key: 'ip',
      header: t('sessions.ip'),
      nowrap: true,
      render: (session: AccountSession): ReactElement => (
        <span className="jl-mono jl-tabular">{session.ip ?? t('sessions.unknownIp')}</span>
      ),
    },
    {
      key: 'seen',
      header: t('sessions.seen'),
      nowrap: true,
      muted: true,
      render: (session: AccountSession): string =>
        session.current ? t('sessions.now') : formatRelative(session.lastSeenAt),
    },
    {
      key: 'revoke',
      header: <span className="jl-sr-only">{t('sessions.revoke')}</span>,
      align: 'right',
      render: (session: AccountSession): ReactElement => (
        <DefaultButton
          size="sm"
          aria-label={t('sessions.revokeLabel', { device: deviceName(session.userAgent) })}
          disabled={busy}
          loading={revoke.isPending && revoke.variables?.ref === session.ref}
          onClick={(): void => revokeRow(session)}
        >
          {session.current ? t('sessions.signOut') : t('sessions.revoke')}
        </DefaultButton>
      ),
    },
  ]

  return (
    <Card
      title={t('sessions.title')}
      description={
        hasOthers || query.isPending ? t('sessions.description') : t('sessions.noOthers')
      }
      action={
        <DangerButton
          size="sm"
          disabled={!(hasOthers || hasAssistants) || busy}
          loading={revokeOthers.isPending}
          onClick={(): void => {
            setClosed(null)
            setConfirmingOthers(true)
          }}
        >
          {withAssistants ? t('sessions.revokeOthers') : t('sessions.revokeOthersOnly')}
        </DangerButton>
      }
    >
      {closed !== null && (
        <Box className={classes['notice']}>
          <InlineAlert tone="ok">
            {t('sessions.revoked', { count: closed.revoked })}
            {withAssistants &&
              ` ${t('sessions.assistantsRevoked', { count: closed.revokedAssistants })}`}
          </InlineAlert>
        </Box>
      )}
      {(revoke.isError || revokeOthers.isError) && (
        <Box className={classes['notice']}>
          <InlineAlert tone="danger">{t('sessions.failed')}</InlineAlert>
        </Box>
      )}
      {query.isPending || query.isError ? (
        <CardState
          failed={query.isError}
          onRetry={(): void => void query.refetch()}
        />
      ) : (
        <DataTable
          embedded
          density="compact"
          caption={t('sessions.caption')}
          columns={columns}
          rows={sessions}
          getRowKey={(session: AccountSession): string => session.ref}
        />
      )}
      <ConfirmDialog
        opened={confirming}
        title={t('sessions.signOutDialog.title')}
        confirmLabel={t('sessions.signOutDialog.confirm')}
        loading={revoke.isPending}
        onConfirm={(): void => {
          const current: AccountSession | undefined = sessions.find(
            (session: AccountSession): boolean => session.current,
          )
          if (current) {
            revoke.mutate(current)
          }
        }}
        onCancel={(): void => setConfirming(false)}
      >
        <p className={classes['dialogLead']}>{t('sessions.signOutDialog.lead')}</p>
      </ConfirmDialog>
      <ConfirmDialog
        opened={confirmingOthers}
        tone="danger"
        title={t(`sessions.${othersDialog}.title`)}
        confirmLabel={t(`sessions.${othersDialog}.confirm`)}
        loading={revokeOthers.isPending}
        onConfirm={(): void => {
          revokeOthers.mutate(undefined, {
            onSuccess: (result: RevokedSessions): void => setClosed(result),
            onSettled: (): void => {
              setConfirmingOthers(false)
              if (withAssistants) {
                void assistants.refetch()
              }
            },
          })
        }}
        onCancel={(): void => setConfirmingOthers(false)}
      >
        <p className={classes['dialogLead']}>{t(`sessions.${othersDialog}.lead`)}</p>
      </ConfirmDialog>
    </Card>
  )
}
