// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, Stack } from '@mantine/core'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { PasswordField } from '@/components/ui/atoms/fields/PasswordField'
import { SwitchField } from '@/components/ui/atoms/fields/SwitchField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { Card } from '@/components/ui/molecules/cards/Card'
import { CopyField } from '@/components/ui/molecules/fields/CopyField'
import { LockBadge } from '@/pages/admin/settings/LockBadge'
import classes from '@/pages/admin/settings/Settings.module.css'
import type { SsoDraft } from '@/pages/admin/settings/sso.types'
import type { SettingsSectionProps } from '@/pages/admin/settings/types'
import { settingsErrorKey } from '@/pages/setup/steps/failure.utils'
import { formatDateTime } from '@/utils/date.utils'

/** Connexion unique par OpenID Connect : émetteur, client, libellé du bouton, essai de la configuration. */
export const SsoSection = ({ view, mutations }: SettingsSectionProps<'sso'>): ReactElement => {
  const { t } = useTranslation('settings')
  const [draft, setDraft] = useState<SsoDraft>({
    issuer: view.issuer.value ?? '',
    clientId: view.clientId.value ?? '',
    clientSecret: '',
    buttonLabel: view.buttonLabel.value,
    accessRequests: view.accessRequests.value,
  })
  const [incomplete, setIncomplete] = useState<boolean>(false)
  const { saveSso: save, clearSso: clear, testSso: test } = mutations
  const locked: boolean = view.issuer.locked
  const busy: boolean = save.isPending || clear.isPending
  const secretHint: string = view.clientSecret.locked
    ? t('page.sso.secretEnvironment')
    : view.clientSecret.set && view.clientSecret.setAt !== null
      ? t('page.sso.secretSetAt', { date: formatDateTime(view.clientSecret.setAt) })
      : t('page.sso.secretNone')
  const change =
    (
      key: 'issuer' | 'clientId' | 'clientSecret' | 'buttonLabel',
    ): ((event: ChangeEvent<HTMLInputElement>) => void) =>
    (event: ChangeEvent<HTMLInputElement>): void => {
      setDraft({ ...draft, [key]: event.currentTarget.value })
      setIncomplete(false)
      save.reset()
    }

  const handleSave = (): void => {
    const missing: boolean =
      !locked &&
      (draft.issuer.trim() === '' ||
        draft.clientId.trim() === '' ||
        (draft.clientSecret === '' && !view.clientSecret.set))
    setIncomplete(missing)
    if (!missing) {
      test.reset()
      save.mutate({
        issuer: draft.issuer.trim(),
        clientId: draft.clientId.trim(),
        ...(draft.clientSecret === '' ? {} : { clientSecret: draft.clientSecret }),
        buttonLabel:
          draft.buttonLabel.trim() === '' ? view.buttonLabel.value : draft.buttonLabel.trim(),
        accessRequests: draft.accessRequests,
      })
    }
  }

  return (
    <Card
      title={t('page.sso.title')}
      description={t('page.sso.description')}
      titleBadge={
        <>
          <StatusBadge tone={view.configured ? 'ok' : 'neutral'}>
            {t(`page.sso.status.${view.configured ? 'configured' : 'none'}`)}
          </StatusBadge>
          <LockBadge locked={locked} />
        </>
      }
    >
      <Box className={classes['form']}>
        {(save.isError || clear.isError) && (
          <InlineAlert tone="danger">
            {t(`errors.${settingsErrorKey((save.error ?? clear.error) as Error)}`)}
          </InlineAlert>
        )}
        {save.isSuccess && <InlineAlert tone="ok">{t('page.saved')}</InlineAlert>}
        {incomplete && <InlineAlert tone="warn">{t('page.sso.required')}</InlineAlert>}
        <CopyField
          label={t('page.sso.callback')}
          value={view.callbackUrl}
        />
        <Stack gap="1.25rem">
          <TextField
            label={t('page.sso.issuer')}
            hint={t('page.sso.issuerHint')}
            value={draft.issuer}
            disabled={busy || locked}
            maxLength={500}
            autoComplete="off"
            onChange={change('issuer')}
          />
          <TextField
            label={t('page.sso.clientId')}
            value={draft.clientId}
            disabled={busy || locked}
            maxLength={500}
            autoComplete="off"
            onChange={change('clientId')}
          />
          <PasswordField
            label={t('page.sso.clientSecret')}
            hint={secretHint}
            value={draft.clientSecret}
            disabled={busy || locked}
            maxLength={500}
            autoComplete="new-password"
            onChange={change('clientSecret')}
          />
          <TextField
            label={t('page.sso.buttonLabel')}
            hint={t('page.sso.buttonLabelHint')}
            value={draft.buttonLabel}
            disabled={busy}
            maxLength={40}
            onChange={change('buttonLabel')}
          />
          <SwitchField
            label={t('page.sso.accessRequests')}
            hint={t('page.sso.accessRequestsHint')}
            checked={draft.accessRequests}
            disabled={busy}
            onChange={(checked: boolean): void => setDraft({ ...draft, accessRequests: checked })}
          />
        </Stack>
        {test.data !== undefined && (
          <InlineAlert tone={test.data === 'ok' ? 'ok' : 'warn'}>
            {t(`ssoTest.${test.data}`)}
          </InlineAlert>
        )}
        {test.isError && <InlineAlert tone="danger">{t('errors.generic')}</InlineAlert>}
        <Box className={classes['actions']}>
          <PrimaryButton
            loading={save.isPending}
            disabled={clear.isPending}
            onClick={handleSave}
          >
            {t('page.save')}
          </PrimaryButton>
          <SecondaryButton
            loading={test.isPending}
            disabled={busy || (draft.issuer.trim() === '' && !view.configured)}
            onClick={(): void =>
              test.mutate(draft.issuer.trim() === '' ? undefined : draft.issuer.trim())
            }
          >
            {t('page.sso.test')}
          </SecondaryButton>
          <span className={classes['spacer']} />
          {view.configured && !locked && (
            <SecondaryButton
              loading={clear.isPending}
              disabled={save.isPending}
              onClick={(): void => clear.mutate()}
            >
              {t('page.sso.clear')}
            </SecondaryButton>
          )}
        </Box>
      </Box>
    </Card>
  )
}
