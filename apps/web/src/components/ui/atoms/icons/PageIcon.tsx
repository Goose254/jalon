// -- Imports bibliothèques --
import type { ReactElement } from 'react'

// -- Imports internes --
import {
  DEFAULT_FOLDER_OPEN_PATH,
  DEFAULT_FOLDER_PATH,
  DEFAULT_PAGE_PATH,
  PAGE_ICON_PATHS,
} from '@/components/ui/atoms/constants/pageIcon.constants'
import classes from '@/components/ui/atoms/icons/Icon.module.css'
import colors from '@/components/ui/atoms/icons/PageIcon.module.css'
import type { PageIconProps } from '@/components/ui/atoms/types/icon.types'

/** Tracé à dessiner : l'icône choisie, ou celle par défaut du genre (dossier ouvert ou fermé). */
const pathOf = ({ kind, icon, open }: PageIconProps): string => {
  if (icon !== null && icon !== undefined) {
    return PAGE_ICON_PATHS[icon]
  }
  if (kind === 'folder') {
    return open === true ? DEFAULT_FOLDER_OPEN_PATH : DEFAULT_FOLDER_PATH
  }

  return DEFAULT_PAGE_PATH
}

/** Icône décorative d'une page ou d'un dossier ; la couleur est un nom de jeton du thème. */
export const PageIcon = (props: PageIconProps): ReactElement => {
  const { color, className } = props
  const tone: string | undefined = color === null || color === undefined ? undefined : colors[color]

  return (
    <svg
      className={[classes['icon'], tone, className].filter(Boolean).join(' ')}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <path d={pathOf(props)} />
    </svg>
  )
}
