// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import classes from '@/pages/projects/tickets/filters/Filters.module.css'
import { buildChips } from '@/pages/projects/tickets/filters/activeFilters.utils'
import type {
  ActiveFiltersProps,
  ChipText,
  FilterChip,
} from '@/pages/projects/tickets/filters/filters.types'
import ticketClasses from '@/pages/projects/tickets/shared/Tickets.module.css'

/** Résumé des filtres actifs : une pastille par valeur, retirable d'un clic, et « Tout effacer ». */
export const ActiveFilters = ({ scope, epics }: ActiveFiltersProps): ReactElement | null => {
  const { t } = useTranslation('tickets')
  const text: ChipText = (key: string, values?: Record<string, string>): string =>
    t(key as 'list.chips.status', { ...values } as { value: string })
  const chips: FilterChip[] = buildChips(
    scope.filters.explicit,
    {
      workflow: scope.workflow,
      fields: scope.fields,
      people: scope.people,
      projects: scope.projects,
      epics,
    },
    text,
  )

  if (chips.length === 0) {
    return null
  }

  return (
    <Box
      className={classes['active']}
      role="group"
      aria-label={t('list.filters.active')}
    >
      <ul className={classes['chipList']}>
        {chips.map((chip: FilterChip): ReactElement => (
          <li
            key={chip.key}
            className={ticketClasses['chip']}
          >
            {chip.text}
            <button
              type="button"
              className={ticketClasses['chipRemove']}
              aria-label={t('list.filters.removeFilter', { filter: chip.text })}
              onClick={(): void => scope.filters.patch(chip.remove)}
            >
              <Icon name="x" />
            </button>
          </li>
        ))}
      </ul>
      <DefaultButton
        size="sm"
        onClick={scope.filters.clear}
      >
        {t('list.filters.clearAll')}
      </DefaultButton>
    </Box>
  )
}
