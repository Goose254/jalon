export type AccessRequestStatus = 'pending' | 'approved' | 'refused'

/** Le compte local actif ou non dont l'adresse est celle de la demande ; `linkable` dit si l'approbation peut s'y rattacher. */
export type ExistingAccount = {
  id: string
  displayName: string
  status: 'invited' | 'active' | 'deactivated'
  linkable: boolean
}

export type AccessRequestRow = {
  id: string
  provider: 'gitlab'
  email: string
  name: string
  username: string | null
  status: AccessRequestStatus
  createdAt: Date
  decidedAt: Date | null
  decidedBy: { id: string; displayName: string } | null
  /** Seulement pour une demande en attente : le compte de personne qui porte déjà cette adresse. */
  existingAccount: ExistingAccount | null
}

/** Résultat d'une décision : la demande décidée, ou le motif du refus de décider. */
export type DecisionResult =
  | { kind: 'decided'; request: AccessRequestRow; userId: string | null; linkedTo: string | null }
  | { kind: 'not_found' | 'not_pending' | 'conflict' | 'forbidden' }

export type NewAccessRequest = {
  provider: 'gitlab'
  subject: string
  email: string
  name: string
  username: string
}

/** Issue de l'enregistrement : une demande neuve, la demande en attente déjà là, ou une demande refusée qui le reste. */
export type RecordedRequest = { kind: 'created' | 'pending' | 'refused'; id: string }
