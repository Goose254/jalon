// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { DIGEST_HOUR, NOTIFICATION_PREFERENCE_KINDS } from '@jalon/shared'
import type { NotificationPreferenceKind } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { SwitchField } from '@/components/ui/atoms/fields/SwitchField'
import { Card } from '@/components/ui/molecules/cards/Card'
import { useUpdatePreferences } from '@/hooks/notifications/useNotificationMutations'
import { useNotificationPreferences } from '@/hooks/notifications/useNotificationQueries'
import classes from '@/pages/account/Account.module.css'
import { NotificationKindRow } from '@/pages/account/notifications/NotificationKindRow'
import pageClasses from '@/pages/account/notifications/Notifications.module.css'
import { CardState } from '@/pages/account/security/CardState'
import type {
  ChannelPreference,
  NotificationPreferences,
} from '@/types/notifications/notifications.types'

/**
 * Notifications : pour chaque événement, l'application et le courriel, et le résumé quotidien. Chaque interrupteur est
 * enregistré dès qu'on le bascule ; pendant l'enregistrement il montre déjà la valeur demandée, et un refus le ramène à
 * celle du serveur.
 */
export const NotificationsPage = (): ReactElement => {
  const { t } = useTranslation('account')
  const preferences = useNotificationPreferences()
  const update = useUpdatePreferences()

  if (preferences.isPending || preferences.isError) {
    return (
      <Box className={classes['stack']}>
        <Card
          title={t('notifications.title')}
          description={t('notifications.description')}
        >
          <CardState
            failed={preferences.isError}
            onRetry={(): void => void preferences.refetch()}
          />
        </Card>
      </Box>
    )
  }

  const data: NotificationPreferences = preferences.data
  const pending = update.isPending ? update.variables : undefined
  const shownKind = (kind: NotificationPreferenceKind): ChannelPreference => ({
    ...data.kinds[kind],
    ...pending?.kinds?.[kind],
  })
  const shownDigest: boolean = pending?.digest ?? data.digest

  return (
    <Box className={classes['stack']}>
      <Card
        title={t('notifications.title')}
        description={t('notifications.description')}
      >
        {NOTIFICATION_PREFERENCE_KINDS.map((kind: NotificationPreferenceKind): ReactElement => (
          <NotificationKindRow
            key={kind}
            kind={kind}
            inApp={shownKind(kind).inApp}
            email={shownKind(kind).email}
            onChange={(change: Partial<ChannelPreference>): void =>
              update.mutate({ kinds: { [kind]: change } })
            }
          />
        ))}
        <Box
          className={pageClasses['status']}
          role="status"
        >
          {update.isSuccess && (
            <span className={pageClasses['note']}>{t('notifications.saved')}</span>
          )}
        </Box>
        {update.isError && (
          <Box className={pageClasses['status']}>
            <InlineAlert tone="danger">{t('notifications.failed')}</InlineAlert>
          </Box>
        )}
      </Card>
      <Card
        title={t('notifications.digest.title')}
        description={t('notifications.digest.description', { hour: DIGEST_HOUR })}
      >
        <Box className={pageClasses['digest']}>
          <SwitchField
            label={t('notifications.digest.label')}
            checked={shownDigest}
            onChange={(checked: boolean): void => update.mutate({ digest: checked })}
          />
        </Box>
        <Box className={pageClasses['digest']}>
          <p className={pageClasses['note']}>{t('notifications.own')}</p>
          <p className={pageClasses['note']}>{t('notifications.scope')}</p>
        </Box>
      </Card>
    </Box>
  )
}
