// -- Imports bibliothèques --
import { useOutletContext } from 'react-router'

// -- Imports internes --
import type { ProjectContext } from '@/pages/projects/project/project.types'

/** Projet affiché par la page parente, pour les onglets. */
export const useProjectContext = (): ProjectContext => useOutletContext<ProjectContext>()
