// -- Imports bibliothèques --
import type { IssuePriority, IssueStatusCategory } from '@jalon/shared'
import { ISSUE_PRIORITIES, ISSUE_STATUS_CATEGORIES } from '@jalon/shared'

/** Priorités proposées comme filtre, de la plus haute à la plus basse. */
export const PRIORITY_CHOICES: readonly IssuePriority[] = [...ISSUE_PRIORITIES].reverse()

/** Catégories de statut proposées comme filtre. */
export const CATEGORY_CHOICES: readonly IssueStatusCategory[] = ISSUE_STATUS_CATEGORIES

/** Valeur du sélecteur quand le filtre porte plusieurs valeurs : aucune ligne ne la choisit. */
export const MANY_VALUE: string = '__many__'

/** Valeur des filtres de personne et d'epic pour « moi » et « aucun ». */
export const ME_VALUE: string = 'me'
export const NONE_VALUE: string = 'none'
