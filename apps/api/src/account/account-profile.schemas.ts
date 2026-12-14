// -- Imports bibliothèques --
import {
  avatarColorSchema,
  dateFormatSchema,
  densitySchema,
  firstNameSchema,
  fontScaleSchema,
  jobTitleSchema,
  languageSchema,
  lastNameSchema,
  preferredNameSchema,
  projectEntryPreferenceSchema,
  startPageSchema,
  themeSchema,
  timeZoneSchema,
} from '@jalon/shared'
import { z } from 'zod'

/** Un texte vide efface la valeur facultative. */
const optionalText = (schema: z.ZodString): z.ZodType<string | null> =>
  schema.transform((value): string | null => (value === '' ? null : value))

/** Au moins un champ du profil : un corps vide est refusé. */
export const profileBody = z
  .object({
    firstName: firstNameSchema,
    lastName: lastNameSchema,
    preferredName: optionalText(preferredNameSchema).nullable(),
    jobTitle: optionalText(jobTitleSchema).nullable(),
    avatarColor: avatarColorSchema.nullable(),
  })
  .partial()
  .strict()
  .refine((body) => Object.keys(body).length > 0)

export type ProfileBody = z.infer<typeof profileBody>

/** Au moins une préférence d'affichage ; `null` reprend le réglage de l'instance. */
export const preferencesBody = z
  .object({
    timeZone: timeZoneSchema.nullable(),
    dateFormat: dateFormatSchema.nullable(),
    theme: themeSchema,
    startPage: startPageSchema,
    projectEntryTab: projectEntryPreferenceSchema,
    fontScale: fontScaleSchema.nullable(),
    density: densitySchema.nullable(),
    shortcutsEnabled: z.boolean().nullable(),
    language: languageSchema,
  })
  .partial()
  .strict()
  .refine((body) => Object.keys(body).length > 0)

const currentPassword = z.string().max(1000)

export const emailChangeBody = z.object({
  currentPassword,
  newEmail: z.string().trim().toLowerCase().max(254),
})

export const emailConfirmBody = z.object({ token: z.string().max(100) })

export const passkeyRenameBody = z.object({ name: z.string().trim().min(1).max(100) }).strict()
