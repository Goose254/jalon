// -- Imports bibliothèques --
import type { PermissionKey, PermissionScope } from '@jalon/shared'

/** Clé de métadonnée portant la liste des marqueurs posés sur un gestionnaire de route. */
export const ROUTE_MARKERS_KEY = 'jalon:route-markers'

/** Forme d'un identifiant du registre d'exposition (docs/security/exposure-register.md). */
const EXPOSURE_ID_PATTERN = /^EXP-\d{2,}$/

export type RoutePermissionOptions = {
  scope?: PermissionScope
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
    return typeof marker['key'] === 'string'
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

/** Route réservée aux sessions disposant de la permission. */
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
