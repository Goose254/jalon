// -- Imports bibliothèques --
import type { ChangeEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { MAIL_IN_AFTER, MAIL_IN_SECURITIES } from '@jalon/shared'
import type { MailInAfter, MailInSecurity } from '@jalon/shared'
import { Box, Stack } from '@mantine/core'

// -- Imports internes --
import { PasswordField } from '@/components/ui/atoms/fields/PasswordField'
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import { SwitchField } from '@/components/ui/atoms/fields/SwitchField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import classes from '@/pages/admin/settings/Settings.module.css'
import { IMAP_PORTS } from '@/pages/admin/settings/forms/inboundMail.utils'
import type {
  InboundMailDraft,
  InboundMailFieldsProps,
  InboundMailMissing,
} from '@/pages/admin/settings/forms/types'

/** Champs du courriel entrant : la boîte relevée, l'adresse à laquelle on écrit et la confiance en son serveur. */
export const InboundMailFields = ({
  draft,
  onChange,
  passwordHint,
  disabled = false,
  missing = [],
}: InboundMailFieldsProps): ReactElement => {
  const { t } = useTranslation('settings')
  const securities: SelectOption[] = MAIL_IN_SECURITIES.map(
    (security: MailInSecurity): SelectOption => ({
      value: security,
      label: t(`page.mailIn.securities.${security}`),
    }),
  )
  const afters: SelectOption[] = MAIL_IN_AFTER.map((after: MailInAfter): SelectOption => ({
    value: after,
    label: t(`page.mailIn.after.${after}`),
  }))
  const change =
    (key: keyof InboundMailDraft): ((event: ChangeEvent<HTMLInputElement>) => void) =>
    (event: ChangeEvent<HTMLInputElement>): void =>
      onChange({ ...draft, [key]: event.currentTarget.value })
  const error = (key: InboundMailMissing): string | null =>
    missing.includes(key) ? t(`page.mailIn.invalid.${key}`) : null

  return (
    <Stack gap="1.25rem">
      <SwitchField
        label={t('page.mailIn.enabled')}
        hint={t('page.mailIn.enabledHint')}
        checked={draft.enabled}
        disabled={disabled}
        onChange={(enabled: boolean): void => onChange({ ...draft, enabled })}
      />
      <Box className={classes['row']}>
        <TextField
          label={t('page.mailIn.host')}
          value={draft.host}
          disabled={disabled}
          maxLength={253}
          autoComplete="off"
          error={error('host')}
          onChange={change('host')}
        />
        <TextField
          label={t('page.mailIn.port')}
          value={draft.port}
          disabled={disabled}
          inputMode="numeric"
          error={error('port')}
          onChange={change('port')}
        />
      </Box>
      <SelectField
        label={t('page.mailIn.security')}
        hint={t('page.mailIn.securityHint')}
        value={draft.security}
        options={securities}
        disabled={disabled}
        onChange={(event: ChangeEvent<HTMLSelectElement>): void => {
          const security: string = event.currentTarget.value
          if (security === 'tls' || security === 'starttls') {
            onChange({ ...draft, security, port: IMAP_PORTS[security] })
          }
        }}
      />
      <TextField
        label={t('page.mailIn.user')}
        value={draft.user}
        disabled={disabled}
        maxLength={200}
        autoComplete="off"
        error={error('user')}
        onChange={change('user')}
      />
      <PasswordField
        label={t('page.mailIn.password')}
        hint={passwordHint}
        value={draft.password}
        disabled={disabled}
        autoComplete="new-password"
        error={error('password')}
        onChange={change('password')}
      />
      <TextField
        label={t('page.mailIn.folder')}
        value={draft.folder}
        disabled={disabled}
        maxLength={200}
        onChange={change('folder')}
      />
      <TextField
        label={t('page.mailIn.address')}
        hint={t('page.mailIn.addressHint')}
        value={draft.address}
        disabled={disabled}
        maxLength={254}
        error={error('address')}
        onChange={change('address')}
      />
      <TextField
        label={t('page.mailIn.authservId')}
        hint={t('page.mailIn.authservIdHint')}
        value={draft.authservId}
        disabled={disabled}
        maxLength={253}
        autoComplete="off"
        error={error('authservId')}
        onChange={change('authservId')}
      />
      <TextField
        label={t('page.mailIn.interval')}
        hint={t('page.mailIn.intervalHint')}
        value={draft.intervalMinutes}
        disabled={disabled}
        inputMode="numeric"
        error={error('interval')}
        onChange={change('intervalMinutes')}
      />
      <SelectField
        label={t('page.mailIn.afterLabel')}
        value={draft.afterProcessing}
        options={afters}
        disabled={disabled}
        onChange={(event: ChangeEvent<HTMLSelectElement>): void => {
          const after: string = event.currentTarget.value
          if (after === 'move' || after === 'delete') {
            onChange({ ...draft, afterProcessing: after })
          }
        }}
      />
      {draft.afterProcessing === 'move' && (
        <TextField
          label={t('page.mailIn.processedFolder')}
          value={draft.processedFolder}
          disabled={disabled}
          maxLength={200}
          onChange={change('processedFolder')}
        />
      )}
    </Stack>
  )
}
