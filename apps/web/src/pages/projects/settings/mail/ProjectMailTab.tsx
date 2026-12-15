// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { useProjectMailMutations, useProjectMailQuery } from '@/hooks/projects/useProjectMail'
import { useWorkflowQuery } from '@/hooks/workflow/useWorkflowQuery'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import { useProjectContext } from '@/pages/projects/project/useProjectContext'
import { ProjectMailForm } from '@/pages/projects/settings/mail/ProjectMailForm'
import classes from '@/pages/projects/settings/shared/Settings.module.css'
import { SettingsSection } from '@/pages/projects/settings/shared/SettingsSection'
import { ProjectFailure } from '@/pages/projects/shared/ProjectFailure'
import { projectHomePath } from '@/router/constants'

/** Courriel entrant du projet : réservé à qui tient `project.mail.manage`, sinon retour à l'aperçu. */
export const ProjectMailTab = (): ReactElement => {
  const { t } = useTranslation('projectSettings')
  const { project } = useProjectContext()
  const canManage: boolean = project.permissions.includes('project.mail.manage')
  const mail = useProjectMailQuery(project.id, canManage)
  const workflow = useWorkflowQuery(project.id)
  const mutations = useProjectMailMutations(project.id)

  if (!canManage) {
    return (
      <Navigate
        to={projectHomePath(project.id)}
        replace
      />
    )
  }
  const loadError: Error | null = mail.error ?? workflow.error
  if (loadError !== null) {
    return (
      <ProjectFailure
        error={loadError}
        onRetry={(): void => {
          void mail.refetch()
          void workflow.refetch()
        }}
      />
    )
  }
  if (mail.data === undefined || workflow.data === undefined) {
    return <TableSkeleton />
  }

  return (
    <Box className={classes['stack']}>
      <SettingsSection
        title={t('mail.title')}
        description={t('mail.description')}
      >
        <ProjectMailForm
          key={`${mail.data.address ?? ''}-${String(mail.data.enabled)}-${mail.data.typeId ?? ''}-${String(mail.data.applyTemplate)}`}
          view={mail.data}
          types={workflow.data.types}
          mutations={mutations}
        />
      </SettingsSection>
    </Box>
  )
}
