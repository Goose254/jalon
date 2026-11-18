// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'

/** Mention « Application » d'un compte de service, posée à côté de son nom. */
export const ApplicationBadge = (): ReactElement => {
  const { t } = useTranslation()

  return <StatusBadge tone="outline">{t('ui.application')}</StatusBadge>
}
