// -- Imports bibliothèques --
import type { ChangeEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { useSprintChoicesQuery, useVersionsQuery } from '@/hooks/releases/useReleaseQueries'
import { MANY_VALUE, NONE_VALUE } from '@/pages/projects/tickets/filters/filters.constants'
import type { ScopeProps } from '@/pages/projects/tickets/filters/filters.types'
import type { SprintChoice, Version } from '@/types/releases/releases.types'

/** Valeur d'une liste de choix pour un filtre à valeurs multiples : vide, la valeur seule ou « plusieurs ». */
const singleOf = (values: readonly string[] | undefined): string =>
  values === undefined || values.length === 0
    ? ''
    : values.length === 1
      ? (values[0] ?? '')
      : MANY_VALUE

/** Valeur du filtre d'estimation : tous, estimés (`true`) ou non estimés (`false`). */
const estimateOf = (value: boolean | undefined): string =>
  value === undefined ? '' : value ? 'true' : 'false'

/** Filtres de planification du panneau : version, sprint (projets à sprints) et estimé ou non. */
export const PlanningFilters = ({ scope }: ScopeProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const { filters, patch } = scope.filters
  const projectId: string = scope.projectId ?? ''
  const versions = useVersionsQuery(projectId, scope.projectId !== null)
  const sprints = useSprintChoicesQuery(projectId, scope.sprintsEnabled === true)
  const many = (values: readonly string[] | undefined): SelectOption[] =>
    singleOf(values) === MANY_VALUE
      ? [{ value: MANY_VALUE, label: t('list.filters.many'), disabled: true }]
      : []

  const versionOptions: SelectOption[] = [
    { value: '', label: t('list.panel.anyVersion') },
    { value: NONE_VALUE, label: t('list.panel.noVersion') },
    ...(versions.data ?? [])
      .filter((version: Version): boolean => version.state !== 'archived')
      .map((version: Version): SelectOption => ({ value: version.id, label: version.name })),
    ...many(filters.version),
  ]
  const sprintOptions: SelectOption[] = [
    { value: '', label: t('list.panel.anySprint') },
    { value: NONE_VALUE, label: t('list.panel.noSprint') },
    ...(sprints.data ?? []).map((sprint: SprintChoice): SelectOption => ({
      value: sprint.id,
      label: sprint.name,
    })),
    ...many(filters.sprint),
  ]
  const estimateOptions: SelectOption[] = [
    { value: '', label: t('list.panel.anyEstimate') },
    { value: 'true', label: t('list.panel.estimated') },
    { value: 'false', label: t('list.panel.notEstimated') },
  ]

  return (
    <>
      <SelectField
        label={t('list.panel.version')}
        options={versionOptions}
        value={singleOf(filters.version)}
        onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
          patch({ version: event.currentTarget.value === '' ? [] : [event.currentTarget.value] })
        }
      />
      {scope.sprintsEnabled === true && (
        <SelectField
          label={t('list.panel.sprint')}
          options={sprintOptions}
          value={singleOf(filters.sprint)}
          onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
            patch({ sprint: event.currentTarget.value === '' ? [] : [event.currentTarget.value] })
          }
        />
      )}
      <SelectField
        label={t('list.panel.estimate')}
        options={estimateOptions}
        value={estimateOf(filters.hasPoints)}
        onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
          patch({
            hasPoints:
              event.currentTarget.value === '' ? undefined : event.currentTarget.value === 'true',
          })
        }
      />
    </>
  )
}
