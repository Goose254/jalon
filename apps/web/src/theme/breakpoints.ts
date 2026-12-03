/*
 * Points de rupture de l'interface, les seuls admis dans les feuilles de style (`@media (width <= ...)` et
 * `@container (width < ...)`) ; un test refuse toute autre valeur. Les variables CSS ne valent pas dans une requête
 * média : les feuilles écrivent la valeur en clair, ce fichier en est la référence.
 *
 * - 40rem (640 px) : téléphone. Les champs passent sur une colonne, les boîtes et les panneaux deviennent des
 *   feuilles plein écran, le fil d'Ariane ne garde que le niveau courant, les tableaux défilent dans leur cadre.
 * - 56rem (896 px) : fenêtre étroite. La navigation devient un tiroir, les grilles à deux colonnes passent sur une.
 * - 72rem (1152 px) : écran moyen. Les grilles larges perdent une colonne ; sur un écran tactile, la navigation
 *   reste un tiroir jusqu'à cette largeur (téléphone à l'horizontale, tablette).
 */

/** Téléphone. */
export const PHONE_MAX: string = '40rem'

/** Fenêtre étroite : la navigation devient un tiroir. */
export const NARROW_MAX: string = '56rem'

/** Écran moyen. */
export const MEDIUM_MAX: string = '72rem'

/** Les trois valeurs admises dans les feuilles de style. */
export const BREAKPOINTS: readonly string[] = [PHONE_MAX, NARROW_MAX, MEDIUM_MAX]

/** Requête du téléphone, pour `useMediaQuery`. */
export const PHONE_QUERY: string = `(max-width: ${PHONE_MAX})`

/**
 * Requête du tiroir de navigation, pour `useMediaQuery` ; `Shell.module.css` porte la même. Un écran tactile garde le
 * tiroir jusqu'à l'écran moyen : un téléphone tenu à l'horizontale dépasse la fenêtre étroite.
 */
export const DRAWER_QUERY: string = `(max-width: ${NARROW_MAX}), (pointer: coarse) and (max-width: ${MEDIUM_MAX})`
