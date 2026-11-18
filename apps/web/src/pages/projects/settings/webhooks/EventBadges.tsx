// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import type { WebhookEvent } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import classes from '@/pages/projects/settings/webhooks/Webhooks.module.css'
import { VISIBLE_EVENT_BADGES } from '@/pages/projects/settings/webhooks/webhooks.constants'
import type { EventBadgesProps } from '@/pages/projects/settings/webhooks/webhooks.types'

/** Événements d'un webhook en pastilles ; au-delà de trois, un compteur dont l'infobulle liste le reste. */
export const EventBadges = ({ events }: EventBadgesProps): ReactElement => {
  const { t } = useTranslation('integrations')
  const hidden: readonly WebhookEvent[] = events.slice(VISIBLE_EVENT_BADGES)

  return (
    <Box className={classes['events']}>
      {events.slice(0, VISIBLE_EVENT_BADGES).map((event: WebhookEvent): ReactElement => (
        <StatusBadge
          key={event}
          tone="outline"
        >
          {t(`webhooks.events.${event}.label`)}
        </StatusBadge>
      ))}
      {hidden.length > 0 && (
        <span
          title={hidden
            .map((event: WebhookEvent): string => t(`webhooks.events.${event}.label`))
            .join(', ')}
        >
          <StatusBadge tone="neutral">
            {t('webhooks.table.moreEvents', { count: hidden.length })}
          </StatusBadge>
        </span>
      )}
    </Box>
  )
}
