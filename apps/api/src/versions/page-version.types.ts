// -- Imports bibliothèques --
import type { PageDocument } from '@jalon/editor'

// -- Imports internes --
import type { UserRef } from '../identity/user-ref.js'

export type VersionPerson = UserRef

/** Une version dans la liste de l'historique : de quoi la reconnaître, sans le contenu. */
export type VersionSummary = {
  id: string
  /** Numéro de la version dans la page, croissant. */
  sequence: number
  label: string | null
  origin: 'close' | 'idle' | 'manual' | 'restore'
  author: VersionPerson | null
  contributors: VersionPerson[]
  createdAt: Date
}

/** Une version avec le document qu'elle garde. */
export type VersionDetail = VersionSummary & { content: PageDocument }

/** Une page de l'historique, de la plus récente à la plus ancienne ; `nextCursor` est le numéro à passer pour la suite. */
export type VersionPage = { versions: VersionSummary[]; nextCursor: string | null }

/** Résultat d'une version prise sur demande. */
export type VersionCreated = { version: VersionSummary; created: boolean }
