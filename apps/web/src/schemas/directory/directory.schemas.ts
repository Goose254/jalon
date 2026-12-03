// -- Imports bibliothèques --
import { z } from 'zod'

// -- Imports internes --
import { avatarSchema } from '@/schemas/shared/avatar.schemas'
import type { DirectoryGroup, DirectoryUser } from '@/types/directory/directory.types'

const usersSchema = z.object({
  users: z.array(
    z.object({
      id: z.string(),
      displayName: z.string(),
      email: z.string(),
      jobTitle: z.string().nullable().optional(),
      avatar: avatarSchema.optional(),
    }),
  ),
})

const groupsSchema = z.object({
  groups: z.array(z.object({ id: z.string(), name: z.string(), memberCount: z.number() })),
})

/** Lit GET /api/directory/users. */
export const parseDirectoryUsers = (payload: unknown): DirectoryUser[] =>
  usersSchema.parse(payload).users

/** Lit GET /api/directory/groups. */
export const parseDirectoryGroups = (payload: unknown): DirectoryGroup[] =>
  groupsSchema.parse(payload).groups
