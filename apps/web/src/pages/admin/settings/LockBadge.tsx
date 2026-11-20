// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import type { LockBadgeProps } from '@/pages/admin/settings/types'

/** Pastille d'une valeur que la configuration du serveur impose : elle se lit ici, elle ne se change pas ici. */
export const LockBadge = ({ locked }: LockBadgeProps): ReactElement | null =>
  locked ? <LockedBadge /> : null

const LockedBadge = (): ReactElement => {
  const { t } = useTranslation('settings')

  return <StatusBadge tone="info">{t('lock.badge')}</StatusBadge>
}
