// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DangerButton } from '@/components/ui/atoms/buttons/DangerButton'
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { PageHeader } from '@/components/ui/molecules/cards/PageHeader'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { useServiceAccountQuery } from '@/hooks/integrations/useServiceAccounts'
import { AccountInfoCard } from '@/pages/admin/serviceAccounts/AccountInfoCard'
import { ActivationDialog } from '@/pages/admin/serviceAccounts/ActivationDialog'
import { ApiHelpCard } from '@/pages/admin/serviceAccounts/ApiHelpCard'
import { DeleteAccountDialog } from '@/pages/admin/serviceAccounts/DeleteAccountDialog'
import { GrantsCard } from '@/pages/admin/serviceAccounts/GrantsCard'
import classes from '@/pages/admin/serviceAccounts/ServiceAccounts.module.css'
import { TokensCard } from '@/pages/admin/serviceAccounts/TokensCard'
import { AdminFailure } from '@/pages/admin/shared/AdminFailure'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import { ROUTES } from '@/router/constants'
import { statusOf } from '@/services/api/error.utils'
import type { ServiceAccountDetail } from '@/types/integrations/serviceAccounts.types'

/** Détail d'un compte de service : description, état, accords, jetons et aide d'emploi de l'API. */
export const ServiceAccountDetailPage = (): ReactElement => {
  const { t } = useTranslation('integrations')
  const { accountId = '' } = useParams()
  const navigate = useNavigate()
  const query = useServiceAccountQuery(accountId)
  const [activation, setActivation] = useState<boolean>(false)
  const [deletion, setDeletion] = useState<boolean>(false)
  const account: ServiceAccountDetail | undefined = query.data

  const back: ReactElement = (
    <Link
      className={classes['back']}
      to={ROUTES.adminServiceAccounts}
    >
      {t('detail.back')}
    </Link>
  )

  if (query.isError && statusOf(query.error) === 404) {
    return (
      <>
        {back}
        <EmptyState
          title={t('detail.notFound.title')}
          description={t('detail.notFound.text')}
        />
      </>
    )
  }
  if (query.isError) {
    return (
      <>
        {back}
        <AdminFailure
          error={query.error}
          onRetry={(): void => void query.refetch()}
        />
      </>
    )
  }
  if (account === undefined) {
    return (
      <>
        {back}
        <TableSkeleton />
      </>
    )
  }

  return (
    <>
      {back}
      <PageHeader
        title={account.name}
        subtitle={account.description === '' ? t('detail.noDescription') : account.description}
        eyebrow={
          <StatusBadge tone={account.active ? 'ok' : 'neutral'}>
            {account.active ? t('accounts.state.active') : t('accounts.state.deactivated')}
          </StatusBadge>
        }
        actions={
          <Box className={classes['actions']}>
            <DefaultButton onClick={(): void => setActivation(true)}>
              {account.active ? t('detail.deactivate.open') : t('detail.reactivate.open')}
            </DefaultButton>
            <DangerButton onClick={(): void => setDeletion(true)}>
              {t('common.delete')}
            </DangerButton>
          </Box>
        }
      />
      <Box className={classes['stack']}>
        <AccountInfoCard
          key={`${account.id}-${account.name}-${account.description}`}
          account={account}
        />
        <GrantsCard account={account} />
        <TokensCard account={account} />
        <ApiHelpCard />
      </Box>
      <ActivationDialog
        account={account}
        opened={activation}
        onClose={(): void => setActivation(false)}
      />
      <DeleteAccountDialog
        account={account}
        opened={deletion}
        onClose={(): void => setDeletion(false)}
        onDone={(): void => void navigate(ROUTES.adminServiceAccounts)}
      />
    </>
  )
}
