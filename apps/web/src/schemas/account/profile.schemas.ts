// -- Imports bibliothèques --
import {
  AVATAR_COLORS,
  DATE_FORMATS,
  START_PAGES,
  THEME_PREFERENCES,
  firstNameSchema,
  jobTitleSchema,
  lastNameSchema,
  preferredNameSchema,
} from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import type { AccountPreferences, AccountProfile } from '@/types/account/profile.types'

const profileSchema = z.object({
  email: z.string(),
  displayName: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  preferredName: z.string().nullable(),
  jobTitle: z.string().nullable(),
  avatarColor: z.enum(AVATAR_COLORS).nullable(),
  memberSince: z.string(),
  signIn: z.object({
    password: z.boolean(),
    authenticator: z.boolean(),
    passkeys: z.number(),
    provider: z.object({ linked: z.boolean(), username: z.string().nullable() }),
  }),
  instanceRoles: z.array(z.string()),
  emailChange: z.enum(['available', 'mail_unconfigured', 'no_password']),
})

const preferencesSchema = z.object({
  timeZone: z.string().nullable(),
  dateFormat: z.enum(DATE_FORMATS).nullable(),
  theme: z.enum(THEME_PREFERENCES).nullable(),
  startPage: z.enum(START_PAGES),
})

/** Lit GET et PATCH /api/account/profile. */
export const parseProfile = (payload: unknown): AccountProfile => profileSchema.parse(payload)

/** Lit GET et PATCH /api/account/preferences. */
export const parsePreferences = (payload: unknown): AccountPreferences =>
  preferencesSchema.parse(payload)

/** Formulaire du nom : un prénom, un nom et un nom choisi dans les bornes du serveur. */
export const namesFormSchema = z.object({
  firstName: firstNameSchema,
  lastName: lastNameSchema,
  preferredName: preferredNameSchema,
  jobTitle: jobTitleSchema,
})

/** Formulaire du changement d'adresse : le mot de passe est saisi, l'adresse a la forme d'une adresse. */
export const emailFormSchema = z.object({
  currentPassword: z.string().min(1, 'currentRequired'),
  newEmail: z.string().trim().max(254, 'emailInvalid').pipe(z.email('emailInvalid')),
})
