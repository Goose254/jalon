// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import type { StatusTone } from '@/components/ui/atoms/types/feedback.types'
import type { VersionStateBadgeProps } from '@/pages/projects/releases/shared/shared.types'

const STATE_TONE: Record<VersionStateBadgeProps['state'], StatusTone> = {
  unreleased: 'info',
  released: 'ok',
  archived: 'neutral',
}

/** État d'une version en toutes lettres, dans une pastille dont le ton le redouble. */
export const VersionStateBadge = ({ state }: VersionStateBadgeProps): ReactElement => {
  const { t } = useTranslation('releases')

  return <StatusBadge tone={STATE_TONE[state]}>{t(`states.${state}`)}</StatusBadge>
}
