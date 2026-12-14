// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { DEFAULT_LANGUAGE, LANGUAGE_NAMES, LANGUAGES, isLanguage } from '@jalon/shared'
import type { Language } from '@jalon/shared'

// -- Imports internes --
import { SegmentedFilter } from '@/components/ui/molecules/navigation/SegmentedFilter'
import type { SegmentedFilterOption } from '@/components/ui/molecules/types/navigation.types'
import { applyLanguage } from '@/i18n'
import { rememberLanguage } from '@/i18n/language'

const OPTIONS: readonly SegmentedFilterOption[] = LANGUAGES.map(
  (language: Language): SegmentedFilterOption => ({
    value: language,
    label: LANGUAGE_NAMES[language],
  }),
)

/**
 * Choix de la langue des écrans hors connexion, gardé sur ce navigateur. Chaque langue est nommée dans sa propre
 * langue. Après la connexion, la préférence du compte l'emporte.
 */
export const LanguageSwitch = (): ReactElement => {
  const { t, i18n } = useTranslation()
  const current: Language = isLanguage(i18n.language) ? i18n.language : DEFAULT_LANGUAGE

  return (
    <SegmentedFilter
      label={t('language.switch')}
      options={OPTIONS}
      value={current}
      onChange={(value: string): void => {
        if (isLanguage(value)) {
          rememberLanguage(value)
          void applyLanguage(value)
        }
      }}
    />
  )
}
