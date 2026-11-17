/*
 * Vocabulaire de la planification partagé entre l'API et l'interface : états des sprints et des versions, bornes
 * des points d'histoire et traitements des tickets non terminés à la livraison d'une version.
 */

/** États d'un sprint : un projet n'a jamais plus d'un sprint actif ; un sprint clos ne change plus. */
export const SPRINT_STATES = ['planned', 'active', 'closed'] as const

export type SprintState = (typeof SPRINT_STATES)[number]

/** États d'une version : une version archivée ne reçoit plus de ticket. */
export const VERSION_STATES = ['unreleased', 'released', 'archived'] as const

export type VersionState = (typeof VERSION_STATES)[number]

/** Ce qu'on fait des tickets non terminés d'une version qu'on livre. */
export const VERSION_RELEASE_TREATMENTS = ['keep', 'move', 'clear'] as const

export type VersionReleaseTreatment = (typeof VERSION_RELEASE_TREATMENTS)[number]

export const ISSUE_POINTS_MAX = 999

/** Vrai pour des points valides : de 0 à `ISSUE_POINTS_MAX`, une décimale au plus. */
export const isValidPoints = (value: unknown): value is number =>
  typeof value === 'number' &&
  Number.isFinite(value) &&
  value >= 0 &&
  value <= ISSUE_POINTS_MAX &&
  Math.abs(value * 10 - Math.round(value * 10)) < 1e-9

export const SPRINT_NAME_MAX = 120
export const VERSION_NAME_MAX = 120
export const PLANNING_TEXT_MAX = 2000
