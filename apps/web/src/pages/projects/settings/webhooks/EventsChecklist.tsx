// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import type { WebhookEvent } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { CheckField } from '@/components/ui/atoms/fields/CheckField'
import classes from '@/pages/projects/settings/webhooks/Webhooks.module.css'
import { EVENT_GROUPS } from '@/pages/projects/settings/webhooks/webhooks.constants'
import type {
  EventGroup,
  EventsChecklistProps,
} from '@/pages/projects/settings/webhooks/webhooks.types'

/** Événements à choisir, par groupe (tickets, versions, pages), avec leur description et « tout sélectionner » par groupe. */
export const EventsChecklist = ({
  selected,
  error,
  onChange,
}: EventsChecklistProps): ReactElement => {
  const { t } = useTranslation('integrations')

  const setGroup = (group: EventGroup, on: boolean): void => {
    const next: Set<WebhookEvent> = new Set<WebhookEvent>(selected)
    group.events.forEach(
      (event: WebhookEvent): void => void (on ? next.add(event) : next.delete(event)),
    )
    onChange(next)
  }

  const setEvent = (event: WebhookEvent, on: boolean): void => {
    const next: Set<WebhookEvent> = new Set<WebhookEvent>(selected)
    if (on) {
      next.add(event)
    } else {
      next.delete(event)
    }
    onChange(next)
  }

  return (
    <Box className={classes['form']}>
      {EVENT_GROUPS.map((group: EventGroup): ReactElement => {
        const all: boolean = group.events.every((event: WebhookEvent): boolean =>
          selected.has(event),
        )

        return (
          <fieldset
            key={group.id}
            className={classes['group']}
          >
            <legend className={classes['groupLegend']}>
              <span>{t(`webhooks.groups.${group.id}`)}</span>
              <button
                type="button"
                className={classes['groupAll']}
                onClick={(): void => setGroup(group, !all)}
              >
                {all ? t('webhooks.dialog.clearGroup') : t('webhooks.dialog.selectGroup')}
              </button>
            </legend>
            <ul className={classes['items']}>
              {group.events.map((event: WebhookEvent): ReactElement => (
                <li key={event}>
                  <CheckField
                    label={t(`webhooks.events.${event}.label`)}
                    hint={t(`webhooks.events.${event}.description`)}
                    checked={selected.has(event)}
                    onChange={(checked: boolean): void => setEvent(event, checked)}
                  />
                </li>
              ))}
            </ul>
          </fieldset>
        )
      })}
      {error !== undefined && (
        <p
          className={classes['note']}
          role="alert"
        >
          {error}
        </p>
      )}
    </Box>
  )
}
