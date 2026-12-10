// -- Imports bibliothèques --
import type { HomeLayout } from '@jalon/shared'

// -- Imports internes --
import { parseHome, parseRecents } from '@/schemas/overview/home.schemas'
import { apiClient } from '@/services/api/client'
import type { Home, HomeRecent, RecentTarget } from '@/types/overview/home.types'

/** La page d'accueil de la personne : un seul appel, borné. */
export const fetchHome = async (): Promise<Home> => parseHome(await apiClient.get<unknown>('/home'))

/** Les consultations récentes lisibles, pour la palette. */
export const fetchRecents = async (): Promise<HomeRecent[]> =>
  parseRecents(await apiClient.get<unknown>('/recents'))

/** Note l'ouverture d'un ticket ou d'une page ; le serveur n'écrit qu'une fois par quelques minutes. */
export const recordView = async (target: RecentTarget): Promise<void> => {
  await apiClient.post<unknown>('/recents', target)
}

/** Enregistre la disposition de l'accueil ; `null` rétablit celle d'origine. */
export const saveHomeLayout = async (layout: HomeLayout | null): Promise<void> => {
  await apiClient.put<unknown>('/home/layout', { layout })
}
