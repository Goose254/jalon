// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Navigate } from 'react-router'

// -- Imports internes --
import { useProjectContext } from '@/pages/projects/project/useProjectContext'
import { WebhooksSection } from '@/pages/projects/settings/webhooks/WebhooksSection'
import { projectHomePath } from '@/router/constants'

/** Webhooks du projet, pour qui les gère ; sans le droit, retour à l'aperçu. */
export const ProjectWebhooksTab = (): ReactElement => {
  const { project } = useProjectContext()

  if (!project.permissions.includes('project.webhooks.manage')) {
    return (
      <Navigate
        to={projectHomePath(project.id)}
        replace
      />
    )
  }

  return <WebhooksSection project={project} />
}
