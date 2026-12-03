// -- Imports bibliothèques --
import type { ChangeEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { AUTO_ARCHIVE_DAYS } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { useAutoArchiveMutation } from '@/hooks/workflow/useWorkflowMutations'
import { DefinitionError } from '@/pages/projects/settings/shared/DefinitionError'
import classes from '@/pages/projects/settings/shared/Settings.module.css'
import { SettingsSection } from '@/pages/projects/settings/shared/SettingsSection'
import type { WorkflowSectionProps } from '@/pages/projects/settings/workflow/workflow.types'

const NEVER: string = ''

/** Archivage automatique : après combien de jours un ticket terminé quitte le tableau et la liste, ou jamais. */
export const ArchiveSection = ({ projectId, workflow }: WorkflowSectionProps): ReactElement => {
  const { t } = useTranslation('projectSettings')
  const archive = useAutoArchiveMutation(projectId)
  const options: SelectOption[] = [
    { value: NEVER, label: t('workflow.archive.never') },
    ...AUTO_ARCHIVE_DAYS.map((days: number): SelectOption => ({
      value: String(days),
      label: t('workflow.archive.days', { count: days }),
    })),
  ]

  return (
    <SettingsSection
      title={t('workflow.archive.title')}
      description={t('workflow.archive.description')}
    >
      <Box className={classes['padded']}>
        <SelectField
          label={t('workflow.archive.label')}
          hint={t('workflow.archive.hint')}
          options={options}
          value={workflow.autoArchiveDays === null ? NEVER : String(workflow.autoArchiveDays)}
          disabled={archive.isPending}
          onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
            archive.mutate(
              event.currentTarget.value === NEVER ? null : Number(event.currentTarget.value),
            )
          }
        />
        {archive.isError && <DefinitionError error={archive.error} />}
      </Box>
    </SettingsSection>
  )
}
