// -- Imports internes --
import { describeRoutes } from './openapi.operations.js'
import type { DescribedRoute } from './openapi.operations.js'
import { jsonSchemaOf } from './openapi.schema.js'
import type { Components } from './openapi.schema.js'
import { errorSchema } from '../core/dto.js'

type Json = Record<string, unknown>

export type OpenApiDocument = Json

const STATUS_DESCRIPTIONS: Record<number, string> = {
  400: 'The request is not valid.',
  401: 'The token is missing, malformed, unknown, revoked, expired, or its account is deactivated.',
  403: 'The token does not hold the permission this action needs.',
  404: 'The resource does not exist, or the token cannot read it.',
  409: 'The request conflicts with the current state; `reason` says how.',
  429: 'Too many requests; wait `Retry-After` seconds.',
}

const PATH_PARAMETERS: Record<string, string> = {
  project: 'Project id or key.',
  key: 'Ticket key, for example `PROJ-12`.',
  versionId: 'Version id.',
  sprintId: 'Sprint id.',
  attachmentId: 'Attachment id.',
  spaceId: 'Space id.',
  pageId: 'Page id.',
}

const RATE_LIMIT_HEADERS: Json = {
  'RateLimit-Limit': {
    description: 'Requests allowed in the window.',
    schema: { type: 'integer' },
  },
  'RateLimit-Remaining': {
    description: 'Requests left in the window.',
    schema: { type: 'integer' },
  },
  'RateLimit-Reset': {
    description: 'Seconds until the window resets.',
    schema: { type: 'integer' },
  },
}

const queryParameters = (schema: Json): Json[] => {
  const properties = (schema['properties'] ?? {}) as Record<string, Json>
  const required = (schema['required'] ?? []) as string[]

  return Object.entries(properties).map(([name, property]) => ({
    name,
    in: 'query',
    required: required.includes(name),
    ...(typeof property['description'] === 'string'
      ? { description: property['description'] }
      : {}),
    schema: property,
  }))
}

const operationOf = (route: DescribedRoute, components: Components): Json => {
  const { spec, marker } = route
  const pathNames = [...route.path.matchAll(/\{([^}]+)\}/g)].map((match) => match[1] as string)
  const parameters: Json[] = [
    ...pathNames.map((name) => ({
      name,
      in: 'path',
      required: true,
      description: PATH_PARAMETERS[name] ?? name,
      schema: { type: 'string' },
    })),
    ...(spec.query === undefined
      ? []
      : queryParameters(jsonSchemaOf(spec.query, 'input', components))),
    ...(spec.idempotent === true
      ? [
          {
            name: 'Idempotency-Key',
            in: 'header',
            required: false,
            description:
              'Up to 255 printable characters. The same key and body within 24 hours returns the first result; the same key with another body answers 409.',
            schema: { type: 'string' },
          },
        ]
      : []),
  ]
  const success = spec.status ?? 200
  const content: Json = {
    ...(spec.response === undefined
      ? {}
      : { 'application/json': { schema: jsonSchemaOf(spec.response, 'output', components) } }),
    ...Object.fromEntries(
      (spec.alternates ?? []).map((alternate) => [
        alternate.contentType,
        alternate.schema === undefined
          ? { schema: { type: 'string', format: 'binary' } }
          : { schema: jsonSchemaOf(alternate.schema, 'output', components) },
      ]),
    ),
  }
  const statuses = [
    ...new Set([
      401,
      429,
      ...(spec.query === undefined && spec.body === undefined ? [] : [400]),
      ...(spec.errors ?? []),
    ]),
  ].sort((a, b) => a - b)
  const responses: Json = {
    [String(success)]: {
      description: 'Success.',
      headers: RATE_LIMIT_HEADERS,
      ...(Object.keys(content).length === 0 ? {} : { content }),
    },
    ...Object.fromEntries(
      statuses.map((status) => [
        String(status),
        {
          description: STATUS_DESCRIPTIONS[status] ?? 'Error.',
          ...(status === 429
            ? {
                headers: {
                  'Retry-After': { description: 'Seconds to wait.', schema: { type: 'integer' } },
                },
              }
            : {}),
          content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
        },
      ]),
    ),
  }

  return {
    operationId: spec.id,
    tags: [spec.tag],
    summary: spec.summary,
    ...(spec.description === undefined ? {} : { description: spec.description }),
    ...(marker.kind === 'permission' ? { 'x-required-permission': marker.key } : {}),
    ...(parameters.length === 0 ? {} : { parameters }),
    ...(spec.body === undefined
      ? {}
      : {
          requestBody: {
            required: true,
            content: {
              'application/json': { schema: jsonSchemaOf(spec.body, 'input', components) },
            },
          },
        }),
    responses,
  }
}

const METHOD_ORDER = ['get', 'post', 'put', 'patch', 'delete']

/**
 * La description OpenAPI 3.1 de l'API publique, écrite depuis les opérations déclarées sur les contrôleurs : les
 * schémas qui valident les requêtes et les réponses sont ceux qu'on décrit, il n'y a pas de seconde copie des formes.
 */
export const buildOpenApi = (
  controllers: readonly (new (...args: never[]) => object)[],
  version: string,
): OpenApiDocument => {
  const components: Components = {}
  jsonSchemaOf(errorSchema, 'output', components)
  const routes = describeRoutes(controllers).sort(
    (a, b) =>
      (a.path < b.path ? -1 : a.path > b.path ? 1 : 0) ||
      METHOD_ORDER.indexOf(a.method) - METHOD_ORDER.indexOf(b.method),
  )
  const paths: Record<string, Json> = {}
  for (const route of routes) {
    paths[route.path] = { ...paths[route.path], [route.method]: operationOf(route, components) }
  }
  const tags = [...new Set(routes.map((route) => route.spec.tag))].sort()

  return {
    openapi: '3.1.0',
    info: {
      title: 'Jalon API',
      version,
      description:
        'The public API of a Jalon instance, for service accounts. Authenticate with `Authorization: Bearer <token>`. See docs/api.md.',
    },
    servers: [{ url: '/api/v1', description: 'This instance.' }],
    security: [{ bearerAuth: [] }],
    tags: tags.map((name) => ({ name })),
    paths,
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          description: 'An API token (`jln_...`) of a service account.',
        },
      },
      schemas: Object.fromEntries(Object.entries(components).sort(([a], [b]) => (a < b ? -1 : 1))),
    },
  }
}
