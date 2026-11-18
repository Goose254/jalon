// -- Imports bibliothèques --
import type { ChangeEvent, ReactElement, SyntheticEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { WEBHOOK_NAME_MAX, WEBHOOK_URL_MAX, type WebhookEvent } from '@jalon/shared'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { SwitchField } from '@/components/ui/atoms/fields/SwitchField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { IntegrationError } from '@/pages/integrations/IntegrationError'
import { EventsChecklist } from '@/pages/projects/settings/webhooks/EventsChecklist'
import classes from '@/pages/projects/settings/webhooks/Webhooks.module.css'
import type { WebhookFormProps } from '@/pages/projects/settings/webhooks/webhooks.types'
import { ROUTES } from '@/router/constants'
import {
  integrationErrorKey,
  type IntegrationErrorKey,
} from '@/services/integrations/failure.utils'

/** Raisons de refus qui visent le champ de l'adresse. */
const URL_FAILURES: readonly IntegrationErrorKey[] = [
  'url_invalid',
  'url_https_required',
  'url_private_network',
  'host_not_allowed',
]

/** Formulaire d'un webhook : nom, adresse, événements et activation à la création. */
export const WebhookForm = ({
  draft,
  missing,
  error,
  canOpenDestinations,
  editing,
  onChange,
  onSubmit,
}: WebhookFormProps): ReactElement => {
  const { t } = useTranslation('integrations')
  const key: IntegrationErrorKey | null = error === null ? null : integrationErrorKey(error)
  const urlFailed: boolean = key !== null && URL_FAILURES.includes(key)

  return (
    <form
      className={classes['form']}
      noValidate
      autoComplete="off"
      onSubmit={(event: SyntheticEvent<HTMLFormElement>): void => {
        event.preventDefault()
        onSubmit()
      }}
    >
      <TextField
        label={t('webhooks.dialog.name')}
        autoComplete="off"
        maxLength={WEBHOOK_NAME_MAX}
        data-autofocus
        value={draft.name}
        error={missing === 'name' ? t('webhooks.dialog.nameMissing') : undefined}
        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
          onChange({ ...draft, name: event.currentTarget.value })
        }
      />
      <TextField
        label={t('webhooks.dialog.url')}
        hint={t('webhooks.dialog.urlHint')}
        placeholder={t('webhooks.dialog.urlPlaceholder')}
        autoComplete="off"
        type="url"
        maxLength={WEBHOOK_URL_MAX}
        value={draft.url}
        error={
          missing === 'url'
            ? t('webhooks.dialog.urlMissing')
            : urlFailed && key !== null
              ? t(`errors.${key}`)
              : undefined
        }
        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
          onChange({ ...draft, url: event.currentTarget.value })
        }
      />
      {key === 'host_not_allowed' && (
        <InlineAlert tone="info">
          {t('webhooks.dialog.hostNotAllowed')}{' '}
          {canOpenDestinations && (
            <Link to={ROUTES.adminIntegrations}>{t('webhooks.dialog.openDestinations')}</Link>
          )}
        </InlineAlert>
      )}
      <EventsChecklist
        selected={draft.events}
        error={missing === 'events' ? t('webhooks.dialog.eventsMissing') : undefined}
        onChange={(events: ReadonlySet<WebhookEvent>): void => onChange({ ...draft, events })}
      />
      {!editing && (
        <SwitchField
          label={t('webhooks.dialog.enabled')}
          hint={t('webhooks.dialog.enabledHint')}
          checked={draft.enabled}
          onChange={(enabled: boolean): void => onChange({ ...draft, enabled })}
        />
      )}
      {error !== null && !urlFailed && <IntegrationError error={error} />}
    </form>
  )
}
