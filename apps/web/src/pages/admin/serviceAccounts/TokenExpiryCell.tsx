// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { useTokensQuery } from '@/hooks/integrations/useServiceAccounts'
import { ExpiryBadges } from '@/pages/admin/serviceAccounts/ExpiryBadges'
import classes from '@/pages/admin/serviceAccounts/ServiceAccounts.module.css'
import type { AccountCellProps } from '@/pages/admin/serviceAccounts/serviceAccounts.types'
import { soonestExpiry } from '@/pages/admin/serviceAccounts/tokens.utils'
import type { ApiToken } from '@/types/integrations/serviceAccounts.types'
import { formatShortDate } from '@/utils/date.utils'

/** Échéance la plus proche des jetons d'un compte, signalée trente jours avant la date et une fois dépassée. */
export const TokenExpiryCell = ({ accountId }: AccountCellProps): ReactElement => {
  const { t } = useTranslation('integrations')
  const query = useTokensQuery(accountId)
  if (query.data === undefined) {
    return (
      <span className={classes['muted']}>{query.isError ? t('accounts.table.unknown') : ''}</span>
    )
  }
  const token: ApiToken | null = soonestExpiry(query.data)
  if (token === null) {
    return <span className={classes['muted']}>{t('accounts.table.noToken')}</span>
  }

  return (
    <span className={classes['cell']}>
      <span className={classes['muted']}>{formatShortDate(token.expiresAt)}</span>
      <ExpiryBadges iso={token.expiresAt} />
    </span>
  )
}
