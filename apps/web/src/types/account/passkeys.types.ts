// -- Imports internes --
import type { ReauthProof } from '@/types/account/security.types'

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

/** Retrait d'une clé d'accès */
export type PasskeyRemoval = {
  /** Identifiant de la clé */
  id: string
  /** Preuve de présence, exigée du retrait */
  proof: ReauthProof
}
