// -- Imports bibliothèques --
import { Injectable, StreamableFile } from '@nestjs/common'
import type { CallHandler, ExecutionContext, NestInterceptor } from '@nestjs/common'
import { map } from 'rxjs'
import type { Observable } from 'rxjs'

// -- Imports internes --
import { OPERATION_KEY } from './operation.types.js'
import type { OperationSpec } from './operation.types.js'

/**
 * Juge la réponse JSON d'une route de l'API publique contre le schéma de son opération : seuls les champs déclarés
 * sortent (aucun champ interne ne passe), et une forme qui s'écarte du schéma est une erreur du serveur, jamais une
 * réponse approximative.
 */
@Injectable()
export class V1ResponseInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const spec = Reflect.getMetadata(OPERATION_KEY, context.getHandler()) as
      OperationSpec | undefined

    return next
      .handle()
      .pipe(
        map((data: unknown) =>
          spec?.response === undefined ||
          data === undefined ||
          typeof data === 'string' ||
          data instanceof StreamableFile
            ? data
            : spec.response.parse(data),
        ),
      )
  }
}
