/*
 * Rôles système : leur ensemble de clés est défini ici, jamais lu en base, si bien qu'une nouvelle version
 * peut l'étendre sans migration de données. Un rôle personnalisé stocke ses clés en base et les fait
 * valider contre le catalogue et sa portée à l'écriture comme à la lecture.
 */

// -- Imports internes --
import { PERMISSION_KEYS, isPermissionKey, isValidInScope } from './permissions.js'
import type { PermissionKey } from './permissions.js'

/** Portées où un rôle peut être accordé. */
export const ROLE_SCOPES = ['instance', 'project', 'space'] as const

export type RoleScope = (typeof ROLE_SCOPES)[number]

/** Indique si la valeur est une portée de rôle. */
export const isRoleScope = (value: unknown): value is RoleScope =>
  typeof value === 'string' && (ROLE_SCOPES as readonly string[]).includes(value)

/** Clés du catalogue valides pour la portée donnée. */
export const keysValidInScope = (scope: RoleScope): readonly PermissionKey[] =>
  PERMISSION_KEYS.filter((key) => isValidInScope(key, scope))

/** Identifiant stable du rôle d'administrateur de l'instance. */
export const INSTANCE_ADMIN_ROLE = 'instance-admin'

/** Identifiant stable du rôle d'administrateur d'un projet. */
export const PROJECT_ADMIN_ROLE = 'project-admin'

/** Identifiant stable du rôle d'administrateur d'un espace documentaire. */
export const SPACE_ADMIN_ROLE = 'space-admin'

type SystemRoleDefinition = { scope: RoleScope; keys: readonly PermissionKey[] }

const PROJECT_VIEWER_KEYS = [
  'project.read',
  'page.read',
] as const satisfies readonly PermissionKey[]

const PROJECT_MEMBER_KEYS = [
  ...PROJECT_VIEWER_KEYS,
  'issue.create',
  'issue.edit.own',
  'issue.transition',
  'issue.comment',
  'issue.attach',
  'issue.time.log',
  'page.create',
  'page.edit',
  'page.comment',
] as const satisfies readonly PermissionKey[]

const PROJECT_LEAD_KEYS = [
  ...PROJECT_MEMBER_KEYS,
  'issue.edit.any',
  'issue.assign',
  'issue.move',
  'issue.archive',
  'issue.time.manage',
  'project.time.report',
  'sprint.manage',
  'project.versions.manage',
  'page.delete',
  'page.comment.moderate',
] as const satisfies readonly PermissionKey[]

const SPACE_VIEWER_KEYS = ['page.read'] as const satisfies readonly PermissionKey[]

const SPACE_MEMBER_KEYS = [
  ...SPACE_VIEWER_KEYS,
  'page.create',
  'page.edit',
  'page.comment',
] as const satisfies readonly PermissionKey[]

export const SYSTEM_ROLES = {
  'instance-admin': { scope: 'instance', keys: keysValidInScope('instance') },
  'project-creator': { scope: 'instance', keys: ['instance.projects.create'] },
  'project-viewer': { scope: 'project', keys: PROJECT_VIEWER_KEYS },
  'project-member': { scope: 'project', keys: PROJECT_MEMBER_KEYS },
  'project-lead': { scope: 'project', keys: PROJECT_LEAD_KEYS },
  'project-admin': { scope: 'project', keys: keysValidInScope('project') },
  'space-creator': { scope: 'instance', keys: ['instance.spaces.create'] },
  'space-viewer': { scope: 'space', keys: SPACE_VIEWER_KEYS },
  'space-member': { scope: 'space', keys: SPACE_MEMBER_KEYS },
  'space-admin': { scope: 'space', keys: keysValidInScope('space') },
} as const satisfies Record<string, SystemRoleDefinition>

export type SystemRoleSlug = keyof typeof SYSTEM_ROLES

export const SYSTEM_ROLE_SLUGS: readonly SystemRoleSlug[] = Object.keys(
  SYSTEM_ROLES,
) as SystemRoleSlug[]

/** Indique si la valeur est l'identifiant d'un rôle système. */
export const isSystemRoleSlug = (value: unknown): value is SystemRoleSlug =>
  typeof value === 'string' && Object.hasOwn(SYSTEM_ROLES, value)

/** Clés d'un rôle système, telles que le code les définit. */
export const keysOfSystemRole = (slug: SystemRoleSlug): readonly PermissionKey[] =>
  SYSTEM_ROLES[slug].keys

/** Portée où un rôle système est accordé. */
export const scopeOfSystemRole = (slug: SystemRoleSlug): RoleScope => SYSTEM_ROLES[slug].scope

export type RoleKeyCheck = {
  /** Clés du catalogue valides pour la portée, sans doublon, dans l'ordre reçu. */
  valid: PermissionKey[]
  /** Valeurs inconnues du catalogue ou invalides pour la portée. */
  rejected: unknown[]
}

/** Sépare les clés acceptables pour un rôle de la portée donnée de celles qu'il faut refuser. */
export const checkRoleKeys = (scope: RoleScope, keys: readonly unknown[]): RoleKeyCheck => {
  const valid = new Set<PermissionKey>()
  const rejected: unknown[] = []
  for (const key of keys) {
    if (isPermissionKey(key) && isValidInScope(key, scope)) {
      valid.add(key)
    } else {
      rejected.push(key)
    }
  }

  return { valid: [...valid], rejected }
}
