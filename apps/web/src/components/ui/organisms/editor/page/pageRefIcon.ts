// -- Imports internes --
import {
  DEFAULT_FOLDER_PATH,
  DEFAULT_PAGE_PATH,
  PAGE_ICON_PATHS,
} from '@/components/ui/atoms/constants/pageIcon.constants'
import type { ResolvedPageRef } from '@/components/ui/organisms/types/pageEditor.types'

/** Tracé de l'icône d'une page citée : celle choisie, ou celle par défaut de son genre. */
export const pageRefIconPath = (page: ResolvedPageRef): string =>
  page.icon !== null && page.icon !== undefined
    ? PAGE_ICON_PATHS[page.icon]
    : page.pageKind === 'folder'
      ? DEFAULT_FOLDER_PATH
      : DEFAULT_PAGE_PATH
