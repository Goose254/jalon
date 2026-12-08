/*
 * Onglets de la page d'un projet : leur ordre dans la barre, ceux qui existent pour la personne, et l'onglet qui s'ouvre
 * quand l'adresse n'en nomme aucun. La barre et l'entrée d'un projet lisent la même liste : l'entrée ne mène jamais à un
 * onglet que la barre ne montre pas.
 */

// -- Imports bibliothèques --
import { DEFAULT_PROJECT_ENTRY_TAB, type ProjectEntryTab } from '@jalon/shared'

// -- Imports internes --
import { PROJECT_TABS } from '@/router/constants'
import type { ProjectTabAvailability } from '@/types/projects/projectTabs.types'

/** Onglets visibles, dans l'ordre de la barre. */
export const visibleProjectTabs = ({ reports, settings }: ProjectTabAvailability): string[] => [
  PROJECT_TABS.tickets,
  PROJECT_TABS.board,
  PROJECT_TABS.backlog,
  PROJECT_TABS.planning,
  PROJECT_TABS.documents,
  ...(reports ? [PROJECT_TABS.reports] : []),
  PROJECT_TABS.overview,
  ...(settings ? [PROJECT_TABS.settings] : []),
]

/** Segment d'adresse d'un onglet : « Planification » n'a pas d'adresse propre, il ouvre les versions. */
export const projectTabSegment = (tab: string): string =>
  tab === PROJECT_TABS.planning ? PROJECT_TABS.versions : tab

/**
 * Segment de l'onglet qui s'ouvre à l'entrée d'un projet : l'onglet choisi quand la barre le montre, sinon le premier
 * onglet de la barre.
 */
export const entryTabSegment = (
  preferred: ProjectEntryTab | undefined,
  visible: readonly string[],
): string => {
  const wanted: string = PROJECT_TABS[preferred ?? DEFAULT_PROJECT_ENTRY_TAB]
  const tab: string = visible.includes(wanted) ? wanted : (visible[0] ?? PROJECT_TABS.tickets)

  return projectTabSegment(tab)
}
