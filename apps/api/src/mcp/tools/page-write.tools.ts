// -- Imports bibliothèques --
import { z } from 'zod'

// -- Imports internes --
import { defineTool } from '../tool.types.js'
import {
  CREATES,
  MOVES,
  UPDATES,
  defined,
  idempotencyKey,
  markdownText,
  without,
} from './shared.js'
import { commentView, pageView } from './views.js'
import { toPage, toPageComment } from '../../api-v1/documents/document.dto.js'
import { conflict } from '../../authz/conflict.js'
import { commentBody } from '../../comments/comment.schemas.js'
import {
  createPageBody,
  movePageBody,
  placementOfBody,
  updatePageBody,
  writeContentBody,
} from '../../pages/page.schemas.js'
import { InputProblem, judge } from '../mcp-errors.js'
import { pageUrl } from '../mcp-result.js'

const create = createPageBody.shape
const update = updatePageBody.shape
const move = movePageBody.shape
const pageId = z.uuid().describe('Page id.')

const createPage = defineTool({
  name: 'jalon_create_page',
  title: 'Create a page',
  description:
    'Creates a page (or a folder) in a space, at the root or under `parentId`, last among its siblings. The content is Markdown (headings, lists, task lists, tables, code, quotes, links, callouts as `> [!NOTE]`; ticket keys such as `PROJ-12` become ticket references when the token can read them). Search first so as not to duplicate a page.',
  input: z.strictObject({
    spaceId: z.uuid().describe('Space id: see jalon_list_spaces.'),
    title: create.title,
    kind: create.kind,
    parentId: create.parentId,
    content: markdownText('Page content').optional(),
    idempotencyKey,
  }),
  annotations: CREATES,
  run: async (context, args) => {
    const { principal, kit } = context
    await kit.space(principal, args.spaceId, 'page.create')
    const content =
      args.content === undefined
        ? undefined
        : await kit.markdown.pageDocument(principal, 'content', args.content)
    const input = judge(
      createPageBody,
      defined({ title: args.title, kind: args.kind, parentId: args.parentId, content }),
    )
    const page = await kit.idempotency.runKeyed(
      args.idempotencyKey,
      'POST mcp/jalon_create_page',
      args,
      principal,
      async () =>
        toPage(
          await kit.pages.create(
            principal,
            args.spaceId,
            {
              title: input.title,
              parentId: input.parentId ?? null,
              ...(input.kind === undefined ? {} : { kind: input.kind }),
              ...(input.content === undefined ? {} : { content: input.content }),
            },
            placementOfBody(input),
          ),
        ),
    )

    return {
      text: `Created ${page.kind} ${page.id} "${page.title}". ${pageUrl(kit.origin, page.spaceKey, page.id)}`,
      data: pageView(context, page),
    }
  },
})

const updatePage = defineTool({
  name: 'jalon_update_page',
  title: 'Update a page',
  description:
    'Changes the title and/or replaces the whole content (Markdown) of a page. Read the page first (jalon_get_page) and pass its `updatedAt` as `baseUpdatedAt`: a page edited since then is refused with `page_stale` instead of being overwritten.',
  input: z.strictObject({
    pageId,
    title: update.title,
    content: markdownText('New content, replacing the whole content').optional(),
    baseUpdatedAt: writeContentBody.shape.baseUpdatedAt.describe(
      'The `updatedAt` read with the page. A newer page is refused.',
    ),
  }),
  annotations: UPDATES,
  run: async (context, args) => {
    const { principal, kit } = context
    await kit.page(principal, args.pageId, 'page.edit')
    if (args.title === undefined && args.content === undefined) {
      throw new InputProblem(['give a title, a content, or both'])
    }
    const document =
      args.content === undefined
        ? undefined
        : await kit.markdown.pageDocument(principal, 'content', args.content)
    const patch =
      args.title === undefined ? undefined : judge(updatePageBody, { title: args.title })
    if (
      args.baseUpdatedAt !== undefined &&
      new Date(args.baseUpdatedAt).getTime() !==
        (await kit.pages.get(principal, args.pageId)).updatedAt.getTime()
    ) {
      throw conflict('page_stale')
    }
    let page =
      document === undefined
        ? await kit.pages.get(principal, args.pageId)
        : await kit.contents.write(
            principal,
            args.pageId,
            judge(
              writeContentBody,
              defined({ content: document, baseUpdatedAt: args.baseUpdatedAt }),
            ).content,
            args.baseUpdatedAt,
          )
    if (patch !== undefined) {
      page = await kit.pages.update(principal, args.pageId, patch)
    }
    const view = toPage(page)

    return {
      text: `Updated page ${view.id} "${view.title}", now at ${view.updatedAt}. ${pageUrl(kit.origin, view.spaceKey, view.id)}`,
      data: pageView(context, view),
    }
  },
})

const movePage = defineTool({
  name: 'jalon_move_page',
  title: 'Move a page',
  description:
    'Moves a page under another parent (`parentId`, null for the space root), optionally to another space and next to a sibling (`before`, `after`) or to the top or bottom. Restrictions are never lifted by this tool.',
  input: z.strictObject({
    pageId,
    parentId: move.parentId,
    spaceId: move.spaceId,
    before: move.before,
    after: move.after,
    at: move.at,
  }),
  annotations: MOVES,
  run: async (context, args) => {
    const { principal, kit } = context
    await kit.page(principal, args.pageId, 'page.edit')
    const input = judge(movePageBody, defined(without(args, 'pageId')))
    const page = toPage(
      await kit.pageMoves.move(principal, args.pageId, {
        parentId: input.parentId,
        ...(input.spaceId === undefined ? {} : { spaceId: input.spaceId }),
        placement: placementOfBody(input),
        releaseInherited: false,
      }),
    )

    return {
      text: `Moved page ${page.id} "${page.title}". ${pageUrl(kit.origin, page.spaceKey, page.id)}`,
      data: pageView(context, page),
    }
  },
})

const addPageComment = defineTool({
  name: 'jalon_add_page_comment',
  title: 'Comment on a page',
  description: 'Adds a Markdown comment to a page as the service account.',
  input: z.strictObject({ pageId, body: markdownText('Comment'), idempotencyKey }),
  annotations: CREATES,
  run: async (context, args) => {
    const { principal, kit } = context
    await kit.page(principal, args.pageId, 'page.comment')
    const body = judge(commentBody, {
      body: await kit.markdown.ticketDocument(principal, 'body', args.body),
    })
    const comment = await kit.idempotency.runKeyed(
      args.idempotencyKey,
      'POST mcp/jalon_add_page_comment',
      args,
      principal,
      async () => toPageComment(await kit.pageComments.create(principal, args.pageId, body.body)),
    )

    return {
      text: `Commented on page ${args.pageId}.`,
      data: {
        ...commentView(context, comment, `comment ${comment.id} on page ${args.pageId}`),
        pageId: args.pageId,
      },
    }
  },
})

export const pageWriteTools = [createPage, updatePage, movePage, addPageComment]
