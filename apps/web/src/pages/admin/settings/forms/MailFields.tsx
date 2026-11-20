// -- Imports bibliothèques --
import type { ChangeEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { MAIL_SECURITIES } from '@jalon/shared'
import type { MailSecurity } from '@jalon/shared'
import { Box, Stack } from '@mantine/core'

// -- Imports internes --
import { PasswordField } from '@/components/ui/atoms/fields/PasswordField'
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { DEFAULT_PORTS, isMailSecurity } from '@/pages/admin/settings/forms/draft.utils'
import type { MailCopyKey, MailDraft, MailFieldsProps } from '@/pages/admin/settings/forms/types'
import classes from '@/pages/setup/Setup.module.css'

/** Champs du courrier sortant, partagés par l'installation et les paramètres. */
export const MailFields = ({
  draft,
  onChange,
  serverLocked,
  senderLocked,
  passwordSet,
  passwordHint,
  disabled = false,
  missing = [],
  copy,
}: MailFieldsProps): ReactElement => {
  const { t } = useTranslation('settings')
  const text = (key: MailCopyKey): string =>
    copy === 'setup.mail' ? t(`setup.mail.${key}`) : t(`page.mail.${key}`)
  const securities: SelectOption[] = MAIL_SECURITIES.map(
    (security: MailSecurity): SelectOption => ({
      value: security,
      label: t(`fields.security.${security}`),
    }),
  )
  const frozen: boolean = disabled || serverLocked
  const change =
    (key: keyof MailDraft): ((event: ChangeEvent<HTMLInputElement>) => void) =>
    (event: ChangeEvent<HTMLInputElement>): void =>
      onChange({ ...draft, [key]: event.currentTarget.value })

  return (
    <Stack gap="1.25rem">
      <Box className={classes['fieldRow']}>
        <TextField
          label={text('host')}
          value={draft.host}
          disabled={frozen}
          maxLength={253}
          autoComplete="off"
          error={missing.includes('host') ? text('required') : null}
          onChange={change('host')}
        />
        <TextField
          label={text('port')}
          value={draft.port}
          disabled={frozen}
          inputMode="numeric"
          error={missing.includes('port') ? text('required') : null}
          onChange={change('port')}
        />
      </Box>
      <SelectField
        label={text('security')}
        value={draft.security}
        options={securities}
        disabled={frozen}
        onChange={(event: ChangeEvent<HTMLSelectElement>): void => {
          const security: string = event.currentTarget.value
          if (isMailSecurity(security)) {
            onChange({ ...draft, security, port: DEFAULT_PORTS[security] })
          }
        }}
      />
      <TextField
        label={text('user')}
        hint={text('userHint')}
        value={draft.user}
        disabled={frozen}
        maxLength={200}
        autoComplete="off"
        onChange={change('user')}
      />
      <PasswordField
        label={text('password')}
        hint={passwordHint ?? (passwordSet ? t('setup.mail.passwordSet') : undefined)}
        value={draft.password}
        disabled={frozen || draft.user.trim() === ''}
        autoComplete="new-password"
        onChange={change('password')}
      />
      <TextField
        label={text('fromName')}
        hint={text('fromNameHint')}
        value={draft.fromName}
        disabled={disabled || senderLocked}
        maxLength={100}
        onChange={change('fromName')}
      />
      <TextField
        label={text('fromAddress')}
        value={draft.fromAddress}
        disabled={disabled || senderLocked}
        maxLength={254}
        error={missing.includes('fromAddress') ? text('required') : null}
        onChange={change('fromAddress')}
      />
    </Stack>
  )
}
