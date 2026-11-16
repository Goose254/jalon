/** Écart entre les migrations appliquées dans la base et celles que l'image embarque. */
export type SchemaDiff = {
  /** Appliquées dans la base, inconnues de cette version : la base est plus récente que l'image. */
  ahead: string[]
  /** Embarquées par l'image, absentes de la base : la base est en retard. */
  behind: string[]
}

/** Compare deux listes de noms de migration, sans tenir compte de l'ordre. */
export const compareMigrations = (applied: string[], carried: string[]): SchemaDiff => {
  const appliedSet = new Set(applied)
  const carriedSet = new Set(carried)
  return {
    ahead: applied.filter((name) => !carriedSet.has(name)).sort(),
    behind: carried.filter((name) => !appliedSet.has(name)).sort(),
  }
}

/** Phrase de journal qui nomme l'écart, ou `null` quand la base correspond à l'image. */
export const describeSchemaDiff = (diff: SchemaDiff): string | null => {
  const parts: string[] = []
  if (diff.ahead.length > 0) {
    parts.push(
      `la base contient des migrations que cette version ne connaît pas (${diff.ahead.join(', ')}) : ` +
        `elle a été migrée par une version plus récente, installez celle-ci ou restaurez une sauvegarde`,
    )
  }
  if (diff.behind.length > 0) {
    parts.push(
      `il manque à la base des migrations que cette version embarque (${diff.behind.join(', ')}) : ` +
        `exécutez la commande migrate avant de démarrer`,
    )
  }
  return parts.length === 0 ? null : `Schéma de base incompatible : ${parts.join(' ; ')}.`
}
