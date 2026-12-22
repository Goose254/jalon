/*
 * Catalogue des clés de permission. Chaque clé déclare les portées où elle peut être accordée : le serveur
 * et l'interface lisent la même table, si bien qu'une clé n'existe qu'à un seul endroit.
 */

/** Niveaux auxquels un rôle est accordé : l'instance, un projet ou un espace documentaire autonome. */
export const PERMISSION_SCOPES = ['instance', 'project', 'space'] as const

export type PermissionScope = (typeof PERMISSION_SCOPES)[number]

export const PERMISSIONS = {
  'issue.create': ['project'],
  'issue.edit.own': ['project'],
  'issue.edit.any': ['project'],
  'issue.transition': ['project'],
  'issue.assign': ['project'],
  'issue.delete': ['project'],
  'issue.archive': ['project'],
  'issue.move': ['project'],
  'issue.comment': ['project'],
  'issue.comment.moderate': ['project'],
  'issue.attach': ['project'],
  'issue.time.log': ['project'],
  'issue.time.manage': ['project'],
  'page.read': ['project', 'space'],
  'page.create': ['project', 'space'],
  'page.edit': ['project', 'space'],
  'page.delete': ['project', 'space'],
  'page.restrict': ['project', 'space'],
  'page.comment': ['project', 'space'],
  'page.comment.moderate': ['project', 'space'],
  'space.settings.manage': ['space'],
  'space.members.manage': ['space'],
  'sprint.manage': ['project'],
  'project.read': ['project'],
  'project.settings.manage': ['project'],
  'project.members.manage': ['project'],
  'project.archive': ['project'],
  'project.workflow.manage': ['project'],
  'project.fields.manage': ['project'],
  'project.versions.manage': ['project'],
  'project.webhooks.manage': ['project'],
  'project.templates.manage': ['project'],
  'project.automation.manage': ['project'],
  'project.recurrence.manage': ['project'],
  'project.mail.manage': ['project'],
  'project.time.report': ['project'],
  'project.guests.manage': ['project', 'space'],
  'instance.users.manage': ['instance'],
  'instance.roles.manage': ['instance'],
  'instance.groups.manage': ['instance'],
  'instance.audit.read': ['instance'],
  'instance.projects.create': ['instance'],
  'instance.projects.administer': ['instance'],
  'instance.integrations.manage': ['instance'],
  'instance.service_accounts.manage': ['instance'],
  'instance.spaces.create': ['instance'],
  'instance.settings.manage': ['instance'],
} as const satisfies Record<string, readonly PermissionScope[]>

export type PermissionKey = keyof typeof PERMISSIONS

export const PERMISSION_KEYS: readonly PermissionKey[] = Object.keys(PERMISSIONS) as PermissionKey[]

/** Indique si la valeur est une clé du catalogue. */
export const isPermissionKey = (value: unknown): value is PermissionKey =>
  typeof value === 'string' && Object.hasOwn(PERMISSIONS, value)

/** Portées où la clé peut être accordée. */
export const scopesOf = (key: PermissionKey): readonly PermissionScope[] => PERMISSIONS[key]

/** Indique si la clé est valide pour la portée donnée. */
export const isValidInScope = (key: PermissionKey, scope: PermissionScope): boolean =>
  scopesOf(key).includes(scope)
