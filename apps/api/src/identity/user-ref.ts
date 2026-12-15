// -- Imports bibliothèques --
import { avatarColorSchema, avatarPresetSchema } from '@jalon/shared'
import type { AvatarRef } from '@jalon/shared'

/**
 * Un compte tel que les vues le citent : l'auteur, l'acteur, le responsable. `kind` distingue une application, une
 * personne et un invité (qui ne paraît que comme auteur de ses commentaires) ; `avatar` est tout ce qu'il faut pour
 * le dessiner (initiales et couleur, image intégrée, image déposée).
 */
export type UserRef = {
  id: string
  displayName: string
  kind: 'person' | 'service_account' | 'guest'
  avatar: AvatarRef
}

/** Sélection Prisma d'une référence de compte : toute vue qui cite un compte passe par elle, puis par `toUserRef`. */
export const USER_REF_SELECT = {
  id: true,
  displayName: true,
  kind: true,
  avatarKind: true,
  avatarColor: true,
  avatarPreset: true,
  avatarVersion: true,
} as const

/** Les colonnes d'avatar d'un compte, telles que la base les rend (nommées comme dans `USER_REF_SELECT`). */
export type AvatarColumns = {
  avatarKind: string
  avatarColor: string | null
  avatarPreset: string | null
  avatarVersion: number
}

/** Une ligne telle que `USER_REF_SELECT` la sélectionne. */
export type UserRefRow = {
  id: string
  displayName: string
  kind: 'person' | 'service_account' | 'guest'
} & AvatarColumns

/** L'avatar d'un compte. Une valeur que la liste fermée ne connaît plus (une image intégrée retirée) retombe sur les initiales. */
export const avatarOf = (columns: AvatarColumns): AvatarRef => {
  if (columns.avatarKind === 'image') {
    return { kind: 'image', version: columns.avatarVersion }
  }
  const preset = avatarPresetSchema.safeParse(columns.avatarPreset)
  if (columns.avatarKind === 'preset' && preset.success) {
    return { kind: 'preset', preset: preset.data }
  }
  const color = avatarColorSchema.safeParse(columns.avatarColor)

  return color.success ? { kind: 'initials', color: color.data } : { kind: 'initials' }
}

export const toUserRef = (row: UserRefRow): UserRef => ({
  id: row.id,
  displayName: row.displayName,
  kind: row.kind,
  avatar: row.kind === 'person' ? avatarOf(row) : { kind: 'initials' },
})

/** Pour une relation facultative : `null` reste `null`. */
export const toUserRefOrNull = (row: UserRefRow | null): UserRef | null =>
  row === null ? null : toUserRef(row)
