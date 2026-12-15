// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'

/** Mention « Invité » d'un compte extérieur, posée à côté de son nom chez les membres. */
export const GuestBadge = (): ReactElement => {
  const { t } = useTranslation()

  return <StatusBadge tone="outline">{t('guestShell.badge')}</StatusBadge>
}
