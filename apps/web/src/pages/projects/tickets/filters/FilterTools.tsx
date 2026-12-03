// -- Imports bibliothèques --
import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type ReactElement,
} from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { CheckField } from '@/components/ui/atoms/fields/CheckField'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import classes from '@/pages/projects/tickets/filters/Filters.module.css'
import { SortControl } from '@/pages/projects/tickets/filters/SortControl'
import { moreFiltersCount } from '@/pages/projects/tickets/filters/activeFilters.utils'
import type {
  MoreFiltersPanelProps,
  ScopeProps,
} from '@/pages/projects/tickets/filters/filters.types'
import { SavedFiltersMenu } from '@/pages/projects/tickets/filters/saved/SavedFiltersMenu'
import { ExportMenu } from '@/pages/projects/tickets/list/ExportMenu'

// Le panneau et ses champs forment un fichier à part, hors du chargement d'une liste.
const MoreFiltersPanel = lazy((): Promise<{ default: ComponentType<MoreFiltersPanelProps> }> =>
  import('@/pages/projects/tickets/filters/MoreFiltersPanel').then(
    (module: {
      MoreFiltersPanel: ComponentType<MoreFiltersPanelProps>
    }): { default: ComponentType<MoreFiltersPanelProps> } => ({
      default: module.MoreFiltersPanel,
    }),
  ),
)

/** Sous la barre légère : « Plus de filtres » avec son compte, le tri, puis le menu des filtres enregistrés. */
export const FilterTools = ({ scope }: ScopeProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const [opened, setOpened] = useState<boolean>(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const wasOpened = useRef<boolean>(false)
  const count: number = moreFiltersCount(scope.filters.explicit)

  // À la fermeture du panneau le focus revient sur son bouton, même si le panneau s'est monté déjà ouvert.
  useEffect((): void => {
    if (wasOpened.current && !opened) {
      trigger.current?.focus()
    }
    wasOpened.current = opened
  }, [opened])

  return (
    <Box className={classes['tools']}>
      <Box className="jl-field-row-end">
        <DefaultButton
          ref={trigger}
          leftSection={<Icon name="audit" />}
          onClick={(): void => setOpened(true)}
        >
          {count === 0 ? t('list.filters.more') : t('list.filters.moreCount', { count })}
        </DefaultButton>
      </Box>
      <SortControl scope={scope} />
      <Box className="jl-field-row-end">
        <CheckField
          label={t('list.subtasks.show')}
          checked={scope.filters.filters.subtasks === true}
          onChange={(checked: boolean): void => scope.filters.patch({ subtasks: checked })}
        />
      </Box>
      <Box className={`jl-field-row-end ${classes['toolsEnd']}`}>
        {scope.projectId !== null && (
          <ExportMenu
            projectId={scope.projectId}
            filters={scope.filters.filters}
          />
        )}
        <SavedFiltersMenu scope={scope} />
      </Box>
      <Suspense fallback={null}>
        <MoreFiltersPanel
          opened={opened}
          onClose={(): void => setOpened(false)}
          scope={scope}
        />
      </Suspense>
    </Box>
  )
}
