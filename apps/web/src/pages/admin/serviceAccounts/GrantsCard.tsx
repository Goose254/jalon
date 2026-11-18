// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { Card } from '@/components/ui/molecules/cards/Card'
import { useAccountGrantsQuery } from '@/hooks/integrations/useServiceAccounts'
import { AddGrantDialog } from '@/pages/admin/serviceAccounts/AddGrantDialog'
import { GrantsTable } from '@/pages/admin/serviceAccounts/GrantsTable'
import { RemoveGrantDialog } from '@/pages/admin/serviceAccounts/RemoveGrantDialog'
import classes from '@/pages/admin/serviceAccounts/ServiceAccounts.module.css'
import type { AccountCardProps } from '@/pages/admin/serviceAccounts/serviceAccounts.types'
import { AdminFailure } from '@/pages/admin/shared/AdminFailure'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import { useDialogTarget } from '@/pages/projects/settings/shared/useDialogTarget'
import type { ServiceAccountGrant } from '@/types/integrations/serviceAccounts.types'

/** Accords du compte : les rôles qu'il tient sur des projets et des espaces autonomes, jamais sur l'instance. */
export const GrantsCard = ({ account }: AccountCardProps): ReactElement => {
  const { t } = useTranslation('integrations')
  const query = useAccountGrantsQuery(account.id)
  const [adding, setAdding] = useState<boolean>(false)
  const removal = useDialogTarget<ServiceAccountGrant>()

  let content: ReactElement
  if (query.isError) {
    content = (
      <Box className={classes['padded']}>
        <AdminFailure
          error={query.error}
          onRetry={(): void => void query.refetch()}
        />
      </Box>
    )
  } else if (query.data === undefined) {
    content = <TableSkeleton rows={2} />
  } else {
    content = (
      <GrantsTable
        grants={query.data}
        onRemove={(grant: ServiceAccountGrant): void => removal.open(grant)}
      />
    )
  }

  return (
    <Card
      title={t('grants.title')}
      description={t('grants.description')}
      action={
        <PrimaryButton
          size="sm"
          leftSection={<Icon name="plus" />}
          disabled={!account.active}
          onClick={(): void => setAdding(true)}
        >
          {t('grants.add.open')}
        </PrimaryButton>
      }
    >
      <Box className={classes['padded']}>
        <p className={classes['note']}>{t('grants.restriction')}</p>
        {!account.active && <p className={classes['note']}>{t('grants.inactive')}</p>}
      </Box>
      {content}
      <AddGrantDialog
        account={account}
        opened={adding}
        onClose={(): void => setAdding(false)}
      />
      <RemoveGrantDialog
        accountId={account.id}
        grant={removal.item}
        opened={removal.opened}
        onClose={removal.close}
      />
    </Card>
  )
}
