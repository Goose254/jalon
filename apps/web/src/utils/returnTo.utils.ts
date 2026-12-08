/*
 * Retour à la page quittée quand la session a pris fin. L'adresse est gardée dans le stockage de l'onglet, au moment du
 * renvoi vers la connexion, puis reprise une seule fois par l'accueil une fois la personne reconnectée : elle survit au
 * passage par le fournisseur d'identité dans le même onglet et n'est jamais transmise au serveur.
 *
 * L'adresse est une redirection ouverte en puissance : elle est vérifiée à l'écriture comme à la lecture, et seul un
 * chemin de l'application, de la même origine, hors des écrans de connexion, est jamais suivi. Elle est oubliée après
 * un délai, à une sortie volontaire, et quand un autre compte que celui qui l'a quittée se connecte.
 */

// -- Imports internes --
import { ROUTES } from '@/router/constants'
import type { ReturnToEntry, ReturnToLocation } from '@/types/auth/returnTo.types'

const STORAGE_KEY: string = 'jalon.returnTo'

/** Longueur maximale d'une adresse retenue. */
export const RETURN_TO_MAX_LENGTH: number = 2000

/** Durée de vie d'une adresse retenue, en millisecondes : douze heures. */
export const RETURN_TO_TTL_MS: number = 12 * 60 * 60 * 1000

// Écrans de connexion et parcours qui ont leur propre suite : y revenir n'a pas de sens, ou ferait une boucle. L'écran
// de consentement d'un assistant retient lui-même sa demande.
const EXCLUDED_PREFIXES: readonly string[] = [
  ROUTES.signIn,
  ROUTES.setup,
  '/invitation',
  ROUTES.assistantConsent,
  '/api',
]

// Caractères de contrôle et barre oblique inverse, que les navigateurs lisent comme une barre.
const FORBIDDEN_CHARACTERS: RegExp = /[\p{Cc}\\]/u

/** Chemin décodé, ou null quand le décodage échoue. */
const decodedPath = (pathname: string): string | null => {
  try {
    return decodeURIComponent(pathname)
  } catch {
    return null
  }
}

/** Vrai quand le chemin, décodé et sans casse, est l'un des écrans exclus ou l'accueil. */
const isExcludedPath = (pathname: string): boolean => {
  const path: string = pathname.toLowerCase()

  return (
    path === ROUTES.home ||
    EXCLUDED_PREFIXES.some(
      (prefix: string): boolean => path === prefix || path.startsWith(`${prefix}/`),
    )
  )
}

/**
 * Le chemin de l'application que désigne la valeur, normalisé (chemin, requête, ancre), ou null quand elle n'en est
 * pas un : origine étrangère, forme protocole-relative, caractère interdit, trop longue, ou écran de connexion.
 */
export const safeReturnPath = (
  value: unknown,
  origin: string = window.location.origin,
): string | null => {
  if (typeof value !== 'string' || value.length === 0 || value.length > RETURN_TO_MAX_LENGTH) {
    return null
  }
  if (!value.startsWith('/') || value.startsWith('//') || FORBIDDEN_CHARACTERS.test(value)) {
    return null
  }
  let url: URL
  try {
    url = new URL(value, origin)
  } catch {
    return null
  }
  if (url.origin !== origin) {
    return null
  }
  const path: string = `${url.pathname}${url.search}${url.hash}`
  const decoded: string | null = decodedPath(url.pathname)
  if (
    path.length > RETURN_TO_MAX_LENGTH ||
    path.startsWith('//') ||
    decoded === null ||
    decoded.startsWith('//') ||
    FORBIDDEN_CHARACTERS.test(decoded) ||
    isExcludedPath(decoded)
  ) {
    return null
  }

  return path
}

/** Lit l'entrée retenue ; toute forme inattendue vaut l'absence d'entrée. */
const readEntry = (): ReturnToEntry | null => {
  const raw: string | null = window.sessionStorage.getItem(STORAGE_KEY)
  if (raw === null) {
    return null
  }
  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) {
      return null
    }
    const { path, userId, at } = parsed as Record<string, unknown>
    if (typeof path !== 'string' || typeof at !== 'number') {
      return null
    }
    if (userId !== null && typeof userId !== 'string') {
      return null
    }

    return { path, userId, at }
  } catch {
    return null
  }
}

/**
 * Retient l'adresse quittée, pour le compte qui l'occupait quand il est connu. Une adresse refusée n'écrase rien. Le
 * même chemin, écrit une seconde fois sans compte, garde le compte déjà retenu.
 */
export const rememberReturnTo = (
  location: ReturnToLocation,
  userId?: string | null,
  now: number = Date.now(),
): void => {
  const path: string | null = safeReturnPath(
    `${location.pathname}${location.search}${location.hash}`,
  )
  if (path === null) {
    return
  }
  try {
    const previous: ReturnToEntry | null = readEntry()
    const owner: string | null =
      userId ?? (previous !== null && previous.path === path ? previous.userId : null)
    const entry: ReturnToEntry = { path, userId: owner, at: now }
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(entry))
  } catch {
    // Stockage indisponible : la personne reprendra depuis sa page de départ.
  }
}

/**
 * L'adresse à reprendre pour ce compte, une seule fois : elle est effacée à la lecture. Null quand rien n'est retenu,
 * quand le délai est passé, quand un autre compte l'a quittée ou quand elle n'est plus un chemin sûr.
 */
export const takeReturnTo = (userId: string, now: number = Date.now()): string | null => {
  try {
    const entry: ReturnToEntry | null = readEntry()
    window.sessionStorage.removeItem(STORAGE_KEY)
    if (entry === null || entry.at > now || now - entry.at > RETURN_TO_TTL_MS) {
      return null
    }
    if (entry.userId !== null && entry.userId !== userId) {
      return null
    }

    return safeReturnPath(entry.path)
  } catch {
    return null
  }
}

/** Oublie l'adresse retenue : après une sortie volontaire, la connexion suivante ouvre la page de départ. */
export const clearReturnTo = (): void => {
  try {
    window.sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // Stockage indisponible : rien n'a pu y être retenu.
  }
}
