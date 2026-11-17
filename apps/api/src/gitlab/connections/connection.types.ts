/** Une connexion telle que les routes la servent : le jeton n'y figure que par ses quatre derniers caractères. */
export type ConnectionView = {
  id: string
  name: string
  baseUrl: string
  /** Quatre derniers caractères du jeton. */
  tokenHint: string
  tokenExpiresAt: Date | null
  /** Portées du jeton quand GitLab les expose ; `null` sinon. */
  scopes: string[] | null
  bot: { id: number; username: string; name: string }
  linkCount: number
  createdAt: Date
}

/** Une connexion pour choisir à quoi relier un projet : ni jeton, ni robot. */
export type ConnectionChoice = { id: string; name: string; baseUrl: string }

/** La ligne complète, jeton chiffré compris : elle ne sort jamais du module. */
export type ConnectionRecord = {
  id: string
  name: string
  baseUrl: string
  tokenSealed: string
  tokenHint: string
  tokenExpiresAt: Date | null
  scopes: string[] | null
  botUserId: number
  botUsername: string
  botName: string
  createdAt: Date
}

export type NewConnection = Omit<ConnectionRecord, 'id' | 'createdAt'>

export type ConnectionPatch = Partial<Omit<NewConnection, 'botUserId'>> & {
  botUserId?: number
}
