// -- Imports bibliothèques --
import { PAGE_ICON_COLORS, PAGE_ICONS, PAGE_KINDS } from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import type { PageCommentView } from '../../page-comments/page-comment.types.js'
import type { PageChild, PageNode, PageTree, PageView } from '../../pages/page.types.js'
import type { SpaceView } from '../../spaces/space.types.js'
import { actorSchema, dateTime, documentJson, isoOrNull, toActor } from '../core/dto.js'
import { pageOf } from '../core/pagination.js'

export const spaceSchema = z
  .object({
    id: z.uuid(),
    key: z.string(),
    name: z.string(),
    description: z.string(),
    projectId: z.uuid().nullable().describe('Set for the knowledge base of a project.'),
    archivedAt: dateTime.nullable(),
    createdAt: dateTime,
    permissions: z.array(z.string()).describe('Permission keys the token holds on this space.'),
  })
  .meta({ id: 'Space' })

export const spacePageSchema = pageOf(spaceSchema, 'SpacePage')

export const toSpace = (space: SpaceView): z.infer<typeof spaceSchema> => ({
  id: space.id,
  key: space.key,
  name: space.name,
  description: space.description,
  projectId: space.projectId,
  archivedAt: isoOrNull(space.archivedAt),
  createdAt: space.createdAt.toISOString(),
  permissions: [...space.permissions].sort(),
})

export const pageNodeSchema = z
  .object({
    id: z.uuid(),
    parentId: z.uuid().nullable(),
    title: z.string(),
    kind: z.enum(PAGE_KINDS).describe('`page` opens in the editor; `folder` holds other pages.'),
    icon: z.enum(PAGE_ICONS).nullable(),
    iconColor: z.enum(PAGE_ICON_COLORS).nullable(),
    editRestricted: z.boolean(),
    hasChildren: z.boolean().optional().describe('Only when listing children.'),
  })
  .meta({ id: 'PageNode' })

export const pageTreeSchema = z
  .object({
    items: z.array(pageNodeSchema).describe('Every visible page, parents before their children.'),
    truncated: z.boolean().describe('True when visible pages are missing from `items`.'),
  })
  .meta({ id: 'PageTree' })

export const pageChildrenSchema = pageOf(pageNodeSchema, 'PageChildren')

export const toPageNode = (node: PageNode | PageChild): z.infer<typeof pageNodeSchema> => ({
  id: node.id,
  parentId: node.parentId,
  title: node.title,
  kind: node.kind,
  icon: node.icon,
  iconColor: node.iconColor,
  editRestricted: node.editRestricted,
  ...('hasChildren' in node ? { hasChildren: node.hasChildren } : {}),
})

export const toPageTree = (tree: PageTree): z.infer<typeof pageTreeSchema> => ({
  items: tree.pages.map(toPageNode),
  truncated: tree.truncated,
})

export const pageSchema = z
  .object({
    id: z.uuid(),
    spaceId: z.uuid(),
    spaceKey: z.string(),
    parentId: z.uuid().nullable(),
    title: z.string(),
    kind: z
      .enum(PAGE_KINDS)
      .describe('A folder has an empty document and no versions, comments or attachments.'),
    icon: z.enum(PAGE_ICONS).nullable(),
    iconColor: z.enum(PAGE_ICON_COLORS).nullable(),
    content: documentJson,
    ancestors: z.array(z.object({ id: z.uuid(), title: z.string() })),
    author: actorSchema.nullable(),
    lastEditor: actorSchema.nullable(),
    archivedAt: dateTime.nullable(),
    createdAt: dateTime,
    updatedAt: dateTime.describe(
      'Send it back as `baseUpdatedAt` to refuse overwriting a newer edit.',
    ),
    editRestricted: z.boolean(),
    permissions: z.array(z.string()).describe('Permission keys the token holds on this page.'),
  })
  .meta({ id: 'Page' })

export const toPage = (page: PageView): z.infer<typeof pageSchema> => ({
  id: page.id,
  spaceId: page.spaceId,
  spaceKey: page.spaceKey,
  parentId: page.parentId,
  title: page.title,
  kind: page.kind,
  icon: page.icon,
  iconColor: page.iconColor,
  content: (page.content ?? {}) as Record<string, unknown>,
  ancestors: page.ancestors.map((ancestor) => ({ id: ancestor.id, title: ancestor.title })),
  author: toActor(page.author),
  lastEditor: toActor(page.lastEditor),
  archivedAt: isoOrNull(page.archivedAt),
  createdAt: page.createdAt.toISOString(),
  updatedAt: page.updatedAt.toISOString(),
  editRestricted: page.editRestricted,
  permissions: [...page.permissions].sort(),
})

export const archivedSchema = z
  .object({
    archivedCount: z.number().int().describe('Pages archived, with their children if asked.'),
  })
  .meta({ id: 'ArchiveResult' })

export const pageCommentSchema = z
  .object({
    id: z.uuid(),
    author: actorSchema.nullable(),
    body: documentJson,
    createdAt: dateTime,
    editedAt: dateTime.nullable(),
    resolved: z.boolean(),
    resolvedAt: dateTime.nullable(),
    resolvedBy: actorSchema.nullable(),
  })
  .meta({ id: 'PageComment' })

export const pageCommentPageSchema = pageOf(pageCommentSchema, 'PageCommentPage')

export const toPageComment = (comment: PageCommentView): z.infer<typeof pageCommentSchema> => ({
  id: comment.id,
  author: toActor(comment.author),
  body: comment.body as unknown as Record<string, unknown>,
  createdAt: comment.createdAt.toISOString(),
  editedAt: isoOrNull(comment.editedAt),
  resolved: comment.resolved,
  resolvedAt: isoOrNull(comment.resolvedAt),
  resolvedBy: toActor(comment.resolvedBy),
})
