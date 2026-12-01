/*
 * Le serveur MCP d'une requête : sans état, il naît et meurt avec elle. Les outils sont les mêmes, dans le même ordre,
 * pour tous les appelants (la liste ne dépend pas du jeton) ; un jeton qui n'a pas le droit reçoit l'erreur de l'API
 * à l'appel, avec le même motif que sur `/api/v1`.
 */

// -- Imports bibliothèques --
import { randomBytes } from 'node:crypto'

import { McpServer, ResourceTemplate } from '@modelcontextprotocol/sdk/server/mcp.js'
import { ErrorCode, McpError } from '@modelcontextprotocol/sdk/types.js'
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'
import { HttpException, Injectable } from '@nestjs/common'
import { z } from 'zod'

// -- Imports internes --
import { errorBodyOf, failure } from './mcp-errors.js'
import { MCP_INSTRUCTIONS, recordFeaturePrompt } from './mcp-instructions.js'
import { McpKit } from './mcp-kit.js'
import { withTimeout } from './mcp-timeout.js'
import { MCP_MAX_ARGUMENT_ELEMENTS, MCP_RESPONSE_MAX_CHARS } from './mcp.constants.js'
import type { McpTool, ToolContext } from './tool.types.js'
import { MCP_TOOLS } from './tools/index.js'
import type { Principal } from '../security/principal.js'
import { JALON_VERSION } from '../webhooks/jalon-version.js'

const tooLarge = (): HttpException =>
  new HttpException({ statusCode: 413, reason: 'response_too_large' }, 413)

const toolByName = (name: string): McpTool => {
  const found = MCP_TOOLS.find((tool) => tool.name === name)
  if (found === undefined) {
    throw new Error(`Outil inconnu : ${name}`)
  }

  return found
}

@Injectable()
export class McpServerFactory {
  constructor(private readonly kit: McpKit) {}

  create(principal: Principal): McpServer {
    const server = new McpServer(
      { name: 'jalon', title: 'Jalon', version: JALON_VERSION },
      { instructions: MCP_INSTRUCTIONS, maxToolInputElements: MCP_MAX_ARGUMENT_ELEMENTS },
    )
    const context = (): ToolContext => ({
      principal,
      kit: this.kit,
      nonce: randomBytes(6).toString('hex'),
    })
    for (const tool of MCP_TOOLS) {
      server.registerTool(
        tool.name,
        {
          title: tool.title,
          description: tool.description,
          inputSchema: tool.input,
          annotations: tool.annotations,
        },
        (args: unknown) => this.call(tool, context(), args),
      )
    }
    this.registerResources(server, context)
    this.registerPrompts(server)
    // Sans état : la liste ne change jamais pendant une requête et aucune notification n'est jamais envoyée.
    server.server.registerCapabilities({
      tools: { listChanged: false },
      resources: { listChanged: false },
      prompts: { listChanged: false },
    })

    return server
  }

  /** Un appel d'outil : borné en durée et en taille, toute erreur rendue dans la forme de l'API publique. */
  private async call(tool: McpTool, context: ToolContext, args: unknown): Promise<CallToolResult> {
    try {
      const output = await withTimeout(tool.run(context, args as z.infer<typeof tool.input>))
      if (JSON.stringify(output.data).length > MCP_RESPONSE_MAX_CHARS) {
        throw tooLarge()
      }

      return {
        content: [{ type: 'text', text: output.text }],
        structuredContent: output.data,
      }
    } catch (error) {
      return failure(error)
    }
  }

  /** Un ticket et une page se lisent aussi comme ressources, par le code des outils de lecture ; rien n'est listé. */
  private registerResources(server: McpServer, context: () => ToolContext): void {
    const read = async (uri: URL, tool: string, args: Record<string, string>) => {
      try {
        const output = await withTimeout(toolByName(tool).run(context(), args as never))

        return { contents: [{ uri: uri.href, mimeType: 'text/plain', text: output.text }] }
      } catch (error) {
        const { status, reason } = errorBodyOf(error).error
        throw new McpError(
          status === 404 ? ErrorCode.InvalidParams : ErrorCode.InternalError,
          `Resource not readable: ${String(status)} ${reason}`,
        )
      }
    }
    server.registerResource(
      'ticket',
      new ResourceTemplate('jalon://ticket/{key}', { list: undefined }),
      {
        title: 'Jalon ticket',
        description: 'A ticket by key, for example jalon://ticket/PROJ-12.',
      },
      (uri, variables) => read(uri, 'jalon_get_ticket', { ticket: String(variables['key']) }),
    )
    server.registerResource(
      'page',
      new ResourceTemplate('jalon://page/{id}', { list: undefined }),
      { title: 'Jalon page', description: 'A page by id, for example jalon://page/<uuid>.' },
      (uri, variables) => read(uri, 'jalon_get_page', { pageId: String(variables['id']) }),
    )
  }

  private registerPrompts(server: McpServer): void {
    server.registerPrompt(
      'jalon_record_feature',
      {
        title: 'Record a feature as tickets and documentation',
        description:
          'Guides an agent to record a feature in Jalon: search, tickets, status, comments, page.',
        argsSchema: {
          project: z.string().min(1).max(60).describe('Project key.'),
          feature: z.string().min(1).max(2000).describe('What the feature is.'),
        },
      },
      (args: { project: string; feature: string }) => ({
        messages: [
          {
            role: 'user' as const,
            content: {
              type: 'text' as const,
              text: recordFeaturePrompt(args.feature, args.project),
            },
          },
        ],
      }),
    )
  }
}
