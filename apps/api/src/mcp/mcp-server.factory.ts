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
import { ForbiddenException, HttpException, Injectable } from '@nestjs/common'
import { z } from 'zod'

// -- Imports internes --
import { errorBodyOf, failure, ToolTimeout } from './mcp-errors.js'
import { MCP_INSTRUCTIONS, recordFeaturePrompt } from './mcp-instructions.js'
import { McpKit } from './mcp-kit.js'
import { withTimeout } from './mcp-timeout.js'
import { MCP_MAX_ARGUMENT_ELEMENTS, MCP_RESPONSE_MAX_CHARS } from './mcp.constants.js'
import type { McpTool, ToolContext } from './tool.types.js'
import { MCP_TOOLS } from './tools/index.js'
import { AuditService } from '../audit/audit.service.js'
import { connectionNarrowed } from '../authz/narrowing.js'
import type { Principal } from '../security/principal.js'
import { JALON_VERSION } from '../webhooks/jalon-version.js'

const tooLarge = (): HttpException =>
  new HttpException({ statusCode: 413, reason: 'response_too_large' }, 413)

/** Ce qu'est devenu un appel d'outil d'écriture, tel que le journal d'audit le retient. */
type WriteOutcome = 'ok' | 'error' | 'timeout' | 'response_too_large'

const outcomeOf = (error: unknown): WriteOutcome =>
  error instanceof ToolTimeout
    ? 'timeout'
    : error instanceof HttpException && error.getStatus() === 413
      ? 'response_too_large'
      : 'error'

/**
 * Une connexion d'assistant ne sert que sous sa restriction, posée sur la requête par l'authentification : si elle
 * manque, l'appel est refusé avant d'atteindre un service, plutôt qu'évalué avec tous les droits de la personne.
 */
const requireNarrowing = (principal: Principal): void => {
  const connection = principal.connection
  if (connection !== undefined && !connectionNarrowed(principal.userId, connection.id)) {
    throw new ForbiddenException()
  }
}

const toolByName = (name: string): McpTool => {
  const found = MCP_TOOLS.find((tool) => tool.name === name)
  if (found === undefined) {
    throw new Error(`Outil inconnu : ${name}`)
  }

  return found
}

@Injectable()
export class McpServerFactory {
  constructor(
    private readonly kit: McpKit,
    private readonly audit: AuditService,
  ) {}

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

  /**
   * Un appel d'outil : borné en durée et en taille, toute erreur rendue dans la forme de l'API publique. Un outil
   * d'écriture appelé par une connexion d'assistant laisse une trace quelle qu'en soit l'issue, puisqu'une écriture peut
   * aboutir, en tout ou en partie, malgré une erreur, un délai dépassé ou une réponse trop grande.
   */
  private async call(tool: McpTool, context: ToolContext, args: unknown): Promise<CallToolResult> {
    try {
      requireNarrowing(context.principal)
    } catch (error) {
      return failure(error)
    }
    let outcome: WriteOutcome = 'ok'
    let result: CallToolResult
    try {
      const output = await withTimeout(tool.run(context, args as z.infer<typeof tool.input>))
      if (JSON.stringify(output.data).length > MCP_RESPONSE_MAX_CHARS) {
        throw tooLarge()
      }
      result = { content: [{ type: 'text', text: output.text }], structuredContent: output.data }
    } catch (error) {
      outcome = outcomeOf(error)
      result = failure(error)
    }
    try {
      await this.recordWrite(tool, context.principal, outcome)
    } catch (error) {
      return failure(error)
    }

    return result
  }

  /**
   * Une écriture tentée par une connexion d'assistant laisse une trace qui nomme le client et dit l'issue de l'appel :
   * l'historique, lui, nomme la personne, comme pour une action de son navigateur.
   */
  private async recordWrite(
    tool: McpTool,
    principal: Principal,
    outcome: WriteOutcome,
  ): Promise<void> {
    const connection = principal.connection
    if (connection === undefined || tool.annotations.readOnlyHint === true) {
      return
    }
    await this.audit.record({
      actorId: principal.userId,
      action: 'mcp.write',
      targetType: 'user',
      targetId: principal.userId,
      data: {
        tool: tool.name,
        outcome,
        connectionId: connection.id,
        client: connection.clientName,
        clientId: connection.clientId,
      },
    })
  }

  /** Un ticket et une page se lisent aussi comme ressources, par le code des outils de lecture ; rien n'est listé. */
  private registerResources(server: McpServer, context: () => ToolContext): void {
    const read = async (uri: URL, tool: string, args: Record<string, string>) => {
      try {
        const current = context()
        requireNarrowing(current.principal)
        const output = await withTimeout(toolByName(tool).run(current, args as never))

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
