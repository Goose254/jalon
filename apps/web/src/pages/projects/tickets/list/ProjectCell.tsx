// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import type { ProjectCellProps } from '@/pages/projects/tickets/list/list.types'
import classes from '@/pages/projects/tickets/shared/Tickets.module.css'

/** Projet d'un ticket : sa clé en police fixe, son nom dessous. */
export const ProjectCell = ({ project }: ProjectCellProps): ReactElement => {
  const { t } = useTranslation('tickets')

  if (project === null) {
    return <span className={classes['muted']}>{t('fields.notSet')}</span>
  }

  return (
    <span
      className={classes['projectCell']}
      title={project.name}
    >
      <span className={classes['keyText']}>{project.key}</span>
      <span className={classes['projectName']}>{project.name}</span>
    </span>
  )
}
