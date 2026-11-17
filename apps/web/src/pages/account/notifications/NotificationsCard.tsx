// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { SwitchField } from '@/components/ui/atoms/fields/SwitchField'
import { Card } from '@/components/ui/molecules/cards/Card'
import { CardBody } from '@/components/ui/molecules/cards/CardBody'
import { useUpdatePreferences } from '@/hooks/notifications/useNotificationMutations'
import { useNotificationPreferences } from '@/hooks/notifications/useNotificationQueries'
import { CardState } from '@/pages/account/security/CardState'
import classes from '@/pages/account/security/Security.module.css'
import type { NotificationPreferences } from '@/types/notifications/notifications.types'

/**
 * Courriels de notification : un interrupteur par événement, enregistré dès qu'on le bascule. Pendant
 * l'enregistrement l'interrupteur montre déjà la valeur demandée ; un refus la ramène à celle du serveur.
 */
export const NotificationsCard = (): ReactElement => {
  const { t } = useTranslation('account')
  const preferences = useNotificationPreferences()
  const update = useUpdatePreferences()

  if (preferences.isPending || preferences.isError) {
    return (
      <Card
        title={t('notifications.title')}
        description={t('notifications.description')}
      >
        <CardState
          failed={preferences.isError}
          onRetry={(): void => void preferences.refetch()}
        />
      </Card>
    )
  }

  const shown = (name: keyof NotificationPreferences): boolean =>
    update.isPending && update.variables[name] !== undefined
      ? update.variables[name]
      : preferences.data[name]
  const toggle =
    (name: keyof NotificationPreferences): ((checked: boolean) => void) =>
    (checked: boolean): void =>
      update.mutate({ [name]: checked })

  return (
    <Card
      title={t('notifications.title')}
      description={t('notifications.description')}
    >
      <CardBody>
        <Box
          component="fieldset"
          className={classes['switches']}
        >
          <legend className="jl-sr-only">{t('notifications.groupLabel')}</legend>
          <SwitchField
            label={t('notifications.emailOnAssignment')}
            hint={t('notifications.emailOnAssignmentHint')}
            checked={shown('emailOnAssignment')}
            onChange={toggle('emailOnAssignment')}
          />
          <SwitchField
            label={t('notifications.emailOnMention')}
            hint={t('notifications.emailOnMentionHint')}
            checked={shown('emailOnMention')}
            onChange={toggle('emailOnMention')}
          />
        </Box>
        <Box
          className={classes['switchStatus']}
          role="status"
        >
          {update.isSuccess && <span className={classes['note']}>{t('notifications.saved')}</span>}
        </Box>
        {update.isError && <InlineAlert tone="danger">{t('notifications.failed')}</InlineAlert>}
      </CardBody>
    </Card>
  )
}
