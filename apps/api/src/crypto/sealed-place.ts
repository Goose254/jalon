/**
 * Un endroit de la base où des valeurs sont chiffrées avec `APP_ENCRYPTION_KEY`. La rotation de la clé relit et
 * réécrit chacun d'eux ; un module qui chiffre une nouvelle valeur déclare son emplacement dans un fichier
 * `*-sealed-places.ts` et l'ajoute à `sealed-registry.ts`.
 */
export type SealedPlace = {
  /** Identifiant stable, affiché dans le rapport de rotation. */
  id: string
  table: string
  column: string
  /** Clé primaire de type uuid, qui sert de curseur aux lots. */
  idColumn: string
  /** Fichiers sources, relatifs à `src/`, qui appellent `seal` pour cet emplacement. */
  sealedBy: readonly string[]
}

/** Un chiffrement qui ne touche aucune colonne : la valeur vit dans Valkey, le temps d'une étape. */
export type TransientSealedUse = {
  id: string
  sealedBy: readonly string[]
}
