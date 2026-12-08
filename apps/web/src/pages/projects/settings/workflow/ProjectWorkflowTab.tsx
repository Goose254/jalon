// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { useGrantableRolesQuery } from '@/hooks/projects/useProjectQueries'
import { useWorkflowQuery } from '@/hooks/workflow/useWorkflowQuery'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import { useProjectContext } from '@/pages/projects/project/useProjectContext'
import classes from '@/pages/projects/settings/shared/Settings.module.css'
import { ArchiveSection } from '@/pages/projects/settings/workflow/ArchiveSection'
import { StatusesSection } from '@/pages/projects/settings/workflow/StatusesSection'
import { TransitionsSection } from '@/pages/projects/settings/workflow/TransitionsSection'
import { TypesSection } from '@/pages/projects/settings/workflow/TypesSection'
import { ProjectFailure } from '@/pages/projects/shared/ProjectFailure'
import { projectHomePath } from '@/router/constants'

/** Workflow : statuts, transitions et types de ticket. Sans le droit de le gérer, retour à l'aperçu. */
export const ProjectWorkflowTab = (): ReactElement => {
  const { t } = useTranslation('projectSettings')
  const { project } = useProjectContext()
  const canManage: boolean = project.permissions.includes('project.workflow.manage')
  const workflow = useWorkflowQuery(project.id)
  // La route des rôles est ouverte à qui gère le workflow ; si elle refuse malgré tout, les transitions s'éditent sans eux.
  const roles = useGrantableRolesQuery(project.id, canManage)

  if (!canManage) {
    return (
      <Navigate
        to={projectHomePath(project.id)}
        replace
      />
    )
  }
  if (workflow.isError) {
    return (
      <ProjectFailure
        error={workflow.error}
        onRetry={(): void => void workflow.refetch()}
      />
    )
  }
  if (workflow.data === undefined) {
    return <TableSkeleton />
  }

  return (
    <Box className={classes['stack']}>
      <InlineAlert tone="info">{t('workflow.live')}</InlineAlert>
      <StatusesSection
        projectId={project.id}
        workflow={workflow.data}
      />
      <TransitionsSection
        projectId={project.id}
        workflow={workflow.data}
        roles={roles.data ?? null}
        rolesFailed={roles.isError}
      />
      <TypesSection
        projectId={project.id}
        workflow={workflow.data}
      />
      <ArchiveSection
        projectId={project.id}
        workflow={workflow.data}
      />
    </Box>
  )
}
