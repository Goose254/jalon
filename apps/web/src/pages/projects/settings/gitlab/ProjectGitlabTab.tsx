// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Navigate } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { useProjectContext } from '@/pages/projects/project/useProjectContext'
import classes from '@/pages/projects/settings/gitlab/Gitlab.module.css'
import { AutomationsSection } from '@/pages/projects/settings/gitlab/automations/AutomationsSection'
import { DeadEventsSection } from '@/pages/projects/settings/gitlab/events/DeadEventsSection'
import { LinksSection } from '@/pages/projects/settings/gitlab/links/LinksSection'
import { projectHomePath } from '@/router/constants'

/**
 * Lien avec GitLab : les dépôts liés et les événements en échec pour qui gère les réglages, les règles
 * d'automatisation pour qui gère le workflow (en lecture pour les autres membres). Sans l'un ni l'autre droit, retour à l'aperçu.
 */
export const ProjectGitlabTab = (): ReactElement => {
  const { project } = useProjectContext()
  const canSettings: boolean = project.permissions.includes('project.settings.manage')
  const canWorkflow: boolean = project.permissions.includes('project.workflow.manage')

  if (!canSettings && !canWorkflow) {
    return (
      <Navigate
        to={projectHomePath(project.id)}
        replace
      />
    )
  }

  return (
    <Box className={classes['stack']}>
      {canSettings && <LinksSection project={project} />}
      <AutomationsSection project={project} />
      {canSettings && <DeadEventsSection project={project} />}
    </Box>
  )
}
