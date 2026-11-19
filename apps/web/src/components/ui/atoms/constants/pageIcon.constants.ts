// -- Imports bibliothèques --
import type { PageIcon } from '@jalon/shared'

// -- Imports internes --
import { ICON_PATHS } from '@/components/ui/atoms/constants/icon.constants'

/** Tracés des icônes du catalogue des pages, sur la même grille de 24 px et au même trait que le jeu de l'application. */
export const PAGE_ICON_PATHS: Record<PageIcon, string> = {
  folder: ICON_PATHS.folder,
  book: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11',
  rocket:
    'M12 3c3 2 5 5 5 9l-2 3H9l-2-3c0-4 2-7 5-9zM9 15l-3 3 .5 3 3-1M15 15l3 3-.5 3-3-1M12 9.5h.01',
  bug: 'M9 8a3 3 0 0 1 6 0v8a3 3 0 0 1-6 0zM3 12h4M17 12h4M5 6l3 2M19 6l-3 2M5 19l3-2M19 19l-3-2M9 11h6',
  calendar:
    'M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM4 10h16M8 3v4M16 3v4',
  shield: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z',
  lightbulb:
    'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z',
  star: 'M12 4l2.5 5 5.5.8-4 3.9.9 5.5-4.9-2.6-4.9 2.6.9-5.5-4-3.9 5.5-.8z',
  flag: 'M6 21V4M6 5h11l-2 4 2 4H6',
  target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h.01',
  chart: 'M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6',
  code: 'M9 7l-5 5 5 5M15 7l5 5-5 5M13.5 5l-3 14',
  database:
    'M12 9c4.4 0 8-1.3 8-3s-3.6-3-8-3-8 1.3-8 3 3.6 3 8 3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3',
  cloud: 'M7 18a4 4 0 0 1-.5-8A5.5 5.5 0 0 1 17 8.5 4.8 4.8 0 0 1 17 18z',
  globe:
    'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9S9.5 5.5 12 3z',
  key: ICON_PATHS.key,
  lock: ICON_PATHS.lock,
  users: ICON_PATHS.users,
  user: ICON_PATHS.user,
  mail: 'M4 6h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM3.5 7.5L12 13l8.5-5.5',
  chat: 'M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-8l-4 4v-4H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z',
  bell: ICON_PATHS.bell,
  bookmark: 'M7 4h10a1 1 0 0 1 1 1v16l-6-4-6 4V5a1 1 0 0 1 1-1z',
  clipboard:
    'M9 4h6v3H9zM7 5.5H6a1 1 0 0 0-1 1V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V6.5a1 1 0 0 0-1-1h-1M9 12h6M9 16h4',
  checklist: 'M4 7l1.5 1.5L8 6M4 13l1.5 1.5L8 12M4 19l1.5 1.5L8 18M11 7h9M11 13h9M11 19h9',
  settings:
    'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1',
  wrench:
    'M15 4a4 4 0 0 0-3.5 5.8L4 17.3 6.7 20l7.5-7.5A4 4 0 0 0 20 9l-2.5 2.5-2.5-.5-.5-2.5L17 6a4 4 0 0 0-2-2z',
  tag: 'M3 4h8l10 10-7 7L3 11zM7.5 8h.01',
  heart: 'M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.5A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z',
  home: 'M4 11l8-7 8 7M6 10v10h12V10M10 20v-5h4v5',
  image:
    'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM8.5 9a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM4 17l5-5 4 4 3-3 4 4',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  map: 'M9 4l-5 2v14l5-2 6 2 5-2V4l-5 2zM9 4v14M15 6v14',
  package: 'M12 3l8 4v10l-8 4-8-4V7zM4 7l8 4 8-4M12 11v10',
  puzzle:
    'M10 4h4v2.5a1.5 1.5 0 1 0 3 0V4h3v5h-2.5a1.5 1.5 0 1 0 0 3H20v8h-5v-2.5a1.5 1.5 0 1 0-3 0V20H4v-5h2.5a1.5 1.5 0 1 0 0-3H4V4h6z',
  search: ICON_PATHS.search,
  server:
    'M5 4h14a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM5 13h14a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1zM8 7.5h.01M8 16.5h.01',
  terminal:
    'M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM7 10l3 2.5L7 15M12 15h5',
  trophy: 'M8 4h8v6a4 4 0 0 1-8 0zM8 6H4v2a3 3 0 0 0 4 2.8M16 6h4v2a3 3 0 0 1-4 2.8M12 14v4M8 20h8',
  bolt: 'M13 3L5 13.5h6L10 21l8-10.5h-6z',
}

/** Icône par défaut d'une page, d'un dossier fermé et d'un dossier ouvert dans l'arbre. */
export const DEFAULT_PAGE_PATH: string = ICON_PATHS.doc
export const DEFAULT_FOLDER_PATH: string = ICON_PATHS.folder
export const DEFAULT_FOLDER_OPEN_PATH: string =
  'M3 8a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v1M3 11h19l-2 7a2 2 0 0 1-2 1.5H5a2 2 0 0 1-2-2z'
