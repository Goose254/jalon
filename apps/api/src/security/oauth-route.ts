// -- Imports bibliothèques --
import { Controller } from '@nestjs/common'
import type { ExecutionContext } from '@nestjs/common'

/** Clé de métadonnée posée sur les contrôleurs du serveur d'autorisation ouverts aux clients OAuth. */
export const OAUTH_ROUTE_KEY = 'jalon:oauth-route'

/** Préfixe des points d'entrée OAuth appelés par les clients, préfixe global compris. */
export const OAUTH_PATH_PREFIX = '/api/oauth/'

/**
 * Documents de découverte, hors du préfixe global : les clients les cherchent à la racine du site. Les métadonnées de
 * la ressource se lisent à l'adresse dérivée du chemin du serveur MCP et, pour un client qui n'a pas reçu cette
 * adresse dans le défi du 401, à la racine (spécification MCP, révision 2025-11-25).
 */
export const WELL_KNOWN_PROTECTED_RESOURCE = '/.well-known/oauth-protected-resource/api/mcp'
export const WELL_KNOWN_PROTECTED_RESOURCE_ROOT = '/.well-known/oauth-protected-resource'
export const WELL_KNOWN_AUTHORIZATION_SERVER = '/.well-known/oauth-authorization-server'

/**
 * Contrôleur du serveur d'autorisation des connexions d'assistants : les documents de découverte, l'inscription,
 * l'autorisation, les jetons et la révocation. Ses routes sont `@Public` ; un client sans navigateur n'envoie ni l'en-tête
 * CSRF ni l'origine du site, et aucune ne lit de cookie de session : la garde CSRF les exempte, refuse une `Origin`
 * étrangère, et répond 404 quand les connexions personnelles sont désactivées.
 */
export const OAuthController =
  (path: string): ClassDecorator =>
  (target) => {
    Reflect.defineMetadata(OAUTH_ROUTE_KEY, true, target)
    Controller(path)(target)
  }

/** Vrai quand la classe est un contrôleur du serveur d'autorisation. */
export const isOAuthClass = (target: object | undefined): boolean =>
  target !== undefined && Reflect.getMetadata(OAUTH_ROUTE_KEY, target) === true

/** Vrai quand la route traitée appartient au serveur d'autorisation. */
export const isOAuthRoute = (context: ExecutionContext): boolean => isOAuthClass(context.getClass())

/** Vrai quand le chemin est l'un des points d'entrée ou des documents du serveur d'autorisation (la casse ne compte pas). */
export const isOAuthPath = (path: string): boolean => {
  const normalized = path.toLowerCase().replace(/\/+$/, '')

  return (
    `${normalized}/`.startsWith(OAUTH_PATH_PREFIX) ||
    normalized === WELL_KNOWN_PROTECTED_RESOURCE ||
    normalized === WELL_KNOWN_PROTECTED_RESOURCE_ROOT ||
    normalized === WELL_KNOWN_AUTHORIZATION_SERVER
  )
}
