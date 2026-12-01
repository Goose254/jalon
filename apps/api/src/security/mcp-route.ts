// -- Imports bibliothèques --
import { Controller } from '@nestjs/common'
import type { ExecutionContext } from '@nestjs/common'

/** Clé de métadonnée posée sur le contrôleur du serveur MCP. */
export const MCP_ROUTE_KEY = 'jalon:mcp-route'

/** Chemin complet du serveur MCP, préfixe global compris. */
export const MCP_PATH = '/api/mcp'

/**
 * Contrôleur du serveur MCP, sous `/api/mcp`. Comme l'API publique, il n'accepte qu'un jeton en en-tête `Authorization`
 * (jamais le cookie de session) et n'exige pas l'en-tête CSRF ; le démarrage refuse un contrôleur dont le chemin et la
 * marque divergent.
 */
export const McpController = (): ClassDecorator => (target) => {
  Reflect.defineMetadata(MCP_ROUTE_KEY, true, target)
  Controller('mcp')(target)
}

/** Vrai quand la classe est le contrôleur du serveur MCP. */
export const isMcpClass = (target: object | undefined): boolean =>
  target !== undefined && Reflect.getMetadata(MCP_ROUTE_KEY, target) === true

/** Vrai quand la route traitée est celle du serveur MCP. */
export const isMcpRoute = (context: ExecutionContext): boolean => isMcpClass(context.getClass())

/** Vrai quand le chemin est celui du serveur MCP (la casse et la barre finale ne comptent pas). */
export const isMcpPath = (path: string): boolean =>
  path.toLowerCase().replace(/\/+$/, '') === MCP_PATH
