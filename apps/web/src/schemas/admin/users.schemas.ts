// -- Imports bibliothèques --
import { z } from 'zod'

// -- Imports internes --
import { avatarSchema } from '@/schemas/shared/avatar.schemas'
import type {
  AdminUser,
  ChangedUser,
  IssuedInvitation,
  IssuedLink,
  UserDetail,
  UsersResponse,
} from '@/types/admin/users.types'

const statusSchema = z.enum(['invited', 'active', 'deactivated'])

const adminUserSchema = z.object({
  id: z.string(),
  email: z.string(),
  displayName: z.string(),
  firstName: z.string().default(''),
  lastName: z.string().default(''),
  jobTitle: z.string().nullable().default(null),
  avatar: avatarSchema.optional(),
  status: statusSchema,
  isInstanceAdmin: z.boolean(),
  createdAt: z.string(),
  lastSignInAt: z.string().nullable(),
  signInProviders: z.array(z.enum(['local', 'gitlab'])),
  openLink: z
    .object({ id: z.string(), purpose: z.enum(['invite', 'reset']), expiresAt: z.string() })
    .nullable(),
})

const factorsSchema = z.object({
  passwordSet: z.boolean(),
  totpEnrolled: z.boolean(),
  passkeyCount: z.number(),
  recoveryCodesLeft: z.number(),
})

const sessionSchema = z.object({
  ref: z.string(),
  userAgent: z.string().nullable(),
  ip: z.string().nullable(),
  method: z.string(),
  createdAt: z.string(),
  lastSeenAt: z.string(),
})

const usersResponseSchema = z.object({
  users: z.array(adminUserSchema),
  counts: z.object({ invited: z.number(), active: z.number(), deactivated: z.number() }),
})

const userDetailSchema = z.object({
  user: adminUserSchema,
  factors: factorsSchema,
  sessions: z.array(sessionSchema),
})

const changedUserSchema = z.object({
  id: z.string(),
  email: z.string(),
  displayName: z.string(),
  status: statusSchema,
  isInstanceAdmin: z.boolean(),
})

const issuedLinkSchema = z.object({
  link: z.string(),
  expiresAt: z.string(),
  mailSent: z.boolean(),
})

const issuedInvitationSchema = z.object({
  id: z.string(),
  userId: z.string(),
  link: z.string(),
  expiresAt: z.string(),
  mailSent: z.boolean(),
})

/** Lit GET /api/admin/users : les comptes et leurs effectifs par état. */
export const parseUsersResponse = (payload: unknown): UsersResponse =>
  usersResponseSchema.parse(payload)

/** Lit GET /api/admin/users/:id. */
export const parseUserDetail = (payload: unknown): UserDetail => userDetailSchema.parse(payload)

/** Lit le compte de la liste renvoyé par une modification du profil. */
export const parseAdminUser = (payload: unknown): AdminUser => adminUserSchema.parse(payload)

/** Lit le compte renvoyé par une modification. */
export const parseChangedUser = (payload: unknown): ChangedUser => changedUserSchema.parse(payload)

/** Lit le lien de réinitialisation émis. */
export const parseIssuedLink = (payload: unknown): IssuedLink => issuedLinkSchema.parse(payload)

/** Lit l'invitation émise. */
export const parseIssuedInvitation = (payload: unknown): IssuedInvitation =>
  issuedInvitationSchema.parse(payload)
