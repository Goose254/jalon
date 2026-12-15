// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Navigate } from 'react-router'

// -- Imports internes --
import { GuestScopeTab } from '@/pages/guests/GuestScopeTab'
import { useProjectContext } from '@/pages/projects/project/useProjectContext'
import { projectHomePath } from '@/router/constants'

/** Section « Invités » des paramètres d'un projet ; sans le droit de gérer les invités, retour à l'aperçu. */
export const ProjectGuestsTab = (): ReactElement => {
  const { project } = useProjectContext()

  if (!project.permissions.includes('project.guests.manage')) {
    return (
      <Navigate
        to={projectHomePath(project.id)}
        replace
      />
    )
  }

  return <GuestScopeTab scope={{ kind: 'project', id: project.id }} />
}
