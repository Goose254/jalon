/*
 * Vocabulaire du lien avec GitLab partagé entre l'API et l'interface : déclencheurs des automatisations, états des
 * événements et nom de branche proposé pour un ticket.
 */

/** Événements d'une demande de fusion qui peuvent déclencher une règle d'automatisation. */
export const GITLAB_AUTOMATION_TRIGGERS = [
  'merge_request_opened',
  'merge_request_merged',
  'merge_request_closed',
] as const

export type GitlabAutomationTrigger = (typeof GITLAB_AUTOMATION_TRIGGERS)[number]

/** États d'un événement reçu : en attente, en cours, traité, ou abandonné après trop d'échecs. */
export const GITLAB_EVENT_STATES = ['pending', 'processing', 'done', 'dead'] as const

export type GitlabEventState = (typeof GITLAB_EVENT_STATES)[number]

export const GITLAB_BRANCH_NAME_MAX = 100
export const GITLAB_CONNECTION_NAME_MAX = 100

/** Part du nom de branche proposé qui vient du titre : assez courte pour rester lisible dans GitLab. */
const SLUG_MAX = 50

const BRANCH_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._/-]*$/

/** Vrai pour un nom de branche prudent : lettres, chiffres, `.`, `_`, `-` et `/`, sans suites interdites par git. */
export const isValidBranchName = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length > 0 &&
  value.length <= GITLAB_BRANCH_NAME_MAX &&
  BRANCH_NAME_PATTERN.test(value) &&
  !value.includes('..') &&
  !value.includes('//') &&
  !value.includes('/.') &&
  !value.includes('@{') &&
  !/[./]$/.test(value) &&
  !value.endsWith('.lock')

/** Titre réduit à des minuscules ASCII séparées par des tirets, au plus `SLUG_MAX` caractères. */
export const slugify = (title: string): string =>
  title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, SLUG_MAX)
    .replace(/-+$/g, '')

/** Nom de branche proposé pour un ticket : sa clé puis son titre, le tout en minuscules (`abc-12-corriger-la-page`). */
export const proposeBranchName = (issueKey: string, title: string): string => {
  const slug = slugify(title)

  return slug === '' ? issueKey.toLowerCase() : `${issueKey.toLowerCase()}-${slug}`
}
