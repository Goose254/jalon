// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { useAccountGrantsQuery } from '@/hooks/integrations/useServiceAccounts'
import classes from '@/pages/admin/serviceAccounts/ServiceAccounts.module.css'
import type { AccountCellProps } from '@/pages/admin/serviceAccounts/serviceAccounts.types'

/** Nombre d'accords d'un compte, lu dans sa liste d'accords (la liste des comptes ne le porte pas). */
export const GrantCountCell = ({ accountId }: AccountCellProps): ReactElement => {
  const { t } = useTranslation('integrations')
  const query = useAccountGrantsQuery(accountId)

  if (query.data === undefined) {
    return (
      <span className={classes['muted']}>{query.isError ? t('accounts.table.unknown') : ''}</span>
    )
  }

  return <span>{t('accounts.table.grantCount', { count: query.data.length })}</span>
}
