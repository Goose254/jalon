// -- Imports bibliothèques --
import type { HomeBlockType } from '@jalon/shared'

// -- Imports internes --
import { MEDIUM_MAX } from '@/theme/breakpoints'

/** Blocs intégrés que l'accueil sait afficher, avec la clé de leur titre dans `overview`. */
export const HOME_BLOCKS = {
  assigned: 'home.assigned.title',
  activity: 'home.activity.title',
  notifications: 'home.notifications.title',
  watched: 'home.watched.title',
  sprints: 'home.sprints.title',
  pages: 'home.pages.title',
  recents: 'home.recents.title',
  due: 'home.due.title',
} as const satisfies Record<HomeBlockType, string>

/** Requête de l'accueil sur une colonne : la grille passe sur une colonne à l'écran moyen (`Home.module.css`). */
export const HOME_STACKED_QUERY: string = `(max-width: ${MEDIUM_MAX})`
