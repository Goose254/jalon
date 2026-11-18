// -- Imports bibliothèques --
import type { ChangeEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { useProjectsQuery } from '@/hooks/projects/useProjectQueries'
import { useSpacesQuery } from '@/hooks/spaces/useSpaceQueries'
import type { TargetPickerProps } from '@/pages/admin/serviceAccounts/serviceAccounts.types'
import type { Project } from '@/types/projects/projects.types'
import type { SpaceView } from '@/types/spaces/spaces.types'

/** Choix du projet actif ou de l'espace autonome actif que l'administrateur voit ; archivés et bases de connaissances en sont exclus. */
export const TargetPicker = ({
  scope,
  value,
  error,
  onChange,
}: TargetPickerProps): ReactElement => {
  const { t } = useTranslation('integrations')
  const projects = useProjectsQuery('active')
  const spaces = useSpacesQuery('active')
  const query = scope === 'project' ? projects : spaces

  const items: SelectOption[] =
    scope === 'project'
      ? (projects.data ?? []).map((project: Project): SelectOption => ({
          value: project.id,
          label: `${project.key} - ${project.name}`,
        }))
      : (spaces.data ?? [])
          .filter((space: SpaceView): boolean => space.projectId === null)
          .map((space: SpaceView): SelectOption => ({
            value: space.id,
            label: `${space.key} - ${space.name}`,
          }))

  return (
    <SelectField
      label={scope === 'project' ? t('grants.add.project') : t('grants.add.space')}
      hint={query.isError ? undefined : t('grants.add.targetHint')}
      value={value}
      disabled={query.data === undefined}
      options={[
        {
          value: '',
          label: query.isError
            ? t('grants.add.targetFailed')
            : scope === 'project'
              ? t('grants.add.projectPlaceholder')
              : t('grants.add.spacePlaceholder'),
        },
        ...items,
      ]}
      error={error ?? (query.isError ? t('grants.add.targetFailed') : undefined)}
      onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
        onChange(event.currentTarget.value)
      }
    />
  )
}
