// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import type { MailTestResult } from '@jalon/shared'
import { Box, Stack } from '@mantine/core'
import { useMutation, type UseMutationResult } from '@tanstack/react-query'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { MailFields } from '@/pages/admin/settings/forms/MailFields'
import {
  emptyMailDraft,
  missingMailFields,
  toMailInput,
} from '@/pages/admin/settings/forms/draft.utils'
import type { MailDraft } from '@/pages/admin/settings/forms/types'
import classes from '@/pages/setup/Setup.module.css'
import { isLinkRefused, settingsErrorKey } from '@/pages/setup/steps/failure.utils'
import type { MailStepProps } from '@/pages/setup/types'
import { saveSetupMail, testSetupMail } from '@/services/setup/setup.service'

/** Courrier sortant : facultatif, avec un message d'essai envoyé à l'adresse que saisit l'installateur. */
export const MailStep = ({ token, state, onDone, onInvalid }: MailStepProps): ReactElement => {
  const { t } = useTranslation('settings')
  const [draft, setDraft] = useState<MailDraft>(emptyMailDraft)
  const [missing, setMissing] = useState<readonly (keyof MailDraft)[]>([])
  const [saved, setSaved] = useState<boolean>(false)
  const [to, setTo] = useState<string>('')
  const refused = (error: Error): void => {
    if (isLinkRefused(error)) {
      onInvalid()
    }
  }
  const save: UseMutationResult<unknown, Error, void> = useMutation<unknown, Error, void>({
    mutationFn: (): Promise<unknown> => saveSetupMail(token, toMailInput(draft)),
    onSuccess: (): void => {
      setSaved(true)
      setDraft({ ...draft, password: '' })
    },
    onError: refused,
  })
  const test: UseMutationResult<MailTestResult, Error, string> = useMutation<
    MailTestResult,
    Error,
    string
  >({
    mutationFn: (address: string): Promise<MailTestResult> => testSetupMail(token, address),
    onError: refused,
  })

  if (state.mail.fromEnvironment) {
    return (
      <Stack gap="1.25rem">
        <InlineAlert tone="info">{t('setup.mail.fromEnvironment')}</InlineAlert>
        <PrimaryButton
          fullWidth
          onClick={onDone}
        >
          {t('setup.mail.next')}
        </PrimaryButton>
      </Stack>
    )
  }

  const handleSave = (): void => {
    const absent: (keyof MailDraft)[] = missingMailFields(draft)
    setMissing(absent)
    if (absent.length === 0) {
      setSaved(false)
      test.reset()
      save.mutate()
    }
  }

  return (
    <Stack gap="1.25rem">
      {save.isError && !isLinkRefused(save.error) && (
        <InlineAlert tone="danger">{t(`errors.${settingsErrorKey(save.error)}`)}</InlineAlert>
      )}
      {saved && <InlineAlert tone="ok">{t('setup.mail.saved')}</InlineAlert>}
      <MailFields
        draft={draft}
        copy="setup.mail"
        serverLocked={false}
        senderLocked={false}
        passwordSet={false}
        missing={missing}
        disabled={save.isPending}
        onChange={(next: MailDraft): void => {
          setDraft(next)
          setSaved(false)
        }}
      />
      <Box className={classes['actions']}>
        <SecondaryButton
          loading={save.isPending}
          onClick={handleSave}
        >
          {t('setup.mail.save')}
        </SecondaryButton>
      </Box>
      {saved && (
        <Stack gap="1rem">
          <TextField
            label={t('setup.mail.testTo')}
            type="email"
            value={to}
            maxLength={254}
            autoComplete="email"
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              setTo(event.currentTarget.value)
            }
          />
          {test.data !== undefined && (
            <InlineAlert tone={test.data === 'delivered' ? 'ok' : 'warn'}>
              {t(`mailTest.${test.data}`, { to })}
            </InlineAlert>
          )}
          {test.isError && !isLinkRefused(test.error) && (
            <InlineAlert tone="danger">{t('errors.generic')}</InlineAlert>
          )}
          <Box className={classes['actions']}>
            <SecondaryButton
              loading={test.isPending}
              disabled={to.trim() === ''}
              onClick={(): void => test.mutate(to.trim())}
            >
              {t('setup.mail.testSend')}
            </SecondaryButton>
          </Box>
        </Stack>
      )}
      <Box className={classes['actions']}>
        <PrimaryButton
          disabled={!saved}
          onClick={onDone}
        >
          {t('setup.mail.next')}
        </PrimaryButton>
        <SecondaryButton onClick={onDone}>{t('setup.mail.skip')}</SecondaryButton>
      </Box>
    </Stack>
  )
}
