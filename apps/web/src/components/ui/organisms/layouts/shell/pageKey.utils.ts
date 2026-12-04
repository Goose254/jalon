/** Espaces dont les sections sont des onglets au deuxième segment du chemin : la page y reste montée d'une section à l'autre. */
const TABBED_AREAS: readonly string[] = ['compte']

/**
 * Clé de la page montée dans la zone principale : elle ne change que quand on change de page, pas d'onglet. Elle
 * s'arrête au deuxième segment (un projet et ses onglets), ou au premier pour un espace à onglets.
 */
export const pageKeyOf = (pathname: string): string => {
  const segments: string[] = pathname.split('/')
  const depth: number = TABBED_AREAS.includes(segments[1] ?? '') ? 2 : 3

  return segments.slice(0, depth).join('/')
}
