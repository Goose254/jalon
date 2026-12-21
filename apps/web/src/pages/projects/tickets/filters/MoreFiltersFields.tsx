// -- Imports bibliothèques --
import type { ChangeEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import type { IssuePriority, IssueStatusCategory } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { CheckField } from '@/components/ui/atoms/fields/CheckField'
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { useEpicsQuery } from '@/hooks/issues/useEpicsQuery'
import { CustomFilterInput } from '@/pages/projects/tickets/filters/CustomFilterInput'
import classes from '@/pages/projects/tickets/filters/Filters.module.css'
import { PlanningFilters } from '@/pages/projects/tickets/filters/PlanningFilters'
import {
  CATEGORY_CHOICES,
  MANY_VALUE,
  ME_VALUE,
  NONE_VALUE,
  PRIORITY_CHOICES,
} from '@/pages/projects/tickets/filters/filters.constants'
import type { MoreFiltersFieldsProps } from '@/pages/projects/tickets/filters/filters.types'
import { LabelsInput } from '@/pages/projects/tickets/shared/LabelsInput'
import type { FieldDefinition } from '@/types/issues/definitions.types'
import type { Issue, UserRef } from '@/types/issues/issues.types'
import type { Project } from '@/types/projects/projects.types'

/** Valeurs de champs sans la clé donnée. */
const withoutKey = (
  values: Record<string, string> | undefined,
  key: string,
): Record<string, string> => {
  const { [key]: _removed, ...rest } = values ?? {}

  return rest
}

/** Valeur d'une liste de choix pour un filtre à valeurs multiples : vide, la valeur seule ou « plusieurs ». */
const singleOf = (values: readonly string[] | undefined): string =>
  values === undefined || values.length === 0
    ? ''
    : values.length === 1
      ? (values[0] ?? '')
      : MANY_VALUE

/** Ajoute ou retire une valeur d'une liste de filtres. */
const toggled = <Value extends string>(
  values: readonly Value[] | undefined,
  value: Value,
  checked: boolean,
): Value[] => [
  ...(values ?? []).filter((other: Value): boolean => other !== value),
  ...(checked ? [value] : []),
]

/**
 * Filtres que la barre légère ne montre pas : priorité, avancement, déclarant, epic, version, sprint, estimation,
 * étiquettes, échéances, « que je suis », projets (sur tous les projets) et champs personnalisés (d'un projet).
 * Chaque changement part dans l'adresse aussitôt : la liste derrière le panneau suit.
 */
export const MoreFiltersFields = ({ scope, onClose }: MoreFiltersFieldsProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const { filters, patch, clear } = scope.filters
  const epics = useEpicsQuery(
    scope.projectId ?? '',
    scope.workflow?.types ?? [],
    scope.projectId !== null,
  )
  const customFields: FieldDefinition[] = scope.fields.filter(
    (field: FieldDefinition): boolean => !field.archived,
  )

  const reporterOptions: SelectOption[] = [
    { value: '', label: t('list.filters.anyone') },
    { value: ME_VALUE, label: t('list.filters.me') },
    ...scope.people.map((person: UserRef): SelectOption => ({
      value: person.id,
      label: person.displayName,
    })),
    ...(singleOf(filters.reporter) === MANY_VALUE
      ? [{ value: MANY_VALUE, label: t('list.filters.many'), disabled: true }]
      : []),
  ]
  const epicOptions: SelectOption[] = [
    { value: '', label: t('list.panel.anyEpic') },
    { value: NONE_VALUE, label: t('list.panel.noEpic') },
    ...(epics.data ?? []).map((epic: Issue): SelectOption => ({
      value: epic.id,
      label: `${epic.key} ${epic.title}`,
    })),
  ]

  return (
    <Box className={classes['panel']}>
      <Box
        component="fieldset"
        className={classes['group']}
      >
        <legend className={classes['groupLegend']}>{t('list.panel.priority')}</legend>
        {PRIORITY_CHOICES.map((priority: IssuePriority): ReactElement => (
          <CheckField
            key={priority}
            label={t(`priority.${priority}`)}
            checked={filters.priority?.includes(priority) ?? false}
            onChange={(checked: boolean): void =>
              patch({ priority: toggled(filters.priority, priority, checked) })
            }
          />
        ))}
      </Box>
      <Box
        component="fieldset"
        className={classes['group']}
      >
        <legend className={classes['groupLegend']}>{t('list.panel.category')}</legend>
        {CATEGORY_CHOICES.map((category: IssueStatusCategory): ReactElement => (
          <CheckField
            key={category}
            label={t(`category.${category}`)}
            checked={filters.category?.includes(category) ?? false}
            onChange={(checked: boolean): void =>
              patch({ category: toggled(filters.category, category, checked) })
            }
          />
        ))}
      </Box>
      <SelectField
        label={t('list.panel.reporter')}
        options={reporterOptions}
        value={singleOf(filters.reporter)}
        onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
          patch({ reporter: event.currentTarget.value === '' ? [] : [event.currentTarget.value] })
        }
      />
      {scope.projectId !== null && (
        <SelectField
          label={t('list.panel.epic')}
          options={epicOptions}
          value={filters.parent ?? ''}
          onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
            patch({ parent: event.currentTarget.value })
          }
        />
      )}
      {scope.projectId !== null && <PlanningFilters scope={scope} />}
      <LabelsInput
        labels={filters.label ?? []}
        onChange={(label: string[]): void => patch({ label })}
      />
      <Box className={classes['dates']}>
        <TextField
          type="date"
          label={t('list.panel.dueAfter')}
          value={filters.dueAfter ?? ''}
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            patch({ dueAfter: event.currentTarget.value })
          }
        />
        <TextField
          type="date"
          label={t('list.panel.dueBefore')}
          value={filters.dueBefore ?? ''}
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            patch({ dueBefore: event.currentTarget.value })
          }
        />
      </Box>
      <TextField
        type="date"
        label={t('list.panel.updatedBefore')}
        value={filters.updatedBefore ?? ''}
        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
          patch({ updatedBefore: event.currentTarget.value })
        }
      />
      <SelectField
        label={t('list.subtasks.filter')}
        options={[
          { value: '', label: t('list.panel.anyValue') },
          { value: 'true', label: t('list.subtasks.has') },
          { value: 'false', label: t('list.subtasks.hasNot') },
        ]}
        value={filters.hasSubtasks === undefined ? '' : String(filters.hasSubtasks)}
        onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
          patch({
            hasSubtasks:
              event.currentTarget.value === '' ? undefined : event.currentTarget.value === 'true',
          })
        }
      />
      <SelectField
        label={t('list.panel.archived')}
        options={[
          { value: '', label: t('list.panel.archivedExclude') },
          { value: 'only', label: t('list.panel.archivedOnly') },
          { value: 'all', label: t('list.panel.archivedAll') },
        ]}
        value={filters.archived ?? ''}
        onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
          patch({
            archived:
              event.currentTarget.value === ''
                ? undefined
                : (event.currentTarget.value as 'only' | 'all'),
          })
        }
      />
      <CheckField
        label={t('list.panel.watching')}
        hint={t('list.panel.watchingHint')}
        checked={filters.watching === true}
        onChange={(checked: boolean): void => patch({ watching: checked })}
      />
      {scope.projectId === null && scope.projects.length > 0 && (
        <Box
          component="fieldset"
          className={classes['group']}
        >
          <legend className={classes['groupLegend']}>{t('list.panel.projects')}</legend>
          {scope.projects.map((project: Project): ReactElement => (
            <CheckField
              key={project.id}
              label={`${project.key} ${project.name}`}
              checked={filters.project?.includes(project.id) ?? false}
              onChange={(checked: boolean): void =>
                patch({ project: toggled(filters.project, project.id, checked) })
              }
            />
          ))}
        </Box>
      )}
      {customFields.length > 0 && (
        <Box className={classes['panel']}>
          <SectionTitle level={3}>{t('list.panel.custom')}</SectionTitle>
          {customFields.map((field: FieldDefinition): ReactElement => (
            <CustomFilterInput
              key={field.id}
              field={field}
              value={filters.cf?.[field.key] ?? ''}
              onChange={(value: string): void =>
                patch({
                  cf:
                    value === ''
                      ? withoutKey(filters.cf, field.key)
                      : { ...filters.cf, [field.key]: value },
                })
              }
            />
          ))}
        </Box>
      )}
      <Box className={classes['panelActions']}>
        <PrimaryButton onClick={onClose}>{t('list.panel.done')}</PrimaryButton>
        <SecondaryButton onClick={clear}>{t('list.panel.clear')}</SecondaryButton>
      </Box>
    </Box>
  )
}
