/** Clé d'accès du compte, telle que la liste la montre */
export type AccountPasskey = {
  /** Identifiant de la clé */
  id: string
  /** Nom donné à la clé */
  name: string
  /** Date d'ajout, au format ISO */
  createdAt: string
  /** Dernière utilisation, au format ISO, ou null si la clé n'a jamais servi */
  lastUsedAt: string | null
}
