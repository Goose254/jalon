export type AccessRequestStatus = 'pending' | 'approved' | 'refused'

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
}

/** Résultat d'une décision : la demande décidée, ou le motif du refus de décider. */
export type DecisionResult =
  | { kind: 'decided'; request: AccessRequestRow; userId: string | null }
  | { kind: 'not_found' | 'not_pending' | 'conflict' }

export type NewAccessRequest = {
  provider: 'gitlab'
  subject: string
  email: string
  name: string
  username: string
}

/** Issue de l'enregistrement : une demande neuve, la demande en attente déjà là, ou une demande refusée qui le reste. */
export type RecordedRequest = { kind: 'created' | 'pending' | 'refused'; id: string }
