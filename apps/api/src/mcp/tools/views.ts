/*
 * Les formes que les outils rendent : celles de l'API publique, avec le texte riche en Markdown marqué comme contenu
 * d'un tiers, et l'adresse de la ressource sur l'instance.
 */

// -- Imports internes --
import type { z } from 'zod'

import type { pageCommentSchema, pageSchema } from '../../api-v1/documents/document.dto.js'
import type { commentSchema } from '../../api-v1/tickets/comment.dto.js'
import type { TicketDto } from '../../api-v1/tickets/ticket.dto.js'
import { delimited, pageUrl, sliceMarkdown, ticketUrl, userContent } from '../mcp-result.js'
import type { UserContent } from '../mcp-result.js'
import type { ToolContext } from '../tool.types.js'

type Body = UserContent & { truncated: boolean; nextOffset: number | null; totalChars: number }

/** Un texte en Markdown, borné et marqué comme contenu d'un tiers ; `offset` reprend là où une lecture précédente s'est arrêtée. */
export const bodyOf = (source: string, markdown: string, offset = 0): Body => {
  const slice = sliceMarkdown(markdown, offset)

  return {
    ...userContent(source, slice.markdown),
    truncated: slice.truncated,
    nextOffset: slice.nextOffset,
    totalChars: slice.totalChars,
  }
}

/** Un ticket : tous les champs de l'API, la description en Markdown seulement quand `description` est vrai. */
export const ticketView = (
  context: ToolContext,
  ticket: TicketDto,
  options: { description?: boolean; offset?: number } = {},
): Record<string, unknown> => {
  const { description, ...rest } = ticket

  return {
    ...rest,
    url: ticketUrl(context.kit.origin, ticket.key),
    ...(options.description === true
      ? {
          description:
            description === null
              ? null
              : bodyOf(
                  `ticket ${ticket.key} description`,
                  context.kit.markdown.markdownOf(description),
                  options.offset,
                ),
        }
      : {}),
  }
}

/**
 * Un ticket réduit à ce qu'une liste montre : clé, titre, noms plutôt qu'objets, échéance et dernière mise à jour.
 * Chaque champ de `fields` s'y superpose avec sa valeur complète de la forme de l'API (`url` : l'adresse du ticket).
 */
export const compactTicketView = (
  context: ToolContext,
  ticket: TicketDto,
  fields: readonly string[] = [],
): Record<string, unknown> => {
  const full: Record<string, unknown> = {
    ...ticket,
    url: ticketUrl(context.kit.origin, ticket.key),
  }

  return {
    key: ticket.key,
    title: ticket.title,
    type: ticket.type.name,
    status: ticket.status.name,
    category: ticket.status.category,
    priority: ticket.priority,
    assignee: ticket.assignee?.displayName ?? null,
    parent: ticket.parent?.key ?? null,
    dueDate: ticket.dueDate,
    updatedAt: ticket.updatedAt,
    ...(ticket.archivedAt === null ? {} : { archived: true }),
    ...Object.fromEntries(fields.map((field) => [field, full[field]])),
  }
}

/** Le texte lisible d'un corps : le Markdown entre repères, et la mention de la coupe quand il y en a une. */
export const bodyText = (context: ToolContext, body: Body | null): string =>
  body === null
    ? '(empty)'
    : [
        delimited(context, body),
        body.truncated
          ? `Truncated: ${String(body.totalChars)} characters in all. Call again with offset ${String(body.nextOffset)} to read the rest.`
          : '',
      ]
        .filter((part) => part !== '')
        .join('\n')

export const commentView = (
  context: ToolContext,
  comment: z.infer<typeof commentSchema> | z.infer<typeof pageCommentSchema>,
  source: string,
): Record<string, unknown> => {
  const { body, ...rest } = comment

  return { ...rest, body: bodyOf(source, context.kit.markdown.markdownOf(body)) }
}

export const pageView = (
  context: ToolContext,
  page: z.infer<typeof pageSchema>,
  options: { content?: Body | null } = {},
): Record<string, unknown> => {
  const { content: _document, ...rest } = page

  return {
    ...rest,
    url: pageUrl(context.kit.origin, page.spaceKey, page.id),
    ...(options.content === undefined ? {} : { content: options.content }),
  }
}
