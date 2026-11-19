/** Un compte tel que les vues le citent : l'auteur, l'acteur, le responsable. `kind` distingue une application d'une personne. */
export type UserRef = {
  id: string
  displayName: string
  kind: 'person' | 'service_account'
}

/** Sélection Prisma d'une référence de compte : toute vue qui cite un compte passe par elle. */
export const USER_REF_SELECT = { id: true, displayName: true, kind: true } as const
