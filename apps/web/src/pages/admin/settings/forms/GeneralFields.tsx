// -- Imports bibliothèques --
import type { ChangeEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { DATE_FORMATS, LANGUAGE_NAMES, LANGUAGES } from '@jalon/shared'
import type { DateFormat, Language } from '@jalon/shared'
import { Stack } from '@mantine/core'

// -- Imports internes --
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { sampleDate, timezoneOptions } from '@/pages/admin/settings/forms/draft.utils'
import type { GeneralFieldsProps } from '@/pages/admin/settings/forms/types'

/** Champs du nom, du fuseau horaire, du format de date et de la langue par défaut, partagés par l'installation et les paramètres. */
export const GeneralFields = ({
  draft,
  onChange,
  disabled = false,
  nameMissing = false,
}: GeneralFieldsProps): ReactElement => {
  const { t } = useTranslation('settings')
  const now: Date = new Date()
  const zones: SelectOption[] = timezoneOptions(draft.timezone).map(
    (zone: string): SelectOption => ({ value: zone, label: zone }),
  )
  const formats: SelectOption[] = DATE_FORMATS.map((format: DateFormat): SelectOption => ({
    value: format,
    label: `${t(`fields.dateFormat.${format}`)} : ${sampleDate(draft.timezone, format, now)}`,
  }))
  const languages: SelectOption[] = LANGUAGES.map((language: Language): SelectOption => ({
    value: language,
    label: LANGUAGE_NAMES[language],
  }))

  return (
    <Stack gap="1.25rem">
      <TextField
        label={t('setup.instance.name')}
        value={draft.name}
        maxLength={60}
        disabled={disabled}
        error={nameMissing ? t('setup.instance.nameRequired') : null}
        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
          onChange({ ...draft, name: event.currentTarget.value })
        }
      />
      <SelectField
        label={t('setup.instance.timezone')}
        hint={t('setup.instance.timezoneHint')}
        value={draft.timezone}
        options={zones}
        disabled={disabled}
        onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
          onChange({ ...draft, timezone: event.currentTarget.value })
        }
      />
      <SelectField
        label={t('setup.instance.dateFormat')}
        value={draft.dateFormat}
        options={formats}
        disabled={disabled}
        onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
          onChange({ ...draft, dateFormat: event.currentTarget.value as DateFormat })
        }
      />
      <SelectField
        label={t('setup.instance.language')}
        hint={t('setup.instance.languageHint')}
        value={draft.language}
        options={languages}
        disabled={disabled}
        onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
          onChange({ ...draft, language: event.currentTarget.value as Language })
        }
      />
    </Stack>
  )
}
