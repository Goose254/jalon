// -- Imports bibliothèques --
import type { ChangeEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { useEpicsQuery } from '@/hooks/issues/useEpicsQuery'
import { useDebouncedText } from '@/hooks/useDebouncedText'
import { ActiveFilters } from '@/pages/projects/tickets/filters/ActiveFilters'
import { FilterTools } from '@/pages/projects/tickets/filters/FilterTools'
import {
  MANY_VALUE,
  ME_VALUE,
  NONE_VALUE,
} from '@/pages/projects/tickets/filters/filters.constants'
import classes from '@/pages/projects/tickets/list/List.module.css'
import type { TicketsToolbarProps } from '@/pages/projects/tickets/list/list.types'
import type { IssueStatus, IssueType } from '@/types/issues/definitions.types'
import type { UserRef } from '@/types/issues/issues.types'

/** Valeur d'une liste de choix : vide, la valeur seule, ou « plusieurs » quand le filtre en porte plusieurs. */
const singleOf = (values: readonly string[] | undefined): string =>
  values === undefined || values.length === 0
    ? ''
    : values.length === 1
      ? (values[0] ?? '')
      : MANY_VALUE

/**
 * Barre légère au-dessus de la liste : statut, type, responsable et texte du titre, puis les outils (plus de
 * filtres, tri, filtres enregistrés) et le résumé des filtres actifs.
 */
export const TicketsToolbar = ({
  scope,
  canCreate,
  onCreate,
}: TicketsToolbarProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const { filters, patch } = scope.filters
  const workflow = scope.workflow
  const [text, setText] = useDebouncedText(filters.q ?? '', (q: string): void => patch({ q }))
  const epicsNeeded: boolean = filters.parent !== undefined && filters.parent !== NONE_VALUE
  const epics = useEpicsQuery(scope.projectId ?? '', workflow?.types ?? [], epicsNeeded)

  const manyOption = (values: readonly string[] | undefined): SelectOption[] =>
    singleOf(values) === MANY_VALUE
      ? [{ value: MANY_VALUE, label: t('list.filters.many'), disabled: true }]
      : []

  const statusOptions: SelectOption[] = [
    { value: '', label: t('list.filters.allStatuses') },
    ...(workflow?.statuses ?? []).map((status: IssueStatus): SelectOption => ({
      value: status.id,
      label: status.name,
    })),
    ...manyOption(filters.status),
  ]
  const typeOptions: SelectOption[] = [
    { value: '', label: t('list.filters.allTypes') },
    ...(workflow?.types ?? []).map((type: IssueType): SelectOption => ({
      value: type.id,
      label: type.name,
    })),
    ...manyOption(filters.type),
  ]
  const assigneeOptions: SelectOption[] = [
    { value: '', label: t('list.filters.anyone') },
    { value: ME_VALUE, label: t('list.filters.me') },
    { value: NONE_VALUE, label: t('list.filters.unassigned') },
    ...scope.people.map((person: UserRef): SelectOption => ({
      value: person.id,
      label: person.displayName,
    })),
    ...manyOption(filters.assignee),
  ]

  const choose =
    (name: 'status' | 'type' | 'assignee'): ((event: ChangeEvent<HTMLSelectElement>) => void) =>
    (event: ChangeEvent<HTMLSelectElement>): void =>
      patch({ [name]: event.currentTarget.value === '' ? [] : [event.currentTarget.value] })

  return (
    <>
      <Box
        className={classes['toolbar']}
        role="search"
        aria-label={t('list.filters.label')}
      >
        <Box className={classes['filters']}>
          <SelectField
            label={t('list.filters.status')}
            options={statusOptions}
            value={singleOf(filters.status)}
            onChange={choose('status')}
          />
          <SelectField
            label={t('list.filters.type')}
            options={typeOptions}
            value={singleOf(filters.type)}
            onChange={choose('type')}
          />
          <SelectField
            label={t('list.filters.assignee')}
            options={assigneeOptions}
            value={singleOf(filters.assignee)}
            onChange={choose('assignee')}
          />
          <TextField
            type="search"
            label={t('list.filters.search')}
            placeholder={t('list.filters.searchPlaceholder')}
            leftSection={<Icon name="search" />}
            value={text}
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              setText(event.currentTarget.value)
            }
          />
        </Box>
        {canCreate && (
          <Box className="jl-field-row-end">
            <PrimaryButton
              leftSection={<Icon name="plus" />}
              onClick={onCreate}
            >
              {t('list.create')}
            </PrimaryButton>
          </Box>
        )}
      </Box>
      <FilterTools scope={scope} />
      <ActiveFilters
        scope={scope}
        epics={epics.data ?? []}
      />
    </>
  )
}
