// -- Imports bibliothèques --
import { Get } from '@nestjs/common'
import { DiscoveryService } from '@nestjs/core'
import { z } from 'zod'

// -- Imports internes --
import { buildOpenApi } from './openapi.builder.js'
import { API_VERSION } from './openapi.version.js'
import { Authenticated } from '../../security/route-markers.js'
import { isV1Class } from '../../security/v1-route.js'
import { ApiV1, Operation } from '../core/operation.js'

const openApiDocument = z
  .record(z.string(), z.unknown())
  .meta({ id: 'OpenApiDocument', type: 'object', description: 'An OpenAPI 3.1 document.' })

const read = {
  id: 'getOpenApiDocument',
  summary: 'Read the OpenAPI description',
  description:
    'The OpenAPI 3.1 description of this API, built from the schemas that validate requests and responses.',
  tag: 'Meta',
  response: openApiDocument,
} as const

/** La description OpenAPI de l'API publique, servie à tout appelant authentifié par jeton. */
@ApiV1('openapi.json')
export class OpenApiController {
  constructor(private readonly discovery: DiscoveryService) {}

  @Authenticated()
  @Operation(read)
  @Get()
  document(): Record<string, unknown> {
    const controllers = this.discovery
      .getControllers()
      .flatMap((wrapper) =>
        wrapper.metatype !== null && isV1Class(wrapper.metatype) ? [wrapper.metatype] : [],
      )

    return buildOpenApi(controllers as (new (...args: never[]) => object)[], API_VERSION)
  }
}
