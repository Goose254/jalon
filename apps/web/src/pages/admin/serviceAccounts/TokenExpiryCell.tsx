// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { ExpiryBadges } from '@/pages/admin/serviceAccounts/ExpiryBadges'
import classes from '@/pages/admin/serviceAccounts/ServiceAccounts.module.css'
import type { TokenExpiryCellProps } from '@/pages/admin/serviceAccounts/serviceAccounts.types'
import { formatShortDate } from '@/utils/date.utils'

/** Échéance la plus proche des jetons actifs d'un compte, signalée trente jours avant la date. */
export const TokenExpiryCell = ({ iso }: TokenExpiryCellProps): ReactElement => {
  const { t } = useTranslation('integrations')
  if (iso === null) {
    return <span className={classes['muted']}>{t('accounts.table.noToken')}</span>
  }

  return (
    <span className={classes['cell']}>
      <span className={classes['muted']}>{formatShortDate(iso)}</span>
      <ExpiryBadges iso={iso} />
    </span>
  )
}
