// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import type { GuestShareView } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { GuestShareForm } from '@/pages/guests/GuestShareForm'
import classes from '@/pages/guests/GuestShares.module.css'
import { shareErrorKey } from '@/pages/guests/guestErrors.utils'
import type { GuestShareDialogProps } from '@/pages/guests/types'
import { formatShortDate } from '@/utils/date.utils'

/** « Partagé avec » : les invités qui ont accès à l'élément, le retrait de chacun, et l'ajout d'un partage. */
export const GuestShareDialog = ({
  target,
  summary,
  mutations,
  onClose,
}: GuestShareDialogProps): ReactElement => {
  const { t } = useTranslation('guests')
  const { revoke } = mutations

  const columns: DataTableColumn<GuestShareView>[] = [
    {
      key: 'guest',
      header: t('share.guest'),
      grow: true,
      render: (share: GuestShareView): string => share.guestName,
    },
    {
      key: 'level',
      header: t('share.level'),
      muted: true,
      hideBelow: 420,
      render: (share: GuestShareView): string => t(`space.level.${share.level}`),
    },
    {
      key: 'expiry',
      header: '',
      muted: true,
      nowrap: true,
      render: (share: GuestShareView): ReactElement | string =>
        !share.live ? (
          <StatusBadge tone="neutral">{t('share.inert')}</StatusBadge>
        ) : share.expiresAt === null ? (
          t('share.noExpiry')
        ) : (
          t('share.expires', { date: formatShortDate(share.expiresAt) })
        ),
    },
    {
      key: 'revoke',
      header: '',
      align: 'right',
      render: (share: GuestShareView): ReactElement => (
        <DefaultButton
          size="sm"
          disabled={revoke.isPending}
          onClick={(): void => revoke.mutate(share.id)}
        >
          {t('share.revoke')}
        </DefaultButton>
      ),
    },
  ]

  return (
    <ConfirmDialog
      opened
      wide
      hideConfirm
      title={t('share.title')}
      confirmLabel={t('share.close')}
      cancelLabel={t('share.close')}
      onConfirm={onClose}
      onCancel={onClose}
    >
      <Box className={classes['stack']}>
        <p className={classes['lead']}>{t('share.lead')}</p>
        {revoke.isError && (
          <InlineAlert tone="danger">
            {t(`share.errors.${shareErrorKey(revoke.error)}`)}
          </InlineAlert>
        )}
        <DataTable
          columns={columns}
          rows={summary.shares}
          getRowKey={(share: GuestShareView): string => share.id}
          caption={t('share.caption')}
          density="compact"
          emptyState={<p className={classes['muted']}>{t('share.none')}</p>}
        />
        <GuestShareForm
          target={target}
          summary={summary}
          mutations={mutations}
        />
      </Box>
    </ConfirmDialog>
  )
}
