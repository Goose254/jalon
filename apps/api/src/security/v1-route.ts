// -- Imports bibliothèques --
import { Controller } from '@nestjs/common'
import type { ExecutionContext } from '@nestjs/common'

/** Clé de métadonnée posée sur les contrôleurs de l'API publique. */
export const V1_ROUTE_KEY = 'jalon:v1-route'

/** Préfixe de chemin de l'API publique, préfixe global compris. */
export const V1_PATH_PREFIX = '/api/v1/'

/**
 * Contrôleur de l'API publique, sous `/api/v1`. C'est cette marque, et non le chemin de la requête, qui décide du
 * mode d'authentification : une route de l'API publique n'accepte qu'un jeton, aucune autre n'en accepte un. Le
 * démarrage refuse un contrôleur dont le chemin et la marque divergent.
 */
export const V1Controller =
  (path: string): ClassDecorator =>
  (target) => {
    Reflect.defineMetadata(V1_ROUTE_KEY, true, target)
    Controller(`v1/${path}`)(target)
  }

/** Vrai quand la classe est un contrôleur de l'API publique. */
export const isV1Class = (target: object | undefined): boolean =>
  target !== undefined && Reflect.getMetadata(V1_ROUTE_KEY, target) === true

/** Vrai quand la route traitée appartient à l'API publique. */
export const isV1Route = (context: ExecutionContext): boolean => isV1Class(context.getClass())

/** Vrai quand le chemin est celui de l'API publique (la casse ne compte pas, le routeur l'ignore aussi). */
export const isV1Path = (path: string): boolean =>
  `${path.toLowerCase().replace(/\/+$/, '')}/`.startsWith(V1_PATH_PREFIX)

/** Chemin complet de la requête, sans chaîne de requête : `request.path` est relatif au point de montage du routeur qui la traite. */
export const fullPathOf = (request: { originalUrl?: string; url: string }): string =>
  (request.originalUrl ?? request.url).split('?')[0] ?? ''
