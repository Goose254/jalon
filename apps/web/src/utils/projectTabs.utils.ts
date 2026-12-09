/*
 * Onglets de la page d'un projet : leur ordre dans la barre, ceux qui existent pour la personne, et l'onglet qui s'ouvre
 * quand l'adresse n'en nomme aucun (le choix de la personne, sinon celui du projet). La barre et l'entrée d'un projet lisent la même liste : l'entrée ne mène jamais à un
 * onglet que la barre ne montre pas.
 */

// -- Imports bibliothèques --
import { DEFAULT_PROJECT_ENTRY_TAB } from '@jalon/shared'
import type { ProjectEntryPreference, ProjectEntryTab } from '@jalon/shared'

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

/** Onglet voulu à l'entrée d'un projet : le choix de la personne, sinon celui du projet quand elle le suit. */
export const wantedEntryTab = (
  preferred: ProjectEntryPreference | undefined,
  projectTab: ProjectEntryTab | undefined,
): ProjectEntryTab =>
  preferred === undefined || preferred === 'project'
    ? (projectTab ?? DEFAULT_PROJECT_ENTRY_TAB)
    : preferred

/**
 * Segment de l'onglet qui s'ouvre à l'entrée d'un projet : l'onglet voulu quand la barre le montre, sinon le premier
 * onglet de la barre.
 */
export const entryTabSegment = (wanted: ProjectEntryTab, visible: readonly string[]): string => {
  const segment: string = PROJECT_TABS[wanted]
  const tab: string = visible.includes(segment) ? segment : (visible[0] ?? PROJECT_TABS.tickets)

  return projectTabSegment(tab)
}
