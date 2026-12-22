// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate } from 'react-router'
import { DEFAULT_LANGUAGE, RECURRENCES_MAX, isTimeZone } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { useRecurrenceMutations } from '@/hooks/recurrences/useRecurrenceMutations'
import { useRecurrencesQuery } from '@/hooks/recurrences/useRecurrenceQueries'
import { useInstance } from '@/hooks/useInstance'
import { useWorkflowQuery } from '@/hooks/workflow/useWorkflowQuery'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import { useProjectContext } from '@/pages/projects/project/useProjectContext'
import { DeleteRecurrenceDialog } from '@/pages/projects/settings/recurrences/DeleteRecurrenceDialog'
import { RecurrenceDialog } from '@/pages/projects/settings/recurrences/RecurrenceDialog'
import { RecurrenceRunsDialog } from '@/pages/projects/settings/recurrences/RecurrenceRunsDialog'
import { RecurrencesTable } from '@/pages/projects/settings/recurrences/RecurrencesTable'
import type { RecurrenceTarget } from '@/pages/projects/settings/recurrences/recurrences.types'
import { DefinitionError } from '@/pages/projects/settings/shared/DefinitionError'
import classes from '@/pages/projects/settings/shared/Settings.module.css'
import { SettingsSection } from '@/pages/projects/settings/shared/SettingsSection'
import { useDialogTarget } from '@/pages/projects/settings/shared/useDialogTarget'
import { ProjectFailure } from '@/pages/projects/shared/ProjectFailure'
import { projectHomePath, ticketPath } from '@/router/constants'
import type { Recurrence } from '@/types/recurrences/recurrences.types'
import type { IssueType } from '@/types/workflow/workflow.types'

/** Fuseau proposé quand celui de l'instance est inconnu du navigateur. */
const FALLBACK_TIME_ZONE: string = 'UTC'

/**
 * Tickets récurrents du projet : liste avec la phrase du calendrier, la prochaine création, la dernière occurrence et
 * l'interrupteur. Sans le droit de les gérer, retour à l'aperçu.
 */
export const ProjectRecurrencesTab = (): ReactElement => {
  const { t } = useTranslation('projectSettings')
  const { project } = useProjectContext()
  const canManage: boolean = project.permissions.includes('project.recurrence.manage')
  const recurrences = useRecurrencesQuery(project.id, canManage)
  const workflow = useWorkflowQuery(project.id)
  const instance = useInstance()
  const { setEnabled, runNow } = useRecurrenceMutations(project.id)
  const form = useDialogTarget<RecurrenceTarget>()
  const removal = useDialogTarget<Recurrence>()
  const runs = useDialogTarget<Recurrence>()

  if (!canManage) {
    return (
      <Navigate
        to={projectHomePath(project.id)}
        replace
      />
    )
  }
  const loadError: Error | null = recurrences.error ?? workflow.error
  if (loadError !== null) {
    return (
      <ProjectFailure
        error={loadError}
        onRetry={(): void => {
          void recurrences.refetch()
          void workflow.refetch()
        }}
      />
    )
  }
  if (recurrences.data === undefined || workflow.data === undefined || instance.isPending) {
    return <TableSkeleton />
  }

  const all: Recurrence[] = recurrences.data
  const full: boolean = all.length >= RECURRENCES_MAX
  const failure: Error | null = setEnabled.error ?? runNow.error
  const settings = instance.data?.configured === true ? instance.data : undefined
  const timeZone: string = settings?.timezone ?? FALLBACK_TIME_ZONE

  return (
    <Box className={classes['stack']}>
      {failure !== null && <DefinitionError error={failure} />}
      {runNow.isSuccess && (
        <InlineAlert tone="ok">
          {t('recurrences.createdNow')}{' '}
          <Link to={ticketPath(project.id, runNow.data.number)}>{runNow.data.key}</Link>
        </InlineAlert>
      )}
      <SettingsSection
        title={t('recurrences.title')}
        description={t('recurrences.description')}
        addLabel={full ? undefined : t('recurrences.add')}
        onAdd={(): void => form.open()}
      >
        {full && (
          <Box className={classes['padded']}>
            <InlineAlert tone="info">
              {t('recurrences.full', { count: RECURRENCES_MAX })}
            </InlineAlert>
          </Box>
        )}
        {all.length === 0 ? (
          <EmptyState
            title={t('recurrences.empty.title')}
            description={t('recurrences.empty.text')}
          />
        ) : (
          <RecurrencesTable
            recurrences={all}
            busy={setEnabled.isPending || runNow.isPending}
            onToggle={({ id, enabled }: Recurrence): void =>
              setEnabled.mutate({ id, enabled: !enabled })
            }
            onEdit={(recurrence: Recurrence): void => form.open({ kind: 'edit', recurrence })}
            onDuplicate={(recurrence: Recurrence): void =>
              form.open({ kind: 'duplicate', recurrence })
            }
            onRunNow={({ id }: Recurrence): void => {
              if (!runNow.isPending) {
                runNow.mutate(id)
              }
            }}
            onRuns={(recurrence: Recurrence): void => runs.open(recurrence)}
            onDelete={(recurrence: Recurrence): void => removal.open(recurrence)}
          />
        )}
      </SettingsSection>
      <RecurrenceDialog
        projectId={project.id}
        target={form.item}
        types={workflow.data.types.filter((type: IssueType): boolean => !type.isSubtask)}
        defaults={{
          timeZone: isTimeZone(timeZone) ? timeZone : FALLBACK_TIME_ZONE,
          language: settings?.language ?? DEFAULT_LANGUAGE,
        }}
        opened={form.opened}
        onClose={form.close}
      />
      <DeleteRecurrenceDialog
        projectId={project.id}
        recurrence={removal.item}
        opened={removal.opened}
        onClose={removal.close}
      />
      <RecurrenceRunsDialog
        projectId={project.id}
        recurrence={runs.item}
        opened={runs.opened}
        onClose={runs.close}
      />
    </Box>
  )
}
