// -- Imports bibliothèques --
import type { ChangeEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { DATE_FORMATS } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { Card } from '@/components/ui/molecules/cards/Card'
import { CardBody } from '@/components/ui/molecules/cards/CardBody'
import { useInstance } from '@/hooks/useInstance'
import classes from '@/pages/account/preferences/Preferences.module.css'
import { timeZoneNames } from '@/pages/account/preferences/timeZones.utils'
import type { PreferencesCardProps } from '@/pages/account/preferences/types'
import { formatLocale } from '@/utils/locale.utils'

/** Valeur du choix « celui de l'instance » : l'API reçoit null. */
const INSTANCE: string = ''

/** Fuseau horaire et format de date : par défaut ceux de l'instance. Ils servent aux dates de l'application et des courriels. */
export const DisplayCard = ({ preferences, onChange }: PreferencesCardProps): ReactElement => {
  const { t } = useTranslation('account')
  const instance = useInstance().data
  const instanceZone: string | undefined =
    instance?.configured === true ? instance.timezone : undefined
  const sampleAt: Date = new Date()
  const zones: SelectOption[] = [
    {
      value: INSTANCE,
      label:
        instanceZone === undefined
          ? t('preferences.display.timeZoneInstanceUnknown')
          : t('preferences.display.timeZoneInstance', { zone: instanceZone }),
    },
    ...timeZoneNames(preferences.timeZone).map((zone: string): SelectOption => ({
      value: zone,
      label: zone,
    })),
  ]
  const sample = (format: (typeof DATE_FORMATS)[number]): string =>
    new Intl.DateTimeFormat(formatLocale(), {
      dateStyle: format,
      timeZone: preferences.timeZone ?? instanceZone,
    }).format(sampleAt)
  const formats: SelectOption[] = [
    { value: INSTANCE, label: t('preferences.display.dateFormatInstance') },
    ...DATE_FORMATS.map((format: (typeof DATE_FORMATS)[number]): SelectOption => ({
      value: format,
      label: t('preferences.display.sample', {
        label: t(`preferences.display.dateFormats.${format}`),
        date: sample(format),
      }),
    })),
  ]

  return (
    <Card
      title={t('preferences.display.title')}
      description={t('preferences.display.description')}
    >
      <CardBody>
        <Box className={classes['fields']}>
          <SelectField
            label={t('preferences.display.timeZone')}
            options={zones}
            value={preferences.timeZone ?? INSTANCE}
            onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
              onChange({
                timeZone: event.currentTarget.value === INSTANCE ? null : event.currentTarget.value,
              })
            }
          />
          <SelectField
            label={t('preferences.display.dateFormat')}
            options={formats}
            value={preferences.dateFormat ?? INSTANCE}
            onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
              onChange({
                dateFormat:
                  event.currentTarget.value === INSTANCE
                    ? null
                    : (event.currentTarget.value as (typeof DATE_FORMATS)[number]),
              })
            }
          />
        </Box>
      </CardBody>
    </Card>
  )
}
