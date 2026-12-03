// -- Imports bibliothèques --
import type { ChangeEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { START_PAGES, THEME_PREFERENCES } from '@jalon/shared'
import type { StartPage, ThemePreference } from '@jalon/shared'
import { Box, useMantineColorScheme } from '@mantine/core'

// -- Imports internes --
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { Card } from '@/components/ui/molecules/cards/Card'
import { CardBody } from '@/components/ui/molecules/cards/CardBody'
import classes from '@/pages/account/preferences/Preferences.module.css'
import type { PreferencesCardProps } from '@/pages/account/preferences/types'

/**
 * Thème et page de départ. Le thème est enregistré sur le compte, il suit la personne d'un navigateur à l'autre ; tant
 * que rien n'est enregistré, le choix local de ce navigateur fait foi.
 */
export const AppearanceCard = ({ preferences, onChange }: PreferencesCardProps): ReactElement => {
  const { t } = useTranslation('account')
  const { colorScheme, setColorScheme } = useMantineColorScheme()
  const themes: SelectOption[] = THEME_PREFERENCES.map((theme: ThemePreference): SelectOption => ({
    value: theme,
    label: t(`preferences.appearance.themes.${theme}`),
  }))
  const startPages: SelectOption[] = START_PAGES.map((page: StartPage): SelectOption => ({
    value: page,
    label: t(`preferences.appearance.startPages.${page}`),
  }))

  return (
    <Card
      title={t('preferences.appearance.title')}
      description={t('preferences.appearance.description')}
    >
      <CardBody>
        <Box className={classes['fields']}>
          <SelectField
            label={t('preferences.appearance.theme')}
            options={themes}
            value={preferences.theme ?? colorScheme}
            onChange={(event: ChangeEvent<HTMLSelectElement>): void => {
              const theme = event.currentTarget.value as ThemePreference
              setColorScheme(theme)
              onChange({ theme })
            }}
          />
          <SelectField
            label={t('preferences.appearance.startPage')}
            options={startPages}
            value={preferences.startPage}
            onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
              onChange({ startPage: event.currentTarget.value as StartPage })
            }
          />
        </Box>
      </CardBody>
    </Card>
  )
}
