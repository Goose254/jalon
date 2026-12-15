// -- Imports bibliothèques --
import { containsNul } from '@jalon/shared'
import {
  applyDecorators,
  BadRequestException,
  createParamDecorator,
  HttpCode,
  SetMetadata,
  UseInterceptors,
} from '@nestjs/common'
import type { ExecutionContext } from '@nestjs/common'
import type { Request } from 'express'
import type { ZodType } from 'zod'

// -- Imports internes --
import { OPERATION_KEY } from './operation.types.js'
import type { OperationSpec } from './operation.types.js'
import { V1ResponseInterceptor } from './response.interceptor.js'
import { V1Controller } from '../../security/v1-route.js'

/** Déclare l'opération d'un gestionnaire et son statut de réussite. */
export const Operation = (spec: OperationSpec): MethodDecorator =>
  applyDecorators(SetMetadata(OPERATION_KEY, spec), HttpCode(spec.status ?? 200))

export const operationOf = (handler: object): OperationSpec | undefined =>
  Reflect.getMetadata(OPERATION_KEY, handler) as OperationSpec | undefined

/** Contrôleur de l'API publique : le chemin sous `/api/v1`, et la réponse jugée contre son schéma. */
export const ApiV1 = (path: string): ClassDecorator =>
  applyDecorators(V1Controller(path), UseInterceptors(V1ResponseInterceptor))

const parse = (schema: ZodType | undefined, value: unknown): unknown => {
  if (schema === undefined) {
    throw new BadRequestException()
  }
  const result = containsNul(value) ? null : schema.safeParse(value)
  if (result === null || !result.success) {
    throw new BadRequestException()
  }

  return result.data
}

/** La chaîne de requête, jugée par le schéma `query` de l'opération. */
export const V1Query = createParamDecorator((_data: unknown, context: ExecutionContext): unknown =>
  parse(
    operationOf(context.getHandler())?.query,
    context.switchToHttp().getRequest<Request>().query,
  ),
)

/** Le corps de la requête, jugé par le schéma `body` de l'opération. */
export const V1Body = createParamDecorator((_data: unknown, context: ExecutionContext): unknown =>
  parse(operationOf(context.getHandler())?.body, context.switchToHttp().getRequest<Request>().body),
)
