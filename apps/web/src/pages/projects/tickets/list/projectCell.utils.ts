// -- Imports internes --
import type { Issue } from '@/types/issues/issues.types'
import type { Project } from '@/types/projects/projects.types'

/** Projet d'un ticket parmi ceux que la personne lit ; nul quand la liste des projets ne le contient pas. */
export const projectOf = (projects: readonly Project[], issue: Issue): Project | null =>
  projects.find((project: Project): boolean => project.id === issue.projectId) ?? null
