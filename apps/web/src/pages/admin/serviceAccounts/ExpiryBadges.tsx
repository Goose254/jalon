// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { daysUntil, expiryState } from '@/pages/admin/integrations/tokenExpiry.utils'
import type { ExpiryBadgesProps } from '@/pages/admin/serviceAccounts/serviceAccounts.types'

/** Alerte d'échéance d'un jeton : « Expire dans N jours » dans les trente jours, « Expiré » une fois la date passée. */
export const ExpiryBadges = ({ iso }: ExpiryBadgesProps): ReactElement | null => {
  const { t } = useTranslation('integrations')
  const state = expiryState(iso)

  if (state === 'soon') {
    return (
      <StatusBadge tone="warn">{t('tokens.expiresSoon', { count: daysUntil(iso) })}</StatusBadge>
    )
  }
  if (state === 'expired') {
    return <StatusBadge tone="danger">{t('tokens.expired')}</StatusBadge>
  }

  return null
}
