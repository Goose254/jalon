// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Navigate } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { useProjectContext } from '@/pages/projects/project/useProjectContext'
import { ArchiveCard } from '@/pages/projects/settings/ArchiveCard'
import { SettingsForm } from '@/pages/projects/settings/SettingsForm'
import classes from '@/pages/projects/shared/Projects.module.css'
import { projectHomePath } from '@/router/constants'

/** Paramètres : réglages et, avec le droit d'archiver, l'archivage. Sans le droit de réglage, retour à l'aperçu. */
export const ProjectSettingsTab = (): ReactElement => {
  const { project } = useProjectContext()

  if (!project.permissions.includes('project.settings.manage')) {
    return (
      <Navigate
        to={projectHomePath(project.id)}
        replace
      />
    )
  }

  return (
    <Box className={classes['formStack']}>
      <SettingsForm project={project} />
      {project.permissions.includes('project.archive') && <ArchiveCard project={project} />}
    </Box>
  )
}
