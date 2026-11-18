// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { useTokensQuery } from '@/hooks/integrations/useServiceAccounts'
import classes from '@/pages/admin/serviceAccounts/ServiceAccounts.module.css'
import type { AccountCellProps } from '@/pages/admin/serviceAccounts/serviceAccounts.types'
import { lastUse } from '@/pages/admin/serviceAccounts/tokens.utils'
import { formatRelative } from '@/utils/date.utils'

/** Dernière utilisation d'un jeton du compte. */
export const LastUsedCell = ({ accountId }: AccountCellProps): ReactElement => {
  const { t } = useTranslation('integrations')
  const query = useTokensQuery(accountId)
  if (query.data === undefined) {
    return (
      <span className={classes['muted']}>{query.isError ? t('accounts.table.unknown') : ''}</span>
    )
  }
  const used: string | null = lastUse(query.data)

  return (
    <span className={classes['muted']}>
      {used === null ? t('accounts.table.neverUsed') : formatRelative(used)}
    </span>
  )
}
