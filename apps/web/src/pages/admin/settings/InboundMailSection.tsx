// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import type { InboundTestResult } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { Card } from '@/components/ui/molecules/cards/Card'
import classes from '@/pages/admin/settings/Settings.module.css'
import { InboundMailFields } from '@/pages/admin/settings/forms/InboundMailFields'
import {
  inboundDraftFrom,
  missingInboundFields,
  toInboundInput,
} from '@/pages/admin/settings/forms/inboundMail.utils'
import type { InboundMailDraft, InboundMailMissing } from '@/pages/admin/settings/forms/types'
import type { InboundMailSectionProps } from '@/pages/admin/settings/types'
import { settingsErrorKey } from '@/pages/setup/steps/failure.utils'
import { formatDateTime } from '@/utils/date.utils'

/** Courriel entrant : la boîte relevée, l'essai de connexion et la dernière relève. */
export const InboundMailSection = ({ view, mutations }: InboundMailSectionProps): ReactElement => {
  const { t } = useTranslation('settings')
  const [draft, setDraft] = useState<InboundMailDraft>(inboundDraftFrom(view))
  const [missing, setMissing] = useState<readonly InboundMailMissing[]>([])
  const { save, test } = mutations
  const passwordHint: string =
    view.password.set && view.password.setAt !== null
      ? t('page.mail.passwordSetAt', { date: formatDateTime(view.password.setAt) })
      : t('page.mail.passwordNone')
  const passwordRequired: boolean =
    save.isError && settingsErrorKey(save.error) === 'secret_required'
  const saveError: string | null = save.isError
    ? passwordRequired
      ? t('page.mailIn.passwordRequired')
      : t(`errors.${settingsErrorKey(save.error)}`)
    : null
  const testResult: InboundTestResult | undefined = test.data

  const handleSave = (): void => {
    const absent: InboundMailMissing[] = missingInboundFields(draft)
    setMissing(absent)
    if (absent.length === 0) {
      test.reset()
      save.mutate(toInboundInput(draft))
    }
  }

  return (
    <Card
      title={t('page.mailIn.title')}
      description={t('page.mailIn.description')}
      titleBadge={
        <StatusBadge tone={view.enabled.value && view.configured ? 'ok' : 'neutral'}>
          {t(
            `page.mailIn.status.${view.enabled.value && view.configured ? 'on' : view.configured ? 'off' : 'none'}`,
          )}
        </StatusBadge>
      }
    >
      <Box className={classes['form']}>
        {saveError !== null && <InlineAlert tone="danger">{saveError}</InlineAlert>}
        {save.isSuccess && <InlineAlert tone="ok">{t('page.saved')}</InlineAlert>}
        <InlineAlert tone="info">{t('page.mailIn.trust')}</InlineAlert>
        <InlineAlert tone="warn">{t('page.mailIn.headerWarning')}</InlineAlert>
        <InboundMailFields
          draft={draft}
          passwordHint={passwordHint}
          missing={passwordRequired ? [...missing, 'password'] : missing}
          disabled={save.isPending}
          onChange={(next: InboundMailDraft): void => {
            setDraft(next)
            save.reset()
          }}
        />
        <p className={classes['poll']}>
          {view.lastPoll === null
            ? t('page.mailIn.never')
            : t('page.mailIn.lastPollValue', {
                date: formatDateTime(view.lastPoll.at),
                result: t(`page.mailIn.pollResults.${view.lastPoll.result}`),
                count: view.lastPoll.processed,
              })}
        </p>
        {testResult !== undefined && (
          <InlineAlert tone={testResult === 'ok' ? 'ok' : 'warn'}>
            {t(`mailInTest.${testResult}`)}
          </InlineAlert>
        )}
        {test.isError && <InlineAlert tone="danger">{t('errors.generic')}</InlineAlert>}
        <Box className={classes['actions']}>
          <PrimaryButton
            loading={save.isPending}
            onClick={handleSave}
          >
            {t('page.save')}
          </PrimaryButton>
          <SecondaryButton
            loading={test.isPending}
            disabled={!view.configured || save.isPending}
            onClick={(): void => test.mutate()}
          >
            {t('page.mailIn.test')}
          </SecondaryButton>
        </Box>
      </Box>
    </Card>
  )
}
