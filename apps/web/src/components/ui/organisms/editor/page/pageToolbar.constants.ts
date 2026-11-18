/** Tracés des icônes des outils propres aux pages, sur une grille de 24 px. */
export const PAGE_TOOL_PATHS: Record<'table' | 'callout' | 'image' | 'pageRef', string> = {
  table: 'M4 5h16v14H4zM4 10h16M4 15h16M10 5v14M15 5v14',
  callout: 'M4 5h16v14H4zM8 9h8M8 13h5',
  image: 'M4 5h16v14H4zM8.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM4 17l5-5 4 4 3-3 4 4',
  pageRef: 'M7 3h7l5 5v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM14 3v5h5M9 14h6M9 17h4',
}

/** Types d'image que la route d'image sait servir. */
export const RASTER_IMAGE_TYPES: readonly string[] = [
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
]
