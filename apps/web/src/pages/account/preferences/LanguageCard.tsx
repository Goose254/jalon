// -- Imports bibliothèques --
import type { ChangeEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { LANGUAGE_NAMES, LANGUAGES } from '@jalon/shared'
import type { Language } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { Card } from '@/components/ui/molecules/cards/Card'
import { CardBody } from '@/components/ui/molecules/cards/CardBody'
import { applyLanguage } from '@/i18n'
import { rememberLanguage } from '@/i18n/language'
import classes from '@/pages/account/preferences/Preferences.module.css'
import type { PreferencesCardProps } from '@/pages/account/preferences/types'

/**
 * Langue de l'interface et des courriels reçus. Chaque langue est nommée dans sa propre langue, pour qu'elle se
 * reconnaisse quelle que soit celle affichée. Le choix s'applique aussitôt, sans attendre l'enregistrement.
 */
export const LanguageCard = ({ preferences, onChange }: PreferencesCardProps): ReactElement => {
  const { t } = useTranslation('account')
  const options: SelectOption[] = LANGUAGES.map((language: Language): SelectOption => ({
    value: language,
    label: LANGUAGE_NAMES[language],
  }))

  return (
    <Card title={t('preferences.language.title')}>
      <CardBody>
        <Box className={classes['fields']}>
          <SelectField
            label={t('preferences.language.label')}
            hint={t('preferences.language.choiceHint')}
            options={options}
            value={preferences.language}
            onChange={(event: ChangeEvent<HTMLSelectElement>): void => {
              const language = event.currentTarget.value as Language
              rememberLanguage(language)
              void applyLanguage(language)
              onChange({ language })
            }}
          />
        </Box>
      </CardBody>
    </Card>
  )
}
