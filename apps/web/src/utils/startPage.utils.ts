/*
 * Page de départ après la connexion. Le dernier projet ouvert est retenu par navigateur, dans le stockage local : seul
 * son identifiant est gardé et il doit avoir la forme exacte d'un identifiant, la destination restant toujours une page
 * de projet de l'application.
 */

// -- Imports bibliothèques --
import type { StartPage } from '@jalon/shared'

// -- Imports internes --
import { projectHomePath, ROUTES } from '@/router/constants'

const STORAGE_KEY: string = 'jalon.lastProject'

const PROJECT_ID_PATTERN: RegExp = /^[A-Za-z0-9-]{1,64}$/

/** Retient le projet qu'on vient d'ouvrir ; un stockage indisponible est ignoré. */
export const rememberProject = (projectId: string): void => {
  if (!PROJECT_ID_PATTERN.test(projectId)) {
    return
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, projectId)
  } catch {
    // Stockage refusé : la page de départ retombe sur la liste des projets.
  }
}

/** Le dernier projet ouvert sur ce navigateur, ou null. */
export const lastProjectId = (): string | null => {
  try {
    const stored: string | null = window.localStorage.getItem(STORAGE_KEY)

    return stored !== null && PROJECT_ID_PATTERN.test(stored) ? stored : null
  } catch {
    return null
  }
}

/** Identifiant du projet que désigne un chemin de l'application, ou null hors d'une page de projet. */
export const projectIdOfPath = (pathname: string): string | null => {
  const [, section, id] = pathname.split('/')

  return `/${section ?? ''}` === ROUTES.projects && id !== undefined && id !== '' ? id : null
}

/** Adresse de la page de départ choisie ; sans choix, ou sans projet retenu, la liste des projets. */
export const startPagePath = (
  startPage: StartPage | undefined,
  lastProject: string | null,
): string => {
  if (startPage === 'home') {
    return ROUTES.dashboard
  }
  if (startPage === 'my_tickets') {
    return ROUTES.myTickets
  }
  if (startPage === 'last_project' && lastProject !== null) {
    return projectHomePath(lastProject)
  }

  return ROUTES.projects
}
