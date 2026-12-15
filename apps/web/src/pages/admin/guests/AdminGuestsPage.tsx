// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import type { GuestAccountView } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { SwitchField } from '@/components/ui/atoms/fields/SwitchField'
import { Card } from '@/components/ui/molecules/cards/Card'
import { CardBody } from '@/components/ui/molecules/cards/CardBody'
import { PageHeader } from '@/components/ui/molecules/cards/PageHeader'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useGuestAdmin, useGuestAdminMutations } from '@/hooks/guests/useGuestAdmin'
import { GuestAccountsTable } from '@/pages/admin/guests/GuestAccountsTable'
import { GuestInviteCard } from '@/pages/admin/guests/GuestInviteCard'
import { GuestScopesDialog } from '@/pages/admin/guests/GuestScopesDialog'
import type { GuestAdminAction } from '@/pages/admin/guests/guests.types'
import { AdminFailure } from '@/pages/admin/shared/AdminFailure'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import classes from '@/pages/guests/GuestShares.module.css'

/**
 * Administration des invités : l'interrupteur de l'instance (éteint par défaut), l'invitation, et tous les comptes
 * invités avec leurs projets, leurs espaces et leurs partages ; rattacher et détacher se font ici seulement. Désactiver
 * ferme les sessions sur-le-champ ; un invité pas encore activé ne se désactive pas, il se supprime.
 */
export const AdminGuestsPage = (): ReactElement => {
  const { t } = useTranslation('guests')
  const query = useGuestAdmin()
  const { setSwitch, deactivate, activate, remove } = useGuestAdminMutations()
  const [pending, setPending] = useState<GuestAdminAction | null>(null)
  const [scoping, setScoping] = useState<string | null>(null)
  const failure: Error | null =
    setSwitch.error ?? deactivate.error ?? activate.error ?? remove.error
  const busy: boolean = deactivate.isPending || activate.isPending || remove.isPending
  const scopingGuest: GuestAccountView | undefined = query.data?.guests.find(
    (guest: GuestAccountView): boolean => guest.id === scoping,
  )

  const confirm = (): void => {
    if (pending === null) {
      return
    }
    const done = { onSettled: (): void => setPending(null) }
    if (pending.kind === 'deactivate') {
      deactivate.mutate(pending.guest.id, done)
    } else {
      remove.mutate(pending.guest.id, done)
    }
  }

  return (
    <>
      <PageHeader
        title={t('admin.title')}
        subtitle={t('admin.subtitle')}
      />
      {failure !== null && <InlineAlert tone="danger">{t('admin.failed')}</InlineAlert>}
      {query.isError && (
        <AdminFailure
          error={query.error}
          onRetry={(): void => void query.refetch()}
        />
      )}
      {query.data === undefined && !query.isError && <TableSkeleton />}
      {query.data !== undefined && (
        <Box className={classes['stack']}>
          <Card>
            <CardBody>
              <SwitchField
                label={t('admin.switch')}
                hint={t('admin.switchHint')}
                checked={query.data.enabled}
                disabled={setSwitch.isPending}
                onChange={(enabled: boolean): void => setSwitch.mutate(enabled)}
              />
            </CardBody>
          </Card>
          {query.data.enabled && <GuestInviteCard choices={query.data.scopeChoices} />}
          <GuestAccountsTable
            guests={query.data.guests}
            busy={busy}
            onDeactivate={(guest: GuestAccountView): void =>
              setPending({ kind: 'deactivate', guest })
            }
            onActivate={(guest: GuestAccountView): void => activate.mutate(guest.id)}
            onDelete={(guest: GuestAccountView): void => setPending({ kind: 'delete', guest })}
            onScopes={(guest: GuestAccountView): void => setScoping(guest.id)}
          />
        </Box>
      )}
      {scopingGuest !== undefined && query.data !== undefined && (
        <GuestScopesDialog
          guest={scopingGuest}
          choices={query.data.scopeChoices}
          onClose={(): void => setScoping(null)}
        />
      )}
      <ConfirmDialog
        opened={pending !== null}
        tone="danger"
        title={
          pending?.kind === 'delete'
            ? t('admin.deleteTitle', { name: pending.guest.displayName })
            : t('admin.deactivateTitle', { name: pending?.guest.displayName ?? '' })
        }
        confirmLabel={pending?.kind === 'delete' ? t('admin.delete') : t('admin.deactivate')}
        loading={busy}
        onCancel={(): void => setPending(null)}
        onConfirm={confirm}
      >
        <p>{pending?.kind === 'delete' ? t('admin.deleteText') : t('admin.deactivateText')}</p>
      </ConfirmDialog>
    </>
  )
}
