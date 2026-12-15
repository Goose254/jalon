// -- Imports bibliothèques --
import type { ChangeEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import {
  LANGUAGE_NAMES,
  LANGUAGES,
  isLanguage,
  type GuestMeView,
  type Language,
} from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import { SwitchField } from '@/components/ui/atoms/fields/SwitchField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { Card } from '@/components/ui/molecules/cards/Card'
import { CardBody } from '@/components/ui/molecules/cards/CardBody'
import { useGuestPreferences } from '@/hooks/guests/useGuestSpaceQueries'
import classes from '@/pages/guest/Guest.module.css'
import type { GuestPreferencesCardProps } from '@/pages/guest/types'

const LANGUAGE_OPTIONS: readonly SelectOption[] = LANGUAGES.map(
  (language: Language): SelectOption => ({ value: language, label: LANGUAGE_NAMES[language] }),
)

/** Langue des écrans et des courriels, et le choix de recevoir ou non les courriels. Chaque choix s'enregistre seul. */
export const GuestPreferencesCard = ({ me }: GuestPreferencesCardProps): ReactElement => {
  const { t } = useTranslation('guests')
  const save = useGuestPreferences()
  const current: GuestMeView = save.data ?? me

  return (
    <Card title={t('space.account.preferences')}>
      <CardBody>
        <Box className={classes['form']}>
          {save.isError && <InlineAlert tone="danger">{t('space.account.saveFailed')}</InlineAlert>}
          <SelectField
            label={t('space.account.language')}
            options={LANGUAGE_OPTIONS}
            value={current.language}
            disabled={save.isPending}
            onChange={(event: ChangeEvent<HTMLSelectElement>): void => {
              const value: string = event.currentTarget.value
              if (isLanguage(value)) {
                save.mutate({ language: value })
              }
            }}
          />
          <SwitchField
            label={t('space.account.emails')}
            hint={t('space.account.emailsHint')}
            checked={current.emails}
            disabled={save.isPending}
            onChange={(emails: boolean): void => save.mutate({ emails })}
          />
        </Box>
      </CardBody>
    </Card>
  )
}
