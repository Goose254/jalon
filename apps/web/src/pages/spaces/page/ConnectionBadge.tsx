// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import type { StatusTone } from '@/components/ui/atoms/types/feedback.types'
import type { CollabStatus } from '@/components/ui/organisms/types/pageEditor.types'
import type { ConnectionBadgeProps } from '@/pages/spaces/page/page.types'

const TONES: Record<CollabStatus, StatusTone> = {
  connecting: 'neutral',
  connected: 'ok',
  reconnecting: 'warn',
  offline: 'danger',
  stopped: 'danger',
}

/** État de la connexion de co-édition en toutes lettres, et le badge de lecture seule quand le serveur ne laisse que lire. */
export const ConnectionBadge = ({ status, readOnly }: ConnectionBadgeProps): ReactElement => {
  const { t } = useTranslation('spaces')

  return (
    <>
      {readOnly && <StatusBadge tone="info">{t('page.readOnly')}</StatusBadge>}
      <span
        role="status"
        data-collab-status={status}
      >
        <StatusBadge tone={TONES[status]}>{t(`page.connection.${status}`)}</StatusBadge>
      </span>
    </>
  )
}
