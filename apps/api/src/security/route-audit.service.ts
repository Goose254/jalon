// -- Imports bibliothèques --
import { Injectable, Logger, RequestMethod } from '@nestjs/common'
import type { OnModuleInit } from '@nestjs/common'
import { PATH_METADATA, METHOD_METADATA } from '@nestjs/common/constants.js'
import { ApplicationConfig, DiscoveryService, MetadataScanner } from '@nestjs/core'

// -- Imports internes --
import { isMcpClass, isMcpPath } from './mcp-route.js'
import { isOAuthClass, isOAuthPath } from './oauth-route.js'
import { guestSurfaceOf, isRouteMarker, readRawMarkers } from './route-markers.js'
import type { RouteMarker } from './route-markers.js'
import { isV1Class, isV1Path } from './v1-route.js'

export type RouteManifestEntry = {
  method: string
  path: string
  handler: string
  /** Marqueur unique et valide, sinon `null` (la route est alors une anomalie). */
  marker: RouteMarker | null
  markerCount: number
  /** Vrai pour une route de l'API publique (contrôleur marqué `V1Controller`). */
  v1: boolean
  /** Vrai pour la route du serveur MCP (contrôleur marqué `McpController`). */
  mcp: boolean
  /** Identifiant d'ouverture aux invités (`@GuestAllowed`), ou `null` : la route leur est fermée. */
  guestSurface: string | null
  /** Raison d'une anomalie de marque : chemin et marque divergents, route spéciale ouverte, ouverture aux invités mal posée. */
  v1Fault?: string
}

const joinPath = (...parts: string[]): string =>
  `/${parts
    .flatMap((part) => part.split('/'))
    .filter((segment) => segment !== '')
    .join('/')}`

const asList = (value: unknown): string[] => {
  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === 'string')
  }

  return typeof value === 'string' ? [value] : ['']
}

/** La route MCP et la marque `McpController` vont ensemble, et la route exige un jeton comme l'API publique. */
const mcpFault = (path: string, mcp: boolean, marker: RouteMarker | null): string | undefined => {
  if (isMcpPath(path) !== mcp) {
    return 'le chemin /api/mcp et la marque McpController doivent aller ensemble'
  }
  if (mcp && marker !== null && marker.kind !== 'permission' && marker.kind !== 'authenticated') {
    return 'la route MCP exige un jeton'
  }

  return undefined
}

/**
 * Les points d'entrée du serveur d'autorisation et la marque `OAuthController` vont ensemble, et ces routes sont toutes
 * `@Public` : aucune ne lit de session, et leur exemption CSRF n'en couvre pas d'autre.
 */
const oauthFault = (
  path: string,
  oauth: boolean,
  marker: RouteMarker | null,
): string | undefined => {
  if (isOAuthPath(path) !== oauth) {
    return "le chemin du serveur d'autorisation et la marque OAuthController doivent aller ensemble"
  }
  if (oauth && marker !== null && marker.kind !== 'public') {
    return "une route du serveur d'autorisation est @Public"
  }

  return undefined
}

/**
 * Une route sous `/api/v1` est un contrôleur `V1Controller` et inversement ; elle n'est ni `@Public` ni `@Internal` :
 * l'API publique n'a aucune route ouverte.
 */
const v1Fault = (path: string, v1: boolean, marker: RouteMarker | null): string | undefined => {
  if (isV1Path(path) !== v1) {
    return 'le chemin sous /api/v1 et la marque V1Controller doivent aller ensemble'
  }
  if (v1 && marker !== null && marker.kind !== 'permission' && marker.kind !== 'authenticated') {
    return "une route de l'API publique exige un jeton"
  }

  return undefined
}

/**
 * Une ouverture aux invités ne se pose que sur une route `@Authenticated()` hors de l'API publique, du serveur MCP et du
 * serveur d'autorisation : un invité n'y atteint jamais une route que garde une permission.
 */
const guestFault = (
  guestSurface: string | null,
  marker: RouteMarker | null,
  special: boolean,
): string | undefined => {
  if (guestSurface === null) {
    return undefined
  }

  return marker?.kind !== 'authenticated' || special
    ? 'une route ouverte aux invités est @Authenticated(), hors API publique, MCP et OAuth'
    : undefined
}

/**
 * Parcourt tous les gestionnaires de route au démarrage et refuse de démarrer si l'un n'a pas
 * exactement un marqueur valide. Expose aussi le manifeste des routes aux tests.
 */
@Injectable()
export class RouteAuditService implements OnModuleInit {
  private readonly logger = new Logger(RouteAuditService.name)
  private entries: RouteManifestEntry[] = []

  constructor(
    private readonly discovery: DiscoveryService,
    private readonly scanner: MetadataScanner,
    private readonly config: ApplicationConfig,
  ) {}

  onModuleInit(): void {
    this.entries = this.withDuplicateSurfaces(this.scan())
    const faulty = this.entries.filter(
      (entry) => entry.marker === null || entry.v1Fault !== undefined,
    )
    if (faulty.length > 0) {
      const lines = faulty.map(
        (entry) =>
          `${entry.method} ${entry.path} (${entry.handler}) : ${entry.v1Fault ?? `${entry.markerCount} marqueur(s)`}`,
      )
      throw new Error(
        `Démarrage refusé : chaque route porte exactement un marqueur valide.\n${lines.join('\n')}`,
      )
    }
    this.logger.log(`${this.entries.length} route(s) auditée(s)`)
  }

  /** Routes découvertes au démarrage, préfixe global compris. */
  manifest(): readonly RouteManifestEntry[] {
    return this.entries
  }

  /** Un identifiant d'ouverture aux invités désigne une seule route : un doublon est une anomalie sur chacune. */
  private withDuplicateSurfaces(entries: RouteManifestEntry[]): RouteManifestEntry[] {
    const counts = new Map<string, number>()
    for (const entry of entries) {
      if (entry.guestSurface !== null) {
        counts.set(entry.guestSurface, (counts.get(entry.guestSurface) ?? 0) + 1)
      }
    }

    return entries.map((entry) =>
      entry.guestSurface !== null && (counts.get(entry.guestSurface) ?? 0) > 1
        ? { ...entry, v1Fault: entry.v1Fault ?? `identifiant ${entry.guestSurface} en double` }
        : entry,
    )
  }

  private scan(): RouteManifestEntry[] {
    const entries: RouteManifestEntry[] = []

    for (const wrapper of this.discovery.getControllers()) {
      const prototype = wrapper.metatype?.prototype as object | undefined
      if (prototype === undefined) {
        continue
      }
      const controllerPaths = asList(Reflect.getMetadata(PATH_METADATA, wrapper.metatype as object))

      for (const name of this.scanner.getAllMethodNames(prototype)) {
        const handler = (prototype as Record<string, unknown>)[name]
        if (typeof handler !== 'function') {
          continue
        }
        const requestMethod: unknown = Reflect.getMetadata(METHOD_METADATA, handler)
        if (typeof requestMethod !== 'number') {
          continue
        }

        const raw = readRawMarkers(handler)
        const [only] = raw
        const marker = raw.length === 1 && isRouteMarker(only) ? only : null
        const v1 = isV1Class(wrapper.metatype as object)
        const mcp = isMcpClass(wrapper.metatype as object)
        const oauth = isOAuthClass(wrapper.metatype as object)
        const guestSurface = guestSurfaceOf(handler)
        for (const controllerPath of controllerPaths) {
          for (const handlerPath of asList(Reflect.getMetadata(PATH_METADATA, handler))) {
            const path = this.withPrefix(joinPath(controllerPath, handlerPath), requestMethod)
            const fault =
              v1Fault(path, v1, marker) ??
              mcpFault(path, mcp, marker) ??
              oauthFault(path, oauth, marker) ??
              guestFault(guestSurface, marker, v1 || mcp || oauth)
            entries.push({
              method: RequestMethod[requestMethod] ?? String(requestMethod),
              path,
              handler: `${wrapper.name}.${name}`,
              marker,
              markerCount: raw.length,
              v1,
              mcp,
              guestSurface,
              ...(fault === undefined ? {} : { v1Fault: fault }),
            })
          }
        }
      }
    }

    return entries
  }

  /** Ajoute le préfixe global, sauf pour les routes qu'il exclut (comparaison sur le chemin exact). */
  private withPrefix(path: string, requestMethod: number): string {
    const prefix = this.config.getGlobalPrefix()
    if (prefix === '') {
      return path
    }
    const excluded = (this.config.getGlobalPrefixOptions().exclude ?? []).some(
      (route) =>
        joinPath(route.path) === path &&
        (route.requestMethod === RequestMethod.ALL ||
          Number(route.requestMethod) === requestMethod),
    )

    return excluded ? path : joinPath(prefix, path)
  }
}
