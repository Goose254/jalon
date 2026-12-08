// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Navigate } from 'react-router'

// -- Imports internes --
import { useProjectContext } from '@/pages/projects/project/useProjectContext'
import { visibleSettingsSections } from '@/pages/projects/settings/settingsSections.utils'
import { projectHomePath, projectSettingsPath } from '@/router/constants'

/** Adresse nue des paramètres : renvoie vers la première section que la personne peut ouvrir. */
export const ProjectSettingsIndex = (): ReactElement => {
  const { project } = useProjectContext()
  const first = visibleSettingsSections(project)[0]

  return (
    <Navigate
      to={
        first === undefined
          ? projectHomePath(project.id)
          : projectSettingsPath(project.id, first.value)
      }
      replace
    />
  )
}
