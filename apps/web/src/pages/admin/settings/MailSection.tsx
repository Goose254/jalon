// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { CheckField } from '@/components/ui/atoms/fields/CheckField'
import { Card } from '@/components/ui/molecules/cards/Card'
import { LockBadge } from '@/pages/admin/settings/LockBadge'
import classes from '@/pages/admin/settings/Settings.module.css'
import { MailFields } from '@/pages/admin/settings/forms/MailFields'
import {
  mailDraftFrom,
  missingMailFields,
  toMailInput,
} from '@/pages/admin/settings/forms/draft.utils'
import type { MailDraft } from '@/pages/admin/settings/forms/types'
import type { SettingsSectionProps } from '@/pages/admin/settings/types'
import { settingsErrorKey } from '@/pages/setup/steps/failure.utils'
import { formatDateTime } from '@/utils/date.utils'

/** Courrier sortant : serveur, expéditeur, essai vers l'administrateur connecté, suppression. */
export const MailSection = ({ view, mutations }: SettingsSectionProps<'mail'>): ReactElement => {
  const { t } = useTranslation('settings')
  const [draft, setDraft] = useState<MailDraft>(mailDraftFrom(view))
  const [missing, setMissing] = useState<readonly (keyof MailDraft)[]>([])
  const [clearPassword, setClearPassword] = useState<boolean>(false)
  const { saveMail: save, clearMail: clear, testMail: test } = mutations
  const serverLocked: boolean = view.host.locked
  const senderLocked: boolean = view.fromAddress.locked
  const busy: boolean = save.isPending || clear.isPending
  const passwordHint: string = view.password.locked
    ? t('page.mail.passwordEnvironment')
    : view.password.set && view.password.setAt !== null
      ? t('page.mail.passwordSetAt', { date: formatDateTime(view.password.setAt) })
      : t('page.mail.passwordNone')

  const handleSave = (): void => {
    const absent: (keyof MailDraft)[] = serverLocked ? [] : missingMailFields(draft)
    setMissing(absent)
    if (absent.length === 0) {
      test.reset()
      save.mutate(clearPassword ? { ...toMailInput(draft), password: null } : toMailInput(draft), {
        onSuccess: (): void => setClearPassword(false),
      })
    }
  }

  return (
    <Card
      title={t('page.mail.title')}
      description={t('page.mail.description')}
      titleBadge={
        <>
          <StatusBadge tone={view.configured ? 'ok' : 'neutral'}>
            {t(`page.mail.status.${view.configured ? 'configured' : 'none'}`)}
          </StatusBadge>
          <LockBadge locked={serverLocked || senderLocked} />
        </>
      }
    >
      <Box className={classes['form']}>
        {(save.isError || clear.isError) && (
          <InlineAlert tone="danger">
            {settingsErrorKey((save.error ?? clear.error) as Error) === 'secret_required'
              ? t('page.mail.passwordRequired')
              : t(`errors.${settingsErrorKey((save.error ?? clear.error) as Error)}`)}
          </InlineAlert>
        )}
        {save.isSuccess && <InlineAlert tone="ok">{t('page.saved')}</InlineAlert>}
        <MailFields
          draft={draft}
          copy="page.mail"
          serverLocked={serverLocked}
          senderLocked={senderLocked}
          passwordSet={view.password.set}
          passwordHint={passwordHint}
          missing={missing}
          disabled={busy}
          onChange={(next: MailDraft): void => {
            setDraft(next)
            save.reset()
          }}
        />
        {view.password.set && !view.password.locked && !serverLocked && (
          <CheckField
            label={t('page.mail.clearPassword')}
            checked={clearPassword}
            onChange={setClearPassword}
          />
        )}
        {test.data !== undefined && (
          <InlineAlert tone={test.data === 'delivered' ? 'ok' : 'warn'}>
            {test.data === 'delivered'
              ? t('page.mail.testDelivered')
              : t(`mailTest.${test.data}`, { to: '' })}
          </InlineAlert>
        )}
        {test.isError && <InlineAlert tone="danger">{t('errors.generic')}</InlineAlert>}
        <Box className={classes['actions']}>
          {!(serverLocked && senderLocked) && (
            <PrimaryButton
              loading={save.isPending}
              disabled={clear.isPending}
              onClick={handleSave}
            >
              {t('page.save')}
            </PrimaryButton>
          )}
          <SecondaryButton
            loading={test.isPending}
            disabled={!view.configured || busy}
            onClick={(): void => test.mutate()}
          >
            {t('page.mail.test')}
          </SecondaryButton>
          <span className={classes['spacer']} />
          {view.configured && !serverLocked && (
            <SecondaryButton
              loading={clear.isPending}
              disabled={save.isPending}
              onClick={(): void => clear.mutate()}
            >
              {t('page.mail.clear')}
            </SecondaryButton>
          )}
        </Box>
      </Box>
    </Card>
  )
}
