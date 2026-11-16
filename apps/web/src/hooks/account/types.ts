/** Options d'une mutation sur le compte */
export type AccountMutationOptions = {
  /** Détermine si la mutation porte ou rend un secret (mot de passe, clé, codes) à ne pas garder en cache */
  secret?: boolean
}
