// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { PageHeader } from '@/components/ui/molecules/cards/PageHeader'
import { CounterTabs } from '@/components/ui/molecules/navigation/CounterTabs'
import { useAccessRequestsQuery } from '@/hooks/admin/useAccessRequests'
import { AccessRequestsTab } from '@/pages/admin/users/AccessRequestsTab'
import { InviteDialog } from '@/pages/admin/users/InviteDialog'
import { UserDetailPanel } from '@/pages/admin/users/UserDetailPanel'
import { UsersTab } from '@/pages/admin/users/UsersTab'
import type { UsersTabValue } from '@/pages/admin/users/users.types'
import type { AccessRequest } from '@/types/admin/requests.types'
import type { AdminUser } from '@/types/admin/users.types'

/** Administration des comptes : liste et détail, invitations, demandes d'accès. */
export const AdminUsersPage = (): ReactElement => {
  const { t } = useTranslation('admin')
  const [tab, setTab] = useState<UsersTabValue>('users')
  const [inviting, setInviting] = useState<boolean>(false)
  const [selected, setSelected] = useState<AdminUser | null>(null)
  const pendingCount: number =
    useAccessRequestsQuery().data?.filter(
      (request: AccessRequest): boolean => request.status === 'pending',
    ).length ?? 0

  return (
    <>
      <PageHeader
        title={t('users.title')}
        subtitle={t('users.subtitle')}
        actions={
          <PrimaryButton
            leftSection={<Icon name="plus" />}
            onClick={(): void => setInviting(true)}
          >
            {t('users.invite')}
          </PrimaryButton>
        }
      />
      <CounterTabs
        value={tab}
        onChange={(value: string): void => setTab(value as UsersTabValue)}
        items={[
          {
            value: 'users',
            label: t('users.tabs.users'),
            panel: <UsersTab onOpen={setSelected} />,
          },
          {
            value: 'requests',
            label: t('users.tabs.requests'),
            count: pendingCount > 0 ? pendingCount : undefined,
            panel: <AccessRequestsTab />,
          },
        ]}
      />
      <UserDetailPanel
        user={selected}
        onClose={(): void => setSelected(null)}
      />
      <InviteDialog
        opened={inviting}
        onClose={(): void => setInviting(false)}
      />
    </>
  )
}
