// -- Imports bibliothèques --
import { documentSchema } from '@jalon/editor'
import { PAGE_ICON_COLORS, PAGE_ICONS, PAGE_KINDS } from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import { avatarSchema } from '@/schemas/shared/avatar.schemas'
import type {
  AdminSpace,
  ArchivedPage,
  CollabTicketResponse,
  CreatedVersion,
  PageChild,
  PageComment,
  PageListing,
  PageRelation,
  PageCommentPage,
  PageNotificationPage,
  PageOrphan,
  PageRestrictions,
  PageTree,
  PageView,
  ReferenceItem,
  SpaceView,
  VersionDetail,
  VersionPage,
  VersionSummary,
} from '@/types/spaces/spaces.types'

const personRef = z.object({
  id: z.string(),
  displayName: z.string(),
  kind: z.enum(['person', 'service_account']).optional(),
  avatar: avatarSchema.optional(),
})

const spaceSchema = z.object({
  id: z.string(),
  key: z.string(),
  name: z.string(),
  description: z.string(),
  projectId: z.string().nullable(),
  archivedAt: z.string().nullable(),
  createdAt: z.string(),
  permissions: z.array(z.string()),
})

// Un nom hors du catalogue (écrit par une version plus récente) se lit comme absent.
const iconSchema = z.enum(PAGE_ICONS).nullable().catch(null).default(null)
const iconColorSchema = z.enum(PAGE_ICON_COLORS).nullable().catch(null).default(null)
const kindSchema = z.enum(PAGE_KINDS).catch('page').default('page')

const nodeSchema = z.object({
  id: z.string(),
  parentId: z.string().nullable(),
  title: z.string(),
  kind: kindSchema,
  icon: iconSchema,
  iconColor: iconColorSchema,
  rank: z.string(),
  viewRestricted: z.boolean(),
  editRestricted: z.boolean(),
})

const ancestorSchema = z.object({
  id: z.string(),
  title: z.string(),
  kind: kindSchema,
  icon: iconSchema,
  iconColor: iconColorSchema,
})

const pageSchema = z.object({
  id: z.string(),
  spaceId: z.string(),
  spaceKey: z.string(),
  parentId: z.string().nullable(),
  title: z.string(),
  kind: kindSchema,
  icon: iconSchema,
  iconColor: iconColorSchema,
  rank: z.string(),
  content: z.unknown(),
  contentFlagged: z.boolean(),
  author: personRef.nullable(),
  lastEditor: personRef.nullable(),
  archivedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  viewRestricted: z.boolean(),
  editRestricted: z.boolean(),
  ancestors: z.array(ancestorSchema),
  permissions: z.array(z.string()),
})

const principalSchema = z.object({
  type: z.enum(['user', 'group']),
  id: z.string(),
  name: z.string(),
  active: z.boolean(),
})

const sideSchema = z.object({
  own: z.array(principalSchema).nullable(),
  inheritedFrom: z.array(ancestorSchema),
})

const versionSchema = z.object({
  id: z.string(),
  sequence: z.number(),
  label: z.string().nullable(),
  origin: z.enum(['close', 'idle', 'manual', 'restore']),
  author: personRef.nullable(),
  contributors: z.array(personRef),
  createdAt: z.string(),
})

const referenceSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('page'),
    id: z.string(),
    title: z.string(),
    pageKind: kindSchema,
    icon: iconSchema,
    iconColor: iconColorSchema,
    spaceId: z.string(),
    spaceKey: z.string(),
  }),
  z.object({
    kind: z.literal('issue'),
    id: z.string(),
    key: z.string(),
    title: z.string(),
    projectId: z.string(),
    number: z.number(),
  }),
])

/** Lit un espace (création, lecture, réglages, archivage). */
export const parseSpace = (payload: unknown): SpaceView => spaceSchema.parse(payload) as SpaceView

/** Lit GET /api/spaces. */
export const parseSpaces = (payload: unknown): SpaceView[] =>
  z.object({ spaces: z.array(spaceSchema) }).parse(payload).spaces as SpaceView[]

/** Lit GET /api/spaces/:id/pages. */
export const parsePageTree = (payload: unknown): PageTree =>
  z.object({ pages: z.array(nodeSchema), truncated: z.boolean() }).parse(payload)

/** Lit les listes de pages enfants. */
export const parsePageChildren = (payload: unknown): PageChild[] =>
  z.object({ pages: z.array(nodeSchema.extend({ hasChildren: z.boolean() })) }).parse(payload).pages

/** Lit une page créée : seul de quoi la placer dans l'arbre importe. */
export const parsePage = (payload: unknown): PageView => pageSchema.parse(payload) as PageView

/** Lit GET /api/spaces/:id/pages/archived. */
export const parseArchivedPages = (payload: unknown): ArchivedPage[] =>
  z
    .object({
      pages: z.array(
        z.object({
          id: z.string(),
          title: z.string(),
          parentId: z.string().nullable(),
          archivedAt: z.string(),
        }),
      ),
    })
    .parse(payload).pages

/** Lit GET /api/pages/:id/restrictions. */
export const parseRestrictions = (payload: unknown): PageRestrictions =>
  z.object({ view: sideSchema, edit: sideSchema }).parse(payload)

/** Lit une version sans contenu. */
export const parseVersionSummary = (payload: unknown): VersionSummary =>
  versionSchema.parse(payload)

/** Lit GET /api/pages/:id/versions. */
export const parseVersionPage = (payload: unknown): VersionPage =>
  z.object({ versions: z.array(versionSchema), nextCursor: z.string().nullable() }).parse(payload)

/** Lit une version avec son contenu. */
export const parseVersionDetail = (payload: unknown): VersionDetail =>
  versionSchema.extend({ content: z.unknown() }).parse(payload)

/** Lit la réponse de la création d'une version. */
export const parseCreatedVersion = (payload: unknown): CreatedVersion =>
  z.object({ version: versionSchema, created: z.boolean() }).parse(payload)

/** Lit GET /references, /mentioned-in et la résolution. */
export const parseReferences = (payload: unknown, key: 'items' | 'resolved'): ReferenceItem[] =>
  z.object({ [key]: z.array(referenceSchema) }).parse(payload)[key] as ReferenceItem[]

/** Lit GET /api/page-notifications. */
export const parsePageNotificationPage = (payload: unknown): PageNotificationPage =>
  z
    .object({
      notifications: z.array(
        z.object({
          id: z.string(),
          kind: z.literal('mentioned'),
          page: z.object({
            id: z.string(),
            title: z.string(),
            spaceId: z.string(),
            spaceKey: z.string(),
          }),
          actor: personRef.nullable(),
          createdAt: z.string(),
          read: z.boolean(),
        }),
      ),
      nextCursor: z.string().nullable(),
      unreadCount: z.number(),
    })
    .parse(payload)

/** Lit GET /api/admin/spaces. */
export const parseAdminSpaces = (payload: unknown): AdminSpace[] =>
  z
    .object({
      spaces: z.array(
        z.object({
          id: z.string(),
          key: z.string(),
          name: z.string(),
          projectId: z.string().nullable(),
          memberCount: z.number(),
          pageCount: z.number(),
          archived: z.boolean(),
        }),
      ),
    })
    .parse(payload).spaces

/** Lit GET /api/admin/page-orphans. */
export const parsePageOrphans = (payload: unknown): PageOrphan[] =>
  z
    .object({
      pages: z.array(
        z.object({
          pageId: z.string(),
          spaceId: z.string(),
          spaceKey: z.string(),
          since: z.string(),
        }),
      ),
    })
    .parse(payload).pages

/** Lit la réponse du billet de connexion. */
export const parseCollabTicket = (payload: unknown): CollabTicketResponse =>
  z.object({ ticket: z.string(), readOnly: z.boolean() }).parse(payload)

const commentSchema = z.object({
  id: z.string(),
  author: personRef.nullable(),
  body: documentSchema,
  createdAt: z.string(),
  editedAt: z.string().nullable(),
  resolved: z.boolean(),
  resolvedAt: z.string().nullable(),
  resolvedBy: personRef.nullable(),
})

/** Lit un commentaire de page. */
export const parsePageComment = (payload: unknown): PageComment =>
  commentSchema.parse(payload) as PageComment

/** Lit GET /api/pages/:id/comments. */
export const parsePageCommentPage = (payload: unknown): PageCommentPage =>
  z
    .object({ comments: z.array(commentSchema), nextCursor: z.string().nullable() })
    .parse(payload) as PageCommentPage

/** Lit GET /api/pages/:id/listing et /api/spaces/:id/listing. */
export const parsePageListing = (payload: unknown): PageListing =>
  z
    .object({
      items: z.array(
        nodeSchema.extend({
          hasChildren: z.boolean(),
          updatedAt: z.string(),
          lastEditor: personRef.nullable(),
        }),
      ),
      truncated: z.boolean(),
    })
    .parse(payload) as PageListing

const relationSchema = z.object({
  id: z.string(),
  note: z.string(),
  createdAt: z.string(),
  target: referenceSchema,
})

/** Lit un lien explicite. */
export const parseRelation = (payload: unknown): PageRelation =>
  relationSchema.parse(payload) as PageRelation

/** Lit GET /api/pages/:id/relations. */
export const parseRelations = (payload: unknown): PageRelation[] =>
  z.object({ items: z.array(relationSchema) }).parse(payload).items as PageRelation[]
