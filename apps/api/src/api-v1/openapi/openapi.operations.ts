// -- Imports bibliothèques --
import { RequestMethod } from '@nestjs/common'
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants.js'

// -- Imports internes --
import { resolveMarker } from '../../security/route-markers.js'
import type { RouteMarker } from '../../security/route-markers.js'
import { isV1Class } from '../../security/v1-route.js'
import { operationOf } from '../core/operation.js'
import type { OperationSpec } from '../core/operation.types.js'

/** Préfixe de l'API publique, sans le préfixe global : les chemins du document sont relatifs à `servers`. */
const V1_BASE = 'v1'

export type DescribedRoute = {
  method: string
  /** Chemin sous `/api/v1`, au format OpenAPI (`/tickets/{key}`). */
  path: string
  /** Chemin complet tel que le routeur le connaît (`/api/v1/tickets/:key`). */
  routerPath: string
  spec: OperationSpec
  marker: RouteMarker
}

const segments = (value: unknown): string[] =>
  (Array.isArray(value) ? value : [value])
    .filter((part): part is string => typeof part === 'string')
    .flatMap((part) => part.split('/'))
    .filter((part) => part !== '')

/** Les routes décrites des contrôleurs donnés : une entrée par gestionnaire qui porte une opération. */
export const describeRoutes = (
  controllers: readonly (new (...args: never[]) => object)[],
): DescribedRoute[] => {
  const routes: DescribedRoute[] = []
  for (const controller of controllers) {
    if (!isV1Class(controller)) {
      continue
    }
    const base = segments(Reflect.getMetadata(PATH_METADATA, controller)).slice(1)
    for (const name of Object.getOwnPropertyNames(controller.prototype)) {
      const handler: unknown = (controller.prototype as Record<string, unknown>)[name]
      if (typeof handler !== 'function') {
        continue
      }
      const method: unknown = Reflect.getMetadata(METHOD_METADATA, handler)
      const spec = operationOf(handler)
      const marker = resolveMarker(handler)
      if (typeof method !== 'number' || spec === undefined || marker === null) {
        continue
      }
      const rest = segments(Reflect.getMetadata(PATH_METADATA, handler))
      const parts = [...base, ...rest]
      routes.push({
        method: (RequestMethod[method] ?? '').toLowerCase(),
        path: `/${parts.map((part) => part.replace(/^:(.+)$/, '{$1}')).join('/')}`,
        routerPath: `/api/${V1_BASE}/${parts.join('/')}`,
        spec,
        marker,
      })
    }
  }

  return routes
}
