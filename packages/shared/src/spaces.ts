/*
 * Une clé d'espace documentaire a la forme d'une clé de projet et partage son espace de noms : la base de
 * connaissances d'un projet porte la clé du projet, si bien qu'une clé désigne un seul conteneur.
 */

import { PROJECT_KEY_PATTERN, isProjectKey } from './projects.js'

export const SPACE_KEY_PATTERN = PROJECT_KEY_PATTERN

/** Indique si la valeur est une clé d'espace bien formée. */
export const isSpaceKey = (value: unknown): value is string => isProjectKey(value)
