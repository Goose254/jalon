// -- Imports bibliothèques --
import type { ChangeEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { ACTIVITY_KINDS, type ActivityKind } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import classes from '@/pages/overview/activity/Activity.module.css'
import type { ActivityFiltersProps } from '@/pages/overview/activity/activity.types'

/** Valeur de l'option « tous » des deux listes. */
const ALL: string = ''

/** Filtres du flux : un genre d'événement et une personne, chacun optionnel. */
export const ActivityFilters = ({
  filters,
  people,
  onChange,
}: ActivityFiltersProps): ReactElement => {
  const { t } = useTranslation('overview')

  return (
    <Box className={classes['filters']}>
      <SelectField
        label={t('activity.filters.kind')}
        value={filters.kinds[0] ?? ALL}
        options={[
          { value: ALL, label: t('activity.filters.allKinds') },
          ...ACTIVITY_KINDS.map((kind: ActivityKind): SelectOption => ({
            value: kind,
            label: t(`activity.filters.kinds.${kind}`),
          })),
        ]}
        onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
          onChange({
            ...filters,
            kinds:
              event.currentTarget.value === ALL ? [] : [event.currentTarget.value as ActivityKind],
          })
        }
      />
      {people.length > 0 && (
        <SelectField
          label={t('activity.filters.person')}
          value={filters.actorId ?? ALL}
          options={[
            { value: ALL, label: t('activity.filters.everyone') },
            ...people.map((person: { id: string; displayName: string }): SelectOption => ({
              value: person.id,
              label: person.displayName,
            })),
          ]}
          onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
            onChange({
              ...filters,
              actorId: event.currentTarget.value === ALL ? null : event.currentTarget.value,
            })
          }
        />
      )}
    </Box>
  )
}
