// -- Imports bibliothèques --
import { isPermissionKey, isValidInScope } from '@jalon/shared'
import type { PermissionKey } from '@jalon/shared'

/** Clé de métadonnée portant la liste des marqueurs posés sur un gestionnaire de route. */
export const ROUTE_MARKERS_KEY = 'jalon:route-markers'

/** Forme d'un identifiant du registre d'exposition (docs/security/exposure-register.md). */
const EXPOSURE_ID_PATTERN = /^EXP-\d{2,}$/

/** Clé de métadonnée portant l'identifiant d'ouverture aux invités d'un gestionnaire de route. */
export const GUEST_ALLOWED_KEY = 'jalon:guest-allowed'

/** Forme d'un identifiant du registre de la surface invitée (docs/security/guest-surface.md). */
export const GUEST_SURFACE_ID_PATTERN = /^GST-\d{2,}$/

/** Forme de l'indication de la ressource : `params.<nom>` désigne un paramètre du chemin de la route. */
const PROJECT_SOURCE_PATTERN = /^params\.[A-Za-z][A-Za-z0-9]*$/

export type RoutePermissionOptions = {
  /** Paramètre du chemin qui porte l'identifiant du projet, pour une clé de projet (`params.projectId`). */
  project?: string
  /** Paramètre du chemin qui porte l'identifiant de l'espace, pour une clé valide sur un espace (`params.spaceId`). */
  space?: string
  /** Paramètre du chemin qui porte l'identifiant de la page, pour une clé valide sur un projet et un espace (`params.pageId`). */
  page?: string
  /** Paramètre du chemin qui porte l'identifiant ou la clé du projet (`params.project`), pour une clé de projet de l'API publique. */
  projectRef?: string
  /** Paramètre du chemin qui porte la clé d'un ticket (`PROJ-12`), pour une clé de projet de l'API publique. */
  ticketRef?: string
}

export type RouteMarker =
  | { kind: 'permission'; key: PermissionKey; options: RoutePermissionOptions }
  | { kind: 'authenticated' }
  | { kind: 'public'; exposureId: string }
  | { kind: 'internal' }

export type RouteMarkerKind = RouteMarker['kind']

const MARKER_KINDS: readonly string[] = [
  'permission',
  'authenticated',
  'public',
  'internal',
] satisfies RouteMarkerKind[]

const isSource = (value: unknown): boolean =>
  typeof value === 'string' && PROJECT_SOURCE_PATTERN.test(value)

/**
 * Une clé du catalogue : à l'instance sans indication, sur un projet, un espace ou une page avec elle ; tout le
 * reste est invalide. Une page vit dans un projet ou un espace autonome : sa clé doit être valide sur les deux.
 */
const isValidPermission = (key: unknown, options: unknown): boolean => {
  if (!isPermissionKey(key) || typeof options !== 'object' || options === null) {
    return false
  }
  const { project, space, page, projectRef, ticketRef, ...rest } = options as Record<
    string,
    unknown
  >
  const given = [project, space, page, projectRef, ticketRef].filter(
    (source) => source !== undefined,
  )
  if (Object.keys(rest).length > 0 || given.length > 1) {
    return false
  }
  if (given.length === 0) {
    return isValidInScope(key, 'instance')
  }
  if (!isSource(given[0])) {
    return false
  }
  if (project !== undefined || projectRef !== undefined || ticketRef !== undefined) {
    return isValidInScope(key, 'project')
  }

  return isValidInScope(key, 'space') && (space !== undefined || isValidInScope(key, 'project'))
}

/** Un marqueur est valide s'il est d'un genre connu et complet ; tout le reste est traité comme absent. */
export const isRouteMarker = (value: unknown): value is RouteMarker => {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const marker = value as Record<string, unknown>
  if (typeof marker['kind'] !== 'string' || !MARKER_KINDS.includes(marker['kind'])) {
    return false
  }
  if (marker['kind'] === 'public') {
    return (
      typeof marker['exposureId'] === 'string' && EXPOSURE_ID_PATTERN.test(marker['exposureId'])
    )
  }
  if (marker['kind'] === 'permission') {
    return isValidPermission(marker['key'], marker['options'])
  }

  return true
}

/** Marqueurs bruts posés sur le gestionnaire, y compris les valeurs invalides. */
export const readRawMarkers = (handler: object): unknown[] => {
  const raw: unknown = Reflect.getMetadata(ROUTE_MARKERS_KEY, handler)

  return Array.isArray(raw) ? (raw as unknown[]) : []
}

/** Le marqueur unique et valide du gestionnaire, ou `null` : aucun, plusieurs ou invalide. */
export const resolveMarker = (handler: object): RouteMarker | null => {
  const raw = readRawMarkers(handler)
  const [marker] = raw

  return raw.length === 1 && isRouteMarker(marker) ? marker : null
}

const addMarker =
  (marker: RouteMarker): MethodDecorator =>
  (_target, _property, descriptor) => {
    const handler: unknown = descriptor.value
    if (typeof handler !== 'function') {
      throw new TypeError('Un marqueur de route se pose sur une méthode.')
    }
    if (!isRouteMarker(marker)) {
      throw new TypeError(`Marqueur de route invalide : ${JSON.stringify(marker)}`)
    }
    Reflect.defineMetadata(ROUTE_MARKERS_KEY, [...readRawMarkers(handler), marker], handler)
  }

/**
 * Route réservée aux sessions disposant de la permission. Une clé d'instance s'écrit seule ; une clé de
 * projet porte `{ project: 'params.<nom>' }`, le paramètre du chemin qui désigne le projet ; de même
 * `{ space: ... }` pour un espace et `{ page: ... }` pour une page (restrictions comprises).
 */
export const RequirePermission = (
  key: PermissionKey,
  options: RoutePermissionOptions = {},
): MethodDecorator => addMarker({ kind: 'permission', key, options })

/** Route réservée aux sessions ouvertes, sans permission particulière. */
export const Authenticated = (): MethodDecorator => addMarker({ kind: 'authenticated' })

/** Route ouverte à tous ; l'identifiant renvoie à une ligne du registre d'exposition. */
export const Public = (exposureId: string): MethodDecorator =>
  addMarker({ kind: 'public', exposureId })

/** Route réservée à l'hôte local (sonde du conteneur). */
export const Internal = (): MethodDecorator => addMarker({ kind: 'internal' })

/**
 * Ouvre la route aux comptes invités, en plus de son marqueur ordinaire ; l'identifiant renvoie à une ligne du registre
 * de la surface invitée. Sans lui, un invité est refusé avant tout autre contrôle, quelle que soit la route.
 */
export const GuestAllowed =
  (surfaceId: string): MethodDecorator =>
  (_target, _property, descriptor) => {
    const handler: unknown = descriptor.value
    if (typeof handler !== 'function') {
      throw new TypeError('Un marqueur de route se pose sur une méthode.')
    }
    if (!GUEST_SURFACE_ID_PATTERN.test(surfaceId)) {
      throw new TypeError(`Identifiant de surface invitée invalide : ${surfaceId}`)
    }
    if (Reflect.getMetadata(GUEST_ALLOWED_KEY, handler) !== undefined) {
      throw new TypeError('Une route porte au plus une ouverture aux invités.')
    }
    Reflect.defineMetadata(GUEST_ALLOWED_KEY, surfaceId, handler)
  }

/** L'identifiant d'ouverture aux invités du gestionnaire, ou `null` : la route leur est fermée. */
export const guestSurfaceOf = (handler: object): string | null => {
  const raw: unknown = Reflect.getMetadata(GUEST_ALLOWED_KEY, handler)

  return typeof raw === 'string' && GUEST_SURFACE_ID_PATTERN.test(raw) ? raw : null
}
