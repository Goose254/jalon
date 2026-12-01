// -- Imports bibliothèques --
import { z } from 'zod'

// -- Imports internes --
import { defineTool } from '../tool.types.js'
import { READ_ONLY, UNTRUSTED_NOTE, line } from './shared.js'
import { bodyOf, bodyText, pageView } from './views.js'
import { toPage, toPageNode } from '../../api-v1/documents/document.dto.js'
import { pageUrl } from '../mcp-result.js'
import { MCP_TREE_MAX_DEPTH, MCP_TREE_MAX_ENTRIES } from '../mcp.constants.js'

const spaceId = z.uuid().describe('Space id: see jalon_list_spaces.')
const pageId = z.uuid().describe('Page id.')

const getPageTree = defineTool({
  name: 'jalon_get_page_tree',
  title: 'Get the page tree of a space',
  description:
    'Titles, kinds and ids of the pages of a space the token can read, parents before children, without content. Bounded in depth and in count.',
  input: z.strictObject({
    spaceId,
    depth: z
      .number()
      .int()
      .min(1)
      .max(MCP_TREE_MAX_DEPTH)
      .default(MCP_TREE_MAX_DEPTH)
      .describe('Levels below the root to include.'),
    maxEntries: z.number().int().min(1).max(MCP_TREE_MAX_ENTRIES).default(MCP_TREE_MAX_ENTRIES),
  }),
  annotations: READ_ONLY,
  run: async ({ principal, kit }, args) => {
    await kit.space(principal, args.spaceId, 'page.read')
    const tree = await kit.pages.tree(principal, args.spaceId)
    const depthOf = new Map<string, number>()
    const items: (ReturnType<typeof toPageNode> & { depth: number })[] = []
    let cut = tree.truncated
    for (const node of tree.pages) {
      const depth = node.parentId === null ? 1 : (depthOf.get(node.parentId) ?? 0) + 1
      depthOf.set(node.id, depth)
      if (depth > args.depth || (node.parentId !== null && !depthOf.has(node.parentId))) {
        cut = true
      } else if (items.length >= args.maxEntries) {
        cut = true
      } else {
        items.push({ ...toPageNode(node), depth })
      }
    }

    return {
      text: [
        `${String(items.length)} page(s)${cut ? ' (the tree is cut: raise depth or maxEntries, or read a folder)' : ''}:`,
        ...items.map(
          (node) => `${'  '.repeat(node.depth - 1)}- ${node.kind} ${node.id} ${node.title}`,
        ),
        UNTRUSTED_NOTE,
      ].join('\n'),
      data: { items, truncated: cut },
    }
  },
})

const getPage = defineTool({
  name: 'jalon_get_page',
  title: 'Get a page',
  description:
    'One page with its content as Markdown. `updatedAt` is what jalon_update_page takes back as `baseUpdatedAt` to refuse overwriting a newer edit. Long pages are cut: call again with `offset` to read the rest.',
  input: z.strictObject({
    pageId,
    offset: z
      .number()
      .int()
      .min(0)
      .optional()
      .describe('Characters to skip when the content was cut.'),
  }),
  annotations: READ_ONLY,
  run: async (context, args) => {
    const { principal, kit } = context
    await kit.page(principal, args.pageId, 'page.read')
    const page = await kit.pages.get(principal, args.pageId)
    const content =
      page.kind === 'folder'
        ? null
        : bodyOf(
            `page ${page.id} content`,
            (await kit.exports.body(principal, args.pageId)).markdown.trimEnd(),
            args.offset,
          )
    const view = pageView(context, toPage(page), { content })

    return {
      text: [
        line(
          `${page.kind} ${page.id} (space ${page.spaceKey})`,
          `updatedAt ${page.updatedAt.toISOString()}`,
        ),
        `Title: ${page.title}`,
        `URL: ${pageUrl(kit.origin, page.spaceKey, page.id)}`,
        'Content:',
        bodyText(context, content),
        UNTRUSTED_NOTE,
      ].join('\n'),
      data: view,
    }
  },
})

export const pageReadTools = [getPageTree, getPage]
