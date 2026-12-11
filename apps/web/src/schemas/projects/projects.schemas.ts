// -- Imports bibliothèques --
import { DEFAULT_PROJECT_ENTRY_TAB, PROJECT_ENTRY_TABS, PROJECT_KEY_PATTERN } from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import { avatarSchema } from '@/schemas/shared/avatar.schemas'
import type { UserRef } from '@/types/issues/issues.types'
import type { GrantableRole, Project, ProjectMember } from '@/types/projects/projects.types'

const permissionKeys = z.array(z.string())

const projectSchema = z.object({
  id: z.string(),
  key: z.string(),
  name: z.string(),
  description: z.string(),
  category: z.string().nullable(),
  lead: z.object({ id: z.string(), displayName: z.string() }).nullable(),
  archivedAt: z.string().nullable(),
  createdAt: z.string(),
  sprintsEnabled: z.boolean(),
  timeTrackingEnabled: z.boolean().default(false),
  entryTab: z.enum(PROJECT_ENTRY_TABS).default(DEFAULT_PROJECT_ENTRY_TAB),
  permissions: permissionKeys,
})

const roleSchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  isSystem: z.boolean(),
})

const memberSchema = z.object({
  id: z.string(),
  principalType: z.enum(['user', 'group', 'service_account']),
  principalId: z.string(),
  name: z.string(),
  email: z.string().nullable(),
  jobTitle: z.string().nullable().optional(),
  avatar: avatarSchema.nullable().optional(),
  active: z.boolean(),
  memberCount: z.number().nullable(),
  role: roleSchema,
  selfGranted: z.boolean(),
  grantedAt: z.string(),
})

const grantableRoleSchema = roleSchema.extend({ keys: permissionKeys, grantable: z.boolean() })

/** Lit un projet (création, lecture, réglages, archivage). */
export const parseProject = (payload: unknown): Project => projectSchema.parse(payload) as Project

/** Lit GET /api/projects. */
export const parseProjects = (payload: unknown): Project[] =>
  z.object({ projects: z.array(projectSchema) }).parse(payload).projects as Project[]

/** Lit un accord de rôle sur un projet. */
export const parseMember = (payload: unknown): ProjectMember => memberSchema.parse(payload)

/** Lit GET /api/projects/:projectId/members. */
export const parseMembers = (payload: unknown): ProjectMember[] =>
  z.object({ members: z.array(memberSchema) }).parse(payload).members

/** Lit GET /api/projects/:projectId/roles. */
export const parseGrantableRoles = (payload: unknown): GrantableRole[] =>
  z.object({ roles: z.array(grantableRoleSchema) }).parse(payload).roles as GrantableRole[]

/** Lit GET /api/projects/:projectId/people. */
export const parsePeople = (payload: unknown): UserRef[] =>
  z
    .object({
      people: z.array(
        z.object({ id: z.string(), displayName: z.string(), avatar: avatarSchema.optional() }),
      ),
    })
    .parse(payload).people

/** Forme d'une clé de projet, la même que côté serveur. */
export const projectKeySchema = z.string().regex(PROJECT_KEY_PATTERN)

/** Formulaire de création : les champs libres restent des textes, vides tolérés. */
export const createProjectFormSchema = z.object({
  name: z.string().trim().min(1).max(120),
  key: projectKeySchema,
  category: z.string().trim().max(60),
  description: z.string().max(4000),
})

/** Formulaire des réglages. */
export const settingsFormSchema = z.object({
  name: z.string().trim().min(1).max(120),
  category: z.string().trim().max(60),
  description: z.string().max(4000),
})
