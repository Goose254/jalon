// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import classes from '@/pages/admin/integrations/Integrations.module.css'
import type { TokenCellProps } from '@/pages/admin/integrations/integrations.types'
import { daysUntil, expiryState } from '@/pages/admin/integrations/tokenExpiry.utils'
import { formatShortDate } from '@/utils/date.utils'

/** Jeton d'une connexion : masque et quatre derniers caractères, puis son expiration, signalée trente jours avant. */
export const TokenCell = ({ connection }: TokenCellProps): ReactElement => {
  const { t } = useTranslation('gitlab')
  const state = expiryState(connection.tokenExpiresAt)

  return (
    <span className={classes['token']}>
      <span className={classes['tokenValue']}>
        <span className="jl-sr-only">{t('admin.table.tokenEnds')}</span>
        <span
          className={classes['mask']}
          aria-hidden="true"
        />
        <span className="jl-mono">{connection.tokenHint}</span>
      </span>
      <span className={classes['expiry']}>
        {connection.tokenExpiresAt === null ? (
          <span className={classes['muted']}>{t('admin.table.noExpiry')}</span>
        ) : (
          <>
            <span className={classes['muted']}>
              {t('admin.table.expiresOn', { date: formatShortDate(connection.tokenExpiresAt) })}
            </span>
            {state === 'soon' && (
              <StatusBadge tone="warn">
                {t('admin.table.expiresSoon', { count: daysUntil(connection.tokenExpiresAt) })}
              </StatusBadge>
            )}
            {state === 'expired' && (
              <StatusBadge tone="danger">{t('admin.table.expired')}</StatusBadge>
            )}
          </>
        )}
      </span>
    </span>
  )
}
