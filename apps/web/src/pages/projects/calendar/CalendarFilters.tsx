// -- Imports bibliothèques --
import type { ChangeEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { ISSUE_STATUS_CATEGORIES } from '@jalon/shared'

// -- Imports internes --
import { CheckField } from '@/components/ui/atoms/fields/CheckField'
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import type { CalendarFiltersProps } from '@/pages/projects/calendar/calendar.types'
import {
  MANY_VALUE,
  ME_VALUE,
  NONE_VALUE,
} from '@/pages/projects/tickets/filters/filters.constants'
import type { IssueType } from '@/types/issues/definitions.types'
import type { Issue, UserRef } from '@/types/issues/issues.types'

/** Valeur d'une liste de choix : vide, la valeur seule, ou « plusieurs » quand le filtre en porte plusieurs. */
const singleOf = (values: readonly string[] | undefined): string =>
  values === undefined || values.length === 0
    ? ''
    : values.length === 1
      ? (values[0] ?? '')
      : MANY_VALUE

/**
 * Filtres du calendrier d'un projet : responsable (avec « Moi »), type, epic et « Masquer les terminés » (coché par
 * défaut). Ils écrivent les mêmes paramètres d'adresse que la liste des tickets.
 */
export const CalendarFilters = ({
  filters,
  types,
  people,
  epics,
}: CalendarFiltersProps): ReactElement => {
  const { t } = useTranslation('planning')
  const { filters: current, patch } = filters

  const many = (values: readonly string[] | undefined): SelectOption[] =>
    singleOf(values) === MANY_VALUE
      ? [{ value: MANY_VALUE, label: t('calendar.filters.many'), disabled: true }]
      : []
  const choose =
    (name: 'type' | 'assignee'): ((event: ChangeEvent<HTMLSelectElement>) => void) =>
    (event: ChangeEvent<HTMLSelectElement>): void =>
      patch({ [name]: event.currentTarget.value === '' ? [] : [event.currentTarget.value] })

  return (
    <>
      <SelectField
        label={t('calendar.filters.assignee')}
        value={singleOf(current.assignee)}
        onChange={choose('assignee')}
        options={[
          { value: '', label: t('calendar.filters.anyone') },
          { value: ME_VALUE, label: t('calendar.filters.me') },
          { value: NONE_VALUE, label: t('calendar.filters.unassigned') },
          ...people.map((person: UserRef): SelectOption => ({
            value: person.id,
            label: person.displayName,
          })),
          ...many(current.assignee),
        ]}
      />
      <SelectField
        label={t('calendar.filters.type')}
        value={singleOf(current.type)}
        onChange={choose('type')}
        options={[
          { value: '', label: t('calendar.filters.allTypes') },
          ...types.map((type: IssueType): SelectOption => ({ value: type.id, label: type.name })),
          ...many(current.type),
        ]}
      />
      <SelectField
        label={t('calendar.filters.epic')}
        value={current.parent ?? ''}
        onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
          patch({
            parent: event.currentTarget.value === '' ? undefined : event.currentTarget.value,
          })
        }
        options={[
          { value: '', label: t('calendar.filters.allEpics') },
          { value: NONE_VALUE, label: t('calendar.filters.noEpic') },
          ...epics.map((epic: Issue): SelectOption => ({
            value: epic.id,
            label: `${epic.key} ${epic.title}`,
          })),
        ]}
      />
      <CheckField
        label={t('calendar.filters.hideDone')}
        checked={!(current.category?.includes('done') ?? false)}
        onChange={(hide: boolean): void =>
          patch({ category: hide ? [] : [...ISSUE_STATUS_CATEGORIES] })
        }
      />
    </>
  )
}
