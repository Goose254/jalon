// -- Imports bibliothèques --
import { ROLE_SCOPES } from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import { avatarSchema } from '@/schemas/shared/avatar.schemas'
import type {
  AccessBinding,
  AdminGroup,
  AdminProject,
  AdminRole,
  GroupDetail,
  GroupMember,
  PermissionArea,
} from '@/types/admin/authz.types'

const scopeSchema = z.enum(ROLE_SCOPES)

const bindingRoleSchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  isSystem: z.boolean(),
})

const roleSchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  scope: scopeSchema,
  isSystem: z.boolean(),
  keys: z.array(z.string()),
  grantCount: z.number(),
})

const areaSchema = z.object({
  area: z.string(),
  keys: z.array(z.object({ key: z.string(), scopes: z.array(z.string()) })),
})

const groupSchema = z.object({ id: z.string(), name: z.string(), memberCount: z.number() })

const memberSchema = z.object({
  id: z.string(),
  displayName: z.string(),
  email: z.string(),
  status: z.enum(['invited', 'active', 'deactivated']),
  avatar: avatarSchema.optional(),
})

const groupDetailSchema = z.object({
  group: groupSchema,
  members: z.array(memberSchema),
  grants: z.array(
    z.object({
      id: z.string(),
      role: bindingRoleSchema,
      scope: scopeSchema,
      project: z.object({ id: z.string(), key: z.string(), name: z.string() }).nullable(),
      space: z
        .object({ id: z.string(), key: z.string(), name: z.string() })
        .nullable()
        .default(null),
      grantedAt: z.string(),
    }),
  ),
})

const bindingSchema = z.object({
  id: z.string(),
  principalType: z.enum(['user', 'group']),
  principalId: z.string(),
  name: z.string(),
  email: z.string().nullable(),
  avatar: avatarSchema.nullable().optional(),
  active: z.boolean(),
  memberCount: z.number().nullable(),
  role: bindingRoleSchema,
  selfGranted: z.boolean(),
  grantedAt: z.string(),
})

const projectSchema = z.object({
  id: z.string(),
  key: z.string(),
  name: z.string(),
  lead: z.object({ id: z.string(), displayName: z.string() }).nullable(),
  memberCount: z.number(),
  archived: z.boolean(),
})

/** Lit GET /api/admin/roles. */
export const parseRoles = (payload: unknown): AdminRole[] =>
  z.object({ roles: z.array(roleSchema) }).parse(payload).roles

/** Lit un rôle renvoyé par une création ou une modification. */
export const parseRole = (payload: unknown): AdminRole => roleSchema.parse(payload)

/** Lit GET /api/admin/permissions : le catalogue par domaine. */
export const parsePermissionAreas = (payload: unknown): PermissionArea[] =>
  z.object({ areas: z.array(areaSchema) }).parse(payload).areas

/** Lit GET /api/admin/groups. */
export const parseGroups = (payload: unknown): AdminGroup[] =>
  z.object({ groups: z.array(groupSchema) }).parse(payload).groups

/** Lit un groupe renvoyé par une création ou un renommage. */
export const parseGroup = (payload: unknown): AdminGroup => groupSchema.parse(payload)

/** Lit GET /api/admin/groups/:id. */
export const parseGroupDetail = (payload: unknown): GroupDetail => groupDetailSchema.parse(payload)

/** Lit le membre renvoyé par un ajout. */
export const parseGroupMember = (payload: unknown): GroupMember => memberSchema.parse(payload)

/** Lit GET /api/admin/grants. */
export const parseBindings = (payload: unknown): AccessBinding[] =>
  z.object({ grants: z.array(bindingSchema) }).parse(payload).grants

/** Lit un accord renvoyé par une création. */
export const parseBinding = (payload: unknown): AccessBinding => bindingSchema.parse(payload)

/** Lit GET /api/admin/projects. */
export const parseAdminProjects = (payload: unknown): AdminProject[] =>
  z.object({ projects: z.array(projectSchema) }).parse(payload).projects
