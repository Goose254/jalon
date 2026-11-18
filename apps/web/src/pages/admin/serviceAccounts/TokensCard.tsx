// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { Card } from '@/components/ui/molecules/cards/Card'
import { useAccountGrantsQuery, useTokensQuery } from '@/hooks/integrations/useServiceAccounts'
import { RevokeTokenDialog } from '@/pages/admin/serviceAccounts/RevokeTokenDialog'
import classes from '@/pages/admin/serviceAccounts/ServiceAccounts.module.css'
import { TokenDialog } from '@/pages/admin/serviceAccounts/TokenDialog'
import { TokensTable } from '@/pages/admin/serviceAccounts/TokensTable'
import type { AccountCardProps } from '@/pages/admin/serviceAccounts/serviceAccounts.types'
import { targetsOf } from '@/pages/admin/serviceAccounts/tokenForm.utils'
import { AdminFailure } from '@/pages/admin/shared/AdminFailure'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import { useDialogTarget } from '@/pages/projects/settings/shared/useDialogTarget'
import type {
  ApiToken,
  GrantTarget,
  ServiceAccountGrant,
} from '@/types/integrations/serviceAccounts.types'

const NO_GRANTS: readonly ServiceAccountGrant[] = []

/** Jetons du compte : création (valeur montrée une fois), restriction, échéance et révocation. */
export const TokensCard = ({ account }: AccountCardProps): ReactElement => {
  const { t } = useTranslation('integrations')
  const query = useTokensQuery(account.id)
  const grants = useAccountGrantsQuery(account.id)
  const [creating, setCreating] = useState<boolean>(false)
  const revocation = useDialogTarget<ApiToken>()
  const list: readonly ServiceAccountGrant[] = grants.data ?? NO_GRANTS
  const names: Map<string, string> = new Map<string, string>(
    [...targetsOf(list, 'project'), ...targetsOf(list, 'space')].map(
      (target: GrantTarget): [string, string] => [target.id, `${target.key} - ${target.name}`],
    ),
  )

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
      <TokensTable
        tokens={query.data}
        names={names}
        onRevoke={(token: ApiToken): void => revocation.open(token)}
      />
    )
  }

  return (
    <Card
      title={t('tokens.title')}
      description={t('tokens.description')}
      action={
        <PrimaryButton
          size="sm"
          leftSection={<Icon name="plus" />}
          disabled={!account.active}
          onClick={(): void => setCreating(true)}
        >
          {t('tokens.add')}
        </PrimaryButton>
      }
    >
      {!account.active && (
        <Box className={classes['padded']}>
          <p className={classes['note']}>{t('tokens.inactive')}</p>
        </Box>
      )}
      {content}
      <TokenDialog
        account={account}
        grants={list}
        opened={creating}
        onClose={(): void => setCreating(false)}
      />
      <RevokeTokenDialog
        accountId={account.id}
        token={revocation.item}
        opened={revocation.opened}
        onClose={revocation.close}
      />
    </Card>
  )
}
