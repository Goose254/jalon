// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { PageHeader } from '@/components/ui/molecules/cards/PageHeader'
import { useServiceAccountsQuery } from '@/hooks/integrations/useServiceAccounts'
import { AccountsTable } from '@/pages/admin/serviceAccounts/AccountsTable'
import { NewAccountDialog } from '@/pages/admin/serviceAccounts/NewAccountDialog'
import { AdminFailure } from '@/pages/admin/shared/AdminFailure'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'

/** Comptes de service de l'instance : l'identité des applications qui appellent l'API avec un jeton. */
export const AdminServiceAccountsPage = (): ReactElement => {
  const { t } = useTranslation('integrations')
  const query = useServiceAccountsQuery()
  const [creating, setCreating] = useState<boolean>(false)

  let content: ReactElement
  if (query.isError) {
    content = (
      <AdminFailure
        error={query.error}
        onRetry={(): void => void query.refetch()}
      />
    )
  } else if (query.data === undefined) {
    content = <TableSkeleton />
  } else {
    content = <AccountsTable accounts={query.data} />
  }

  return (
    <>
      <PageHeader
        title={t('accounts.title')}
        subtitle={t('accounts.subtitle')}
        actions={
          <PrimaryButton
            leftSection={<Icon name="plus" />}
            onClick={(): void => setCreating(true)}
          >
            {t('accounts.add')}
          </PrimaryButton>
        }
      />
      {content}
      <NewAccountDialog
        opened={creating}
        onClose={(): void => setCreating(false)}
      />
    </>
  )
}
