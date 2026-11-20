/*
 * Contrat de la co-édition entre le serveur et le navigateur : le chemin de la WebSocket, les codes de fermeture
 * que le serveur envoie, la forme de la présence et du billet de connexion.
 */

/** Chemin de la WebSocket de co-édition, sur la même origine que l'API. */
export const COLLAB_PATH = '/collab'

/** Codes de fermeture envoyés par le serveur (plage 4000 à 4999 des applications). */
export const COLLAB_CLOSE = {
  /** Session absente, expirée ou terminée, compte inactif, billet refusé : se reconnecter à l'application. */
  unauthenticated: 4401,
  /** La page n'est plus lisible (droit retiré, restriction, page archivée ou supprimée) : ne pas se reconnecter. */
  forbidden: 4403,
  /** Aucun message d'authentification dans le délai : ouvrir une nouvelle connexion avec un nouveau billet. */
  timeout: 4408,
  /** L'édition est perdue : obtenir un nouveau billet (il porte `readOnly: true`) et se reconnecter en lecture. */
  readOnlyRequired: 4409,
  /** Une mise à jour ou le document dépasse la taille permise : ne pas se reconnecter avec le même contenu. */
  tooLarge: 4413,
  /** Trop de pages ouvertes en même temps sur le serveur : réessayer plus tard, avec un délai croissant. */
  busy: 4429,
} as const

export type CollabCloseCode = (typeof COLLAB_CLOSE)[keyof typeof COLLAB_CLOSE]

/** Codes après lesquels le client cesse de se reconnecter de lui-même. */
export const COLLAB_STOP_CODES: readonly number[] = [
  COLLAB_CLOSE.unauthenticated,
  COLLAB_CLOSE.forbidden,
  COLLAB_CLOSE.tooLarge,
]

/**
 * Message sans état que le serveur diffuse aux connexions d'une page quand une version vient d'y être restaurée : les
 * éditeurs ouverts vident leur historique d'annulation, qui mènerait dans le contenu d'avant.
 */
export const COLLAB_RESTORED_SIGNAL = 'page-restored'

/** Réponse de la route qui délivre le billet de connexion : à présenter comme jeton du fournisseur, une seule fois. */
export type CollabTicket = { ticket: string; readOnly: boolean }

/** Identité d'un participant dans la présence : posée par le serveur, jamais par le client. */
export type CollabPresenceUser = { userId: string; name: string; color: string }

/** Couleur d'un compte (hexadécimal à six chiffres), dérivée de son identifiant : la même pour tous les participants. */
export const collabColorOf = (userId: string): string => {
  let hash = 2166136261
  for (let index = 0; index < userId.length; index += 1) {
    hash = Math.imul(hash ^ userId.charCodeAt(index), 16777619) >>> 0
  }
  const hue = hash % 360
  const saturation = 0.65
  const lightness = 0.45
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation
  const sector = hue / 60
  const second = chroma * (1 - Math.abs((sector % 2) - 1))
  const [red = 0, green = 0, blue = 0] = [
    [chroma, second, 0],
    [second, chroma, 0],
    [0, chroma, second],
    [0, second, chroma],
    [second, 0, chroma],
    [chroma, 0, second],
  ][Math.floor(sector) % 6] ?? [0, 0, 0]
  const offset = lightness - chroma / 2
  const channel = (value: number): string =>
    Math.round((value + offset) * 255)
      .toString(16)
      .padStart(2, '0')

  return `#${channel(red)}${channel(green)}${channel(blue)}`
}
