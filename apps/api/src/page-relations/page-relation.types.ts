// -- Imports internes --
import type { ReferenceItem } from '../references/reference.types.js'

/** Un lien explicite d'une page vers une autre page, un dossier ou un ticket, avec sa note. */
export type PageRelationView = {
  id: string
  note: string
  createdAt: Date
  target: ReferenceItem
}

/** Ce qu'un lien vise : une page ou un dossier par son identifiant, un ticket par sa clé (`PROJ-12`). */
export type RelationTarget = { kind: 'page'; id: string } | { kind: 'issue'; key: string }
