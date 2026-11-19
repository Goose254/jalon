// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { DangerButton } from '@/components/ui/atoms/buttons/DangerButton'
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import classes from '@/pages/admin/users/Users.module.css'
import type { UserSessionsSectionProps } from '@/pages/admin/users/users.types'
import type { AdminSession } from '@/types/admin/users.types'
import type { DeviceDescription } from '@/types/shared/device.types'
import { formatRelative } from '@/utils/date.utils'
import { describeUserAgent } from '@/utils/userAgent.utils'

/** Sessions ouvertes du compte : l'appareil en mots simples, l'adresse, la dernière activité, et de quoi révoquer. */
export const UserSessionsSection = ({
  sessions,
  locked,
  mutations,
  onError,
}: UserSessionsSectionProps): ReactElement => {
  const { t } = useTranslation('admin')
  const { revokeSession } = mutations

  const deviceName = (session: AdminSession): string => {
    const device: DeviceDescription = describeUserAgent(session.userAgent)
    if (device.browser && device.system) {
      return t('detail.sessions.deviceName', { browser: device.browser, system: device.system })
    }

    return device.browser ?? device.system ?? t('detail.sessions.unknownDevice')
  }

  const columns: DataTableColumn<AdminSession>[] = [
    { key: 'device', header: t('detail.sessions.device'), render: deviceName },
    {
      key: 'ip',
      header: t('detail.sessions.ip'),
      nowrap: true,
      render: (session: AdminSession): ReactElement => (
        <span className="jl-mono jl-tabular">{session.ip ?? t('common.unknown')}</span>
      ),
    },
    {
      key: 'seen',
      header: t('detail.sessions.seen'),
      nowrap: true,
      muted: true,
      render: (session: AdminSession): string => formatRelative(session.lastSeenAt),
    },
    {
      key: 'revoke',
      header: <span className="jl-sr-only">{t('detail.sessions.revoke')}</span>,
      align: 'right',
      render: (session: AdminSession): ReactElement => (
        <DangerButton
          size="sm"
          aria-label={t('detail.sessions.revokeLabel', { device: deviceName(session) })}
          loading={revokeSession.isPending && revokeSession.variables === session.ref}
          disabled={revokeSession.isPending}
          onClick={(): void =>
            revokeSession.mutate(session.ref, {
              onSuccess: (): void => onError(null),
              onError,
            })
          }
        >
          {t('detail.sessions.revoke')}
        </DangerButton>
      ),
    },
  ]

  return (
    <section className={classes['section']}>
      <SectionTitle level={3}>
        {t('detail.sessions.title', { count: sessions.length })}
      </SectionTitle>
      <DataTable
        columns={
          locked
            ? columns.filter(
                (column: DataTableColumn<AdminSession>): boolean => column.key !== 'revoke',
              )
            : columns
        }
        rows={sessions}
        getRowKey={(session: AdminSession): string => session.ref}
        caption={t('detail.sessions.caption')}
        density="compact"
        emptyState={<p className={classes['muted']}>{t('detail.sessions.empty')}</p>}
      />
    </section>
  )
}
