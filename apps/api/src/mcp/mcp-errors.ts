// -- Imports bibliothèques --
import { containsNul } from '@jalon/shared'
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'
import { BadRequestException, HttpException, Logger } from '@nestjs/common'
import type { z } from 'zod'

// -- Imports internes --
import { MCP_TIMEOUT_REASON } from './mcp.constants.js'
import { v1ErrorBody, v1ErrorOf } from '../security/v1-error.js'
import type { V1ErrorBody } from '../security/v1-error.js'

const logger = new Logger('Mcp')

/** Une saisie refusée : `problems` dit quels champs et pourquoi, sans reprendre la valeur reçue. */
export class InputProblem extends BadRequestException {
  constructor(readonly problems: readonly string[]) {
    super({ statusCode: 400, reason: 'invalid_request', message: problems.join('; ') })
  }
}

/** Les problèmes d'une saisie jugée par un schéma : chemin et message, jamais la valeur. */
export const problemsOf = (error: z.ZodError): string[] =>
  error.issues.slice(0, 10).map((issue) => {
    const path = issue.path.join('.')

    return path === '' ? issue.message : `${path}: ${issue.message}`
  })

/** Juge une saisie contre un schéma de l'API publique ; un refus devient une `InputProblem`. */
export const judge = <S extends z.ZodType>(schema: S, value: unknown): z.infer<S> => {
  if (containsNul(value)) {
    throw new InputProblem(['the input contains a null character'])
  }
  const result = schema.safeParse(value)
  if (!result.success) {
    throw new InputProblem(problemsOf(result.error))
  }

  return result.data
}

/** Le délai d'un appel est dépassé. */
export class ToolTimeout extends Error {}

const staleVersionOf = (exception: HttpException): number | undefined => {
  const response = exception.getResponse()
  if (typeof response !== 'object' || !('current' in response)) {
    return undefined
  }
  const current: unknown = response.current
  if (typeof current === 'object' && current !== null && 'version' in current) {
    return typeof current.version === 'number' ? current.version : undefined
  }

  return undefined
}

/** Le corps d'erreur de l'API publique d'une exception, avec les précisions utiles à un agent. */
export const errorBodyOf = (
  exception: unknown,
): V1ErrorBody & { error: { detail?: string; currentVersion?: number } } => {
  if (exception instanceof ToolTimeout) {
    return v1ErrorBody(504, MCP_TIMEOUT_REASON)
  }
  const body = v1ErrorOf(exception)
  if (exception instanceof InputProblem) {
    return { error: { ...body.error, detail: exception.problems.join('; ') } }
  }
  if (!(exception instanceof HttpException)) {
    logger.error(exception)

    return body
  }
  const version = body.error.reason === 'stale' ? staleVersionOf(exception) : undefined

  return version === undefined ? body : { error: { ...body.error, currentVersion: version } }
}

const HINTS: Partial<Record<string, string>> = {
  stale: 'The resource changed since it was read. Read it again, then retry with the new version.',
  page_stale: 'The page changed since it was read. Read it again before overwriting it.',
  not_found: 'It does not exist, or this token cannot see it.',
  forbidden: 'This token can read the resource but does not hold the permission this action needs.',
  rate_limited: 'Too many calls. Wait before calling again.',
  [MCP_TIMEOUT_REASON]:
    'The call took too long. A write may still have been applied: read the resource before retrying.',
}

/** Le résultat d'outil en erreur : le corps de l'API publique, plus une phrase pour un agent. */
export const failure = (exception: unknown): CallToolResult => {
  const body = errorBodyOf(exception)
  const { status, reason, message } = body.error
  const extra = [
    HINTS[reason],
    body.error.detail === undefined ? undefined : `Problems: ${body.error.detail}.`,
    body.error.currentVersion === undefined
      ? undefined
      : `Current version: ${String(body.error.currentVersion)}.`,
  ].filter((part) => part !== undefined)

  return {
    isError: true,
    content: [
      { type: 'text', text: [`Error ${status} ${reason}: ${message}`, ...extra].join(' ') },
    ],
    structuredContent: body,
  }
}
