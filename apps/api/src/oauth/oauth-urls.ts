// -- Imports internes --
import type { Env } from '../config/env.js'
import { MCP_PATH } from '../security/mcp-route.js'
import {
  WELL_KNOWN_AUTHORIZATION_SERVER,
  WELL_KNOWN_PROTECTED_RESOURCE,
} from '../security/oauth-route.js'

type OriginConfig = Pick<Env, 'APP_ORIGIN'>

/*
 * Adresses du serveur d'autorisation, toutes dérivées de l'origine de l'instance à chaque appel. L'émetteur est
 * l'origine sans chemin : ses métadonnées se lisent à la racine (RFC 8414), comme celles de la ressource (RFC 9728).
 */

/** Identifiant de l'émetteur (`issuer`, paramètre `iss` des réponses d'autorisation). */
export const issuerOf = (config: OriginConfig): string => config.APP_ORIGIN

/** Adresse canonique du serveur MCP : la seule ressource pour laquelle un jeton est délivré. */
export const mcpResourceOf = (config: OriginConfig): string => `${config.APP_ORIGIN}${MCP_PATH}`

/** Adresse des métadonnées de la ressource protégée, que le défi du 401 annonce. */
export const resourceMetadataUrlOf = (config: OriginConfig): string =>
  `${config.APP_ORIGIN}${WELL_KNOWN_PROTECTED_RESOURCE}`

/** Adresse des métadonnées du serveur d'autorisation. */
export const authorizationMetadataUrlOf = (config: OriginConfig): string =>
  `${config.APP_ORIGIN}${WELL_KNOWN_AUTHORIZATION_SERVER}`

/** Adresse d'un point d'entrée OAuth (`authorize`, `token`, `register`, `revoke`). */
export const endpointOf = (config: OriginConfig, name: string): string =>
  `${config.APP_ORIGIN}/api/oauth/${name}`

/** Vrai quand les connexions personnelles sont offertes : le serveur MCP et l'interrupteur sont actifs. */
export const personalEnabled = (
  config: Pick<Env, 'MCP_ENABLED' | 'MCP_PERSONAL_ENABLED'>,
): boolean => config.MCP_ENABLED && config.MCP_PERSONAL_ENABLED
